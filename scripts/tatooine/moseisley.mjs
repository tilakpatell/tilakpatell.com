// Mos Eisley, from the owner's bucket: the 2017 game's town (its buildings
// as the site already serves them, levels/mp/tatooine_01's pack), each
// building's lost plaster layer baked back in (./plaster.mjs), packed for the
// standalone Tatooine in public/models/galaxy/bf2017/mos-eisley/ in four cuts:
//
//   <name>.ultra.glb, <name>.hq.glb   the game's LOD 0, 4096 maps
//   <name>.glb                        its LOD 1, 2048
//   <name>.lo.glb                     its LOD 2, 1024
//
// The game's own lighter LODs, so every level is the same building. A
// baked sheet is shared by every building that wears it, so it is a file of
// its own, sheets/<sheet>.<map>[.2k|.1k].webp, which the GLBs name by URI
// (../mos-eisley/sheets/…: published by hash, a loader maps each path to its
// URL through src/data/galaxyAssets.json, as the level packs' do).
// Its maps: the master colour (with smoothness in alpha) and normal from
// the bucket's library (library/masters/<the path the material names>),
// the scan from public/textures/tatooine/<scan>/ at its real metres.
// `manifest.json` beside them gives each one's size, cuts and what was
// baked. Runs with the bucket's keys (scripts/lib/bucket.mjs: ACCESS_KEY and
// SECRET_ACCESS_KEY, or the R2_ names), never printed.
//
//   node scripts/tatooine/moseisley.mjs [name …]     # the town's buildings when none named
//   node scripts/tatooine/moseisley.mjs --list       # which meshes it would take
//   node scripts/tatooine/moseisley.mjs --layout     # where the town stands: public/models/tatooine/mos-eisley-layout.json
//
// The layout is the game's own (the bucket's library/maps-exact placements
// for levels/mp/tatooine_01, its Content and Content_024 sub-levels): each
// building's mesh and its 3×4 transform (rotation rows, then the
// translation), in metres, relative to `origin` (the level pack's spot), y up.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC, bucketEnv, objectUrl } from '../lib/bucket.mjs';
import { bakeSheet, inpaint, junkMask, repeatsFor, stretch } from './plaster.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LEVEL = join(ROOT, 'public', 'models', 'galaxy', 'bf2017', 'levels', 'tatooine');
// (game-derived: published to tilak-assets by scripts/assets-publish.mjs with
// the rest of models/galaxy/bf2017, never committed; Meshy's and Sketchfab's stay in git)
export const OUT = join(ROOT, 'public', 'models', 'galaxy', 'bf2017', 'mos-eisley');
const SCANS = join(ROOT, 'public', 'textures', 'tatooine');
const CACHE = join(ROOT, 'node_modules', '.cache', 'tatooine-moseisley');

// which of the level's meshes are the town's buildings
export const TOWN = /^(moseisley_(house|dome|tower|dockingbay)_|house_0|wall_01_|cantina_01_(exterior|dome)|bazaar_dome_01$|auctionhouse_01$|junkyardhouse_01|dockingbay_01$|dockingbay_01_floor)/;
// the scan a material's lost layer is baked from: plaster into the buildings'
// presets; painted metal only into a door or shutter that came with no maps
// at all (a prop preset with its own maps keeps them: wood stays wood)
export function scanFor(shader = '', name = '', hasMaps = false) {
  if (/BuildingPreset|Plaster|MosEisleyBase|LarsHomesteadCircle(Floor)?_01$/i.test(shader)) return { scan: 'adobe', strength: 0.9 };
  if (!hasMaps && /Door|Shutter/i.test(shader + name)) return { scan: 'paintedmetal', strength: 0.6 };
  return null;
}
// the colour and normal master a material names (its extras' texture slots)
export function mastersOf(textures = {}) {
  const colour = textures.ColorSmoothness ?? textures.colormap ?? textures._CS ?? textures.CS ?? textures._BaseColor ?? textures.BaseColor ?? textures.T_BaseColour;
  const normal = textures.Normal ?? textures.NW ?? textures._Normal ?? textures.T_Normal ?? textures._NAM_texcoord0 ?? textures.NS;
  return { colour, normal };
}

