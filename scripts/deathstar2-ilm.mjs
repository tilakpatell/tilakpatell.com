// The second Death Star, made again (2026-12-19): an original, procedural
// model of the Return of the Jedi station, in place of N8's Sketchfab model
// (12,214 triangles, its open side a few alpha-masked shells). Its shape, maps
// and geometry are scripts/blender/deathstar2/ (shape.py, maps.py,
// geometry.py, build.py: what each makes is said there); this runs them and
// packs what they make for the site:
//
//   public/models/galaxy/deathstar2.hq.glb   Ultra   ~495k triangles, hull maps to 8,192
//   public/models/galaxy/deathstar2.glb      High    ~161k, hull maps to 4,096
//   public/models/galaxy/deathstar2.lo.glb   Low/Mid ~54k, hull maps to 2,048 (galaxy/models.js's LIGHT_CUTS)
//   public/models/galaxy/lod/deathstar2.glb  far off (scripts/galaxy-lod.mjs, from the High cut)
//
//   node scripts/deathstar2-ilm.mjs [maps] [geo] [export] [pack] [lod]   (no step named: all of them)
//
// The work (8K PNG maps, the meshes, Blender's raw GLBs) goes to $DS2_WORK
// (default: the system's temp folder, ds2-ilm); Python 3 with numpy and Pillow,
// and Blender ($BLENDER, default Blender 5.2's place on Windows) are wanted.
//
// Maps: colour and emissive in sRGB, the rest linear. Ultra's 8K colour is
// ETC1S at quality 255 (38.5 dB against the PNG, 3.4 MB, a sixth of the
// graphics memory WebP would take decoded); every normal map UASTC (never
// lossy: scripts/ktx2.mjs); emissive UASTC (its points of light stay sharp).
// No tangents: three works the normal maps' frame out from the UVs. Each
// material is metal 1 and rough 0.75 times its ORM map (the clamp
// galaxy/models.js's finishShip puts a ship's roughness under is a no-op),
// its occlusion the same map's red; the reactor's material is named for its
// glow, so finishShip lights it.

import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeImage } from './ktx2.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HERE = join(ROOT, 'scripts', 'blender', 'deathstar2');
const WORK = process.env.DS2_WORK ?? join(tmpdir(), 'ds2-ilm');
const BLENDER = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const PYTHON = process.env.PYTHON ?? 'python';
const OUT = join(ROOT, 'public', 'models', 'galaxy');

// what each level's maps are: their size and how each is packed
//   etc1s: ETC1S (colour, ORM); uastc: UASTC (normals, emissive); webp: for the far copy's bake
export const LEVELS = {
  hq: { file: 'deathstar2.hq.glb', hull: { bc: [8192, 'etc1s'], n: [4096, 'uastc'], orm: [4096, 'etc1s'], e: [8192, 'uastc'] }, tiled: { bc: [2048, 'etc1s'], n: [2048, 'uastc'], orm: [1024, 'etc1s'], e: [2048, 'uastc'] } },
  std: { file: 'deathstar2.glb', hull: { bc: [4096, 'etc1s'], n: [2048, 'uastc'], orm: [2048, 'etc1s'], e: [4096, 'uastc'] }, tiled: { bc: [1024, 'etc1s'], n: [1024, 'uastc'], orm: [1024, 'etc1s'], e: [1024, 'uastc'] } },
  lo: { file: 'deathstar2.lo.glb', hull: { bc: [2048, 'etc1s'], n: [1024, 'uastc'], orm: [1024, 'etc1s'], e: [2048, 'etc1s'] }, tiled: { bc: [1024, 'etc1s'], n: [512, 'uastc'], orm: [512, 'etc1s'], e: [1024, 'etc1s'] } },
};
const ROLE = { bc: 'color', e: 'color', n: 'normal', orm: 'arm' };
const NAMES = { 'ds2-hull': 'ds2-hull', 'ds2-frame': 'ds2-frame', 'ds2-lit': 'ds2-decks', 'ds2-core': 'ds2-reactor-glow' };

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', env: { ...process.env, TMP: WORK, TEMP: WORK } });

function maps() {
  run(PYTHON, [join(HERE, 'maps.py'), join(WORK, 'maps'), '8192', 'all']);
}

function geo() {
  for (const level of Object.keys(LEVELS)) run(PYTHON, [join(HERE, 'geometry.py'), join(WORK, 'geo', `${level}.npz`), level]);
}