const level = JSON.parse(await readFile(join(LEVEL, 'level.json'), 'utf8'));
const assets = JSON.parse(await readFile(join(ROOT, 'src', 'data', 'galaxyAssets.json'), 'utf8'));
const short = (m) => m.name.split('/').pop().replace(/_mesh\.glb$/, '');
const town = () => level.meshes.filter((m) => m.glb.some(Boolean) && TOWN.test(short(m)));

let bucket;
async function cached(key, get) {
  const file = join(CACHE, key.replace(/[^a-z0-9._-]/gi, '_'));
  if (existsSync(file)) return readFile(file);
  const buf = await get();
  if (!buf) return null;
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, buf);
  return buf;
}
const served = (path) =>
  cached(path, async () => {
    const a = assets[`models/galaxy/bf2017/levels/tatooine/${path}`];
    if (!a) return null;
    const r = await fetch(`${PUBLIC}/${a.hash}/${a.from}`);
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  });
const master = (png) =>
  cached(png, async () => {
    bucket ??= bucketEnv(process.env, fetch);
    if (!bucket) throw new Error('no bucket keys (ACCESS_KEY and SECRET_ACCESS_KEY)');
    // (a colour's master is under masters/ without the `textures/` its path
    // starts with; a normal's, rebuilt for glTF, under derived/ with it)
    const keys = /__normal\.png$/.test(png) ? [`library/derived/${png}`, `library/masters/${png.replace(/^textures\//, '').replace('__normal', '')}`] : [`library/masters/${png.replace(/^textures\//, '')}`];
    for (const key of keys) {
      const r = await bucket.fetch(objectUrl('bf2017-assets', key, bucket.base));
      if (r.ok) return Buffer.from(await r.arrayBuffer());
    }
    return null;
  });

// a GLB with its external images dropped (the served ones point at ../tex/), read
async function readGeometry(io, buf) {
  const jl = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jl).toString());
  const bin = buf.subarray(20 + jl + 8);
  for (const m of json.materials ?? []) {
    const p = m.pbrMetallicRoughness ?? {};
    delete p.baseColorTexture;
    delete p.metallicRoughnessTexture;
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.emissiveTexture;
  }
  delete json.images;
  delete json.textures;
  delete json.samplers;
  json.extensionsUsed = (json.extensionsUsed ?? []).filter((e) => e !== 'KHR_texture_basisu');
  json.extensionsRequired = (json.extensionsRequired ?? []).filter((e) => e !== 'KHR_texture_basisu');
  return io.readJSON({ json, resources: { '@glb.bin': new Uint8Array(bin) } });
}

// an image as raw RGBA, enlarged to `size` with its colour and its alpha
// apart: the sheets keep smoothness in alpha, and a resize premultiplies by
// it, so where the plaster is rough (alpha near 0) the colour was lost
async function rgba(buf, size) {
  const { default: sharp } = await import('sharp');
  const src = sharp(buf, { limitInputPixels: false });
  const meta = await src.metadata();
  const w = size ?? meta.width;
  const h = size ?? meta.height;
  const rgb = await sharp(buf, { limitInputPixels: false }).removeAlpha().resize(w, h, { kernel: 'lanczos3' }).raw().toBuffer();
  const alpha = meta.hasAlpha ? await sharp(buf, { limitInputPixels: false }).extractChannel(3).resize(w, h, { kernel: 'lanczos3' }).raw().toBuffer() : null;
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = rgb[i * 3];
    data[i * 4 + 1] = rgb[i * 3 + 1];
    data[i * 4 + 2] = rgb[i * 3 + 2];
    data[i * 4 + 3] = alpha ? alpha[i] : 255;
  }
  return { w, h, data };
}

// a master with the export's padding inpainted from its plaster, at its own
// size (colour and normal share the colour's mask, scaled to the normal's size)
async function cleaned(colourBuf, normalBuf) {
  const { default: sharp } = await import('sharp');
  const colour = await rgba(colourBuf);
  // (its bare strips found by their alpha row by row, its odd texels by colour)
  const mask = junkMask(colour, 2, 120, (await sharp(colourBuf).metadata()).hasAlpha);
  const fixed = inpaint(colour, mask);
  const png = (img) => sharp(Buffer.from(img.data), { raw: { width: img.w, height: img.h, channels: 4 } }).png().toBuffer();
  let normal = null;
  if (normalBuf) {
    const n = await rgba(normalBuf);
    const m = n.w === colour.w && n.h === colour.h ? mask : new Uint8Array(await sharp(Buffer.from(mask), { raw: { width: colour.w, height: colour.h, channels: 1 } }).resize(n.w, n.h, { kernel: 'nearest' }).raw().toBuffer());
    normal = await png(inpaint(n, m));
  }
  return { colour: await png(fixed), normal };
}

const scans = {};
async function scan(name) {
  if (scans[name]) return scans[name];
  const [color, normal, arm] = await Promise.all(['color', 'normal', 'arm'].map((m) => readFile(join(SCANS, name, `${m}.webp`)).then((b) => rgba(b))));
  const mean = [0, 0, 0];
  for (let i = 0; i < color.data.length; i += 4 * 97) for (let c = 0; c < 3; c++) mean[c] += color.data[i + c];
  const n = color.data.length / (4 * 97);
  const index = JSON.parse(await readFile(join(SCANS, 'index.json'), 'utf8'));
  scans[name] = { color, normal, arm, mean: mean.map((m) => m / n / 255), metres: index[name].metres };
  return scans[name];
}

async function bakeMaterial(doc, mat, source, size) {
  const { default: sharp } = await import('sharp');
  const extras = source.extras ?? {};
  const { colour, normal } = mastersOf(extras.textures);
  const use = scanFor(extras.shader, source.name, !!colour);
  const colourBuf = colour ? await master(colour) : null;
  const normalBuf = normal ? await master(normal.replace(/\.png$/, '__normal.png')) : null;
  const tris = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const sx = Math.hypot(m[0], m[1], m[2]);
    for (const p of mesh.listPrimitives()) {
      if (p.getMaterial() !== mat || !p.getAttribute('TEXCOORD_0')) continue;
      const pos = Float32Array.from(p.getAttribute('POSITION').getArray(), (v) => v * sx);
      const uvA = p.getAttribute('TEXCOORD_0');
      const uv = new Float32Array(uvA.getCount() * 2);
      const e = [0, 0];
      for (let i = 0; i < uvA.getCount(); i++) {
        uvA.getElement(i, e);
        uv[i * 2] = e[0];
        uv[i * 2 + 1] = e[1];
      }
      const idx = p.getIndices()?.getArray() ?? Uint32Array.from({ length: uvA.getCount() }, (_, i) => i);
      tris.push({ pos, uv, idx });
    }
  }
  if (!tris.length) return null;
  const sheetName = (colour ?? source.name).split('/').pop().replace(/\.png$/, '').toLowerCase().replace(/[^a-z0-9_]/g, '_');
  if (!use) return { kept: true, colourBuf, normalBuf, sheet: sheetName };
  // the density the building wears its sheet at, along U and along V
  const all = { pos: [], uv: [], idx: [] };
  for (const t of tris) {
    const base = all.pos.length / 3;
    all.pos.push(...t.pos);
    all.uv.push(...t.uv);
    for (const i of t.idx) all.idx.push(i + base);
  }
  const k = stretch(all.pos, all.uv, all.idx);
  const key = `${colour}|${use.scan}`;
  if (!sheets.has(key)) {
    const flat = await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 200, g: 190, b: 170, alpha: 0.4 } } }).png().toBuffer();
    const clean = colourBuf ? await cleaned(colourBuf, normalBuf) : { colour: flat, normal: normalBuf };
    const unique = {
      color: await rgba(clean.colour, size),
      normal: clean.normal ? await rgba(clean.normal, size) : null,
      alpha: !!colourBuf,
    };
    const detail = await scan(use.scan);
    const repeats = [repeatsFor(k.u, detail.metres), repeatsFor(k.v, detail.metres)];
    const out = bakeSheet({ size, unique, detail, repeats, strength: use.strength, relief: use.relief ?? 1.6 });
    const png = (data) => sharp(Buffer.from(data.buffer), { raw: { width: size, height: size, channels: 4 } }).removeAlpha().png().toBuffer();
    sheets.set(key, { sheet: `${sheetName}.${use.scan}`, scan: use.scan, repeats, metres: [Math.round(k.u * 10) / 10, Math.round(k.v * 10) / 10], color: await png(out.color), normal: await png(out.normal), orm: await png(out.orm) });
  }
  return sheets.get(key);
}
const sheets = new Map();