function exportRaw() {
  mkdirSync(join(WORK, 'raw'), { recursive: true });
  for (const level of Object.keys(LEVELS)) run(BLENDER, ['-b', '--factory-startup', '-P', join(HERE, 'build.py'), '--', 'export', join(WORK, 'geo', `${level}.npz`), join(WORK, 'maps'), join(WORK, 'raw', `${level}.glb`)]);
}

// an image of the set (hull_bc …) at its level's size, packed as the level says
async function packed(name, spec, colourAsWebp) {
  const [set, key] = name.split('_');
  const [size, kind] = (set === 'hull' ? spec.hull : spec.tiled)[key];
  const png = join(WORK, 'maps', `${set}_${key}_${Math.max(size, set === 'hull' ? 2048 : 1024)}.png`);
  let buf = readFileSync(png);
  const meta = await sharp(buf).metadata();
  if (meta.width !== size) buf = await sharp(buf).resize(size, set === 'hull' ? size / 2 : size, { kernel: 'lanczos3' }).png().toBuffer();
  if (colourAsWebp && ROLE[key] === 'color') return { data: await sharp(buf).webp({ quality: 90 }).toBuffer(), mime: 'image/webp' };
  const { ktx2 } = await encodeImage(buf, { role: ROLE[key], etc1s: kind === 'etc1s', quality: 255 });
  return { data: ktx2, mime: 'image/ktx2' };
}

export async function pack(level, { colourAsWebp = false, out = join(OUT, LEVELS[level].file) } = {}) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(join(WORK, 'raw', `${level}.glb`));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const root = doc.getRoot();
  const spec = LEVELS[level];
  let basis = false;
  for (const tex of root.listTextures()) {
    const name = tex.getName().replace(/\.png$/, '').replace(/_\d+$/, '');
    if (!/^(hull|frame|lit)_(bc|n|orm|e)$/.test(name)) throw new Error(`a map of no set: ${name}`);
    const { data, mime } = await packed(name, spec, colourAsWebp);
    tex.setImage(data).setMimeType(mime).setURI(`${name}.${mime === 'image/ktx2' ? 'ktx2' : 'webp'}`).setName(name);
    basis ||= mime === 'image/ktx2';
    console.log(`  ${level} ${name} ${mime} ${(data.length / 1048576).toFixed(2)} MB`);
  }
  if (basis) doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const m of root.listMaterials()) {
    const name = NAMES[m.getName()] ?? m.getName();
    // (one-sided: every face is wound out, and the open side's basin is closed)
    m.setName(name).setDoubleSided(false);
    if (name === 'ds2-reactor-glow') {
      m.setBaseColorFactor([0.02, 0.03, 0.04, 1]).setEmissiveFactor([0.55, 0.85, 1.0]).setMetallicFactor(0).setRoughnessFactor(0.5);
      continue;
    }
    const orm = m.getMetallicRoughnessTexture();
    m.setMetallicFactor(1).setRoughnessFactor(0.75).setEmissiveFactor([1, 1, 1]).setBaseColorFactor([1, 1, 1, 1]);
    if (orm) {
      m.setOcclusionTexture(orm);
      m.getOcclusionTextureInfo().setTexCoord(0);
    }
  }
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) prim.setAttribute('TANGENT', null);
  root.getAsset().extras = { title: 'Death Star II', author: 'tilakpatell.com (procedural: scripts/deathstar2-ilm.mjs)', made: '2026-12-19' };
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: level === 'hq' ? 'high' : 'medium' }));
  await io.write(out, doc);
  const bytes = readFileSync(out).length;
  console.log(`${level}: ${out} ${(bytes / 1048576).toFixed(2)} MB`);
  return bytes;
}

async function lod() {
  // (the far copy bakes its colours from the High cut's colour map, which
  // sharp reads as WebP and not as KTX2: that cut is written so for the bake,
  // then packed again)
  await pack('std', { colourAsWebp: true });
  run(process.execPath, [join(ROOT, 'scripts', 'galaxy-lod.mjs'), 'deathstar2']);
  await pack('std');
}

const STEPS = { maps, geo, export: exportRaw, pack: async () => { for (const level of Object.keys(LEVELS)) await pack(level); }, lod };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const asked = process.argv.slice(2);
  mkdirSync(WORK, { recursive: true });
  for (const step of asked.length ? asked : Object.keys(STEPS)) {
    if (!STEPS[step]) throw new Error(`no step ${step}: ${Object.keys(STEPS).join(', ')}`);
    if (step !== 'maps' && step !== 'geo' && !existsSync(join(WORK, step === 'export' ? 'geo' : 'raw'))) throw new Error(`run the steps before ${step} first`);
    console.log(`── ${step}`);
    await STEPS[step]();
  }
}