// one map of a sheet at a level's size, written once (its site path)
const written = new Set();
async function sheetFile(buf, sheet, map, px, quality) {
  const { default: sharp } = await import('sharp');
  const suffix = px >= 4096 ? '' : px >= 2048 ? '.2k' : '.1k';
  const rel = `sheets/${sheet}.${map}${suffix}.webp`;
  if (!written.has(rel)) {
    await mkdir(join(OUT, 'sheets'), { recursive: true });
    await sharp(buf).resize(px, px, { kernel: 'lanczos3' }).webp({ quality }).toFile(join(OUT, rel));
    written.add(rel);
  }
  return rel;
}

// a GLB with its textures named by URI: written without, then its JSON
// given the images (gltf-transform embeds every image it writes to a GLB)
export function withImages(glb, refs) {
  const jl = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jl).toString());
  const rest = glb.subarray(20 + jl);
  json.images = [];
  json.textures = [];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const tex = (uri) => {
    let i = json.images.findIndex((im) => im.uri === uri);
    if (i < 0) i = json.images.push({ uri, mimeType: 'image/webp' }) - 1;
    return json.textures.push({ sampler: 0, source: i }) - 1;
  };
  for (const m of json.materials ?? []) {
    const r = refs.get(m.name);
    if (!r) continue;
    m.pbrMetallicRoughness ??= {};
    if (r.color) m.pbrMetallicRoughness.baseColorTexture = { index: tex(r.color) };
    if (r.normal) m.normalTexture = { index: tex(r.normal) };
    if (r.orm) {
      const t = tex(r.orm);
      m.pbrMetallicRoughness.metallicRoughnessTexture = { index: t };
      m.occlusionTexture = { index: t };
      m.pbrMetallicRoughness.roughnessFactor = 1;
      m.pbrMetallicRoughness.metallicFactor = 1;
    }
  }
  if (!json.images.length) {
    delete json.images;
    delete json.textures;
    delete json.samplers;
  }
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + text.length + rest.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([head, text, rest]);
}

async function writeCut(io, geometry, maps, file, px) {
  const doc = await readGeometry(io, geometry);
  const refs = new Map();
  for (const mat of doc.getRoot().listMaterials()) {
    const m = maps.get(mat.getName());
    if (!m) continue;
    const up = (rel) => `../mos-eisley/${rel}`;
    if (m.color)
      refs.set(mat.getName(), {
        color: up(await sheetFile(m.color, m.sheet, 'color', px, 88)),
        normal: up(await sheetFile(m.normal, m.sheet, 'normal', px, 90)),
        orm: up(await sheetFile(m.orm, m.sheet, 'orm', px, 86)),
      });
    else if (m.colourBuf)
      refs.set(mat.getName(), {
        color: up(await sheetFile(m.colourBuf, m.sheet, 'color', Math.min(px, 1024), 90)),
        normal: m.normalBuf ? up(await sheetFile(m.normalBuf, m.sheet, 'normal', Math.min(px, 1024), 92)) : null,
      });
  }
  // (the served geometry is quantized, its scale on the node: read it out
  // to floats first, or meshopt's own quantizing collapses it)
  // (keepAttributes: the maps are named after this, so prune would see no map
  // reading the UVs and drop them)
  await doc.transform(dequantize(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const glb = withImages(Buffer.from(await io.writeBinary(doc)), refs);
  await writeFile(file, glb);
  return glb.length;
}

async function one(io, m) {
  const name = short(m);
  const paths = m.glb.filter(Boolean);
  const lod = (n) => paths[Math.min(n, paths.length - 1)];
  const g0 = await served(lod(0));
  if (!g0) throw new Error(`${name}: not served`);
  // the raw source: its materials' extras name the game's shaders and masters
  bucket ??= bucketEnv(process.env, fetch);
  const src = await cached(`web/${m.name}`, async () => {
    const r = await bucket.fetch(objectUrl('bf2017-assets', `web/${m.name}`, bucket.base));
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  });
  const srcJson = JSON.parse(src.subarray(20, 20 + src.readUInt32LE(12)).toString());
  const doc = await readGeometry(io, g0);
  const maps = new Map();
  const baked = [];
  for (const mat of doc.getRoot().listMaterials()) {
    const source = (srcJson.materials ?? []).find((x) => x.name === mat.getName()) ?? { name: mat.getName() };
    const r = await bakeMaterial(doc, mat, source, 4096);
    if (r) maps.set(mat.getName(), r);
    if (r?.scan) baked.push(`${mat.getName()}: ${r.scan}`);
  }
  await mkdir(OUT, { recursive: true });
  const cuts = {};
  for (const [tier, suffix, n, px] of [['ultra', '.ultra', 0, 4096], ['hq', '.hq', 0, 4096], ['mid', '', 1, 2048], ['lo', '.lo', 2, 1024]]) {
    const file = join(OUT, `${name}${suffix}.glb`);
    const bytes = await writeCut(io, await served(lod(n)), maps, file, px);
    cuts[tier] = { file: `${name}${suffix}.glb`, lod: Math.min(n, paths.length - 1), tex: px, bytes };
  }
  console.log(`${name}: ${baked.join(', ') || 'nothing to bake'}; ultra ${(cuts.ultra.bytes / 1e3).toFixed(0)} kB`);
  return { game: m.name, bounds: m.bounds, baked, cuts };
}

// the town's placements, from the map's exact placements (pure: tested)
export const TOWN_SUBS = /\/(Content|Content_024)$/;
export function layoutOf(placements, origin) {
  const town = placements.filter((p) => TOWN_SUBS.test(p.sub) && TOWN.test(p.mesh.split('/').pop().replace(/_mesh$/, '')));
  return town.map((p) => {
    const m = p.t64.map((v) => Math.round(v * 1e4) / 1e4);
    for (let k = 0; k < 3; k++) m[9 + k] = Math.round((p.t64[9 + k] - origin[k]) * 1000) / 1000;
    return { mesh: p.mesh.split('/').pop().replace(/_mesh$/, ''), m };
  });
}

async function layout() {
  bucket ??= bucketEnv(process.env, fetch);
  const text = (await cached('placements-tatooine_01.jsonl', async () => {
    const r = await bucket.fetch(objectUrl('bf2017-assets', 'library/maps-exact/levels/mp/tatooine_01/tatooine_01.placements.jsonl', bucket.base));
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  })).toString();
  const placements = text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const town = layoutOf(placements, level.origin);
  const file = join(ROOT, 'public', 'models', 'tatooine', 'mos-eisley-layout.json');
  const out = { from: 'levels/mp/tatooine_01 (Star Wars Battlefront II, 2017), the Content and Content_024 sub-levels', origin: level.origin, matrix: '3x4: three rotation-and-scale rows, then x, y, z in metres from origin', models: 'public/models/galaxy/bf2017/mos-eisley/<mesh>{.ultra,.hq,,.lo}.glb', placements: town };
  await writeFile(file, `${JSON.stringify(out)}\n`);
  console.log(`${town.length} placements of ${new Set(town.map((p) => p.mesh)).size} buildings → ${file}`);
}

async function main(argv) {
  if (argv.includes('--layout')) return layout();
  const names = argv.filter((a) => !a.startsWith('--'));
  const list = town().filter((m) => !names.length || names.includes(short(m)));
  if (argv.includes('--list')) {
    for (const m of list) console.log(short(m));
    console.log(list.length, 'meshes');
    return;
  }
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const manifestFile = join(OUT, 'manifest.json');
  const manifest = existsSync(manifestFile) ? JSON.parse(await readFile(manifestFile, 'utf8')) : {};
  for (const m of list) {
    try {
      manifest[short(m)] = await one(io, m);
      // each shared sheet's detail, for a scene that lays the scan itself up
      // close at full density: which scan, how many repeats along U and V,
      // and the metres one unit of the sheet's UV spans along each
      manifest.sheets = Object.assign(manifest.sheets ?? {}, Object.fromEntries([...sheets.values()].map((x) => [x.sheet, { scan: x.scan, repeats: x.repeats, metres: x.metres }])));
      await writeFile(manifestFile, `${JSON.stringify(manifest, null, 1)}\n`);
    } catch (e) {
      console.log(`${short(m)}: ${e.message}`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
