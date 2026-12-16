// Packs one of Tatooine's models from its raw download (a Sketchfab GLB, a
// Meshy GLB) into the site's four cuts, in public/models/tatooine/:
//
//   <name>.ultra.glb  Ultra   up to 300k triangles, 8192 maps   (scripts/gen3d/budget.mjs ULTRA)
//   <name>.hq.glb     High    up to 120k, 4096
//   <name>.glb        Mid     up to 60k, 2048
//   <name>.lo.glb     Low     up to 20k, 1024
//
// The same model at every level, lighter (docs/health/RULES.md: Low is the
// same picture, made to run). Each cut is simplified from the raw mesh (not
// from the cut above), its maps WebP, never enlarged past the source's own
// size, meshopt-compressed. The model is set in the world's frame: y up,
// metres, its footprint's middle at x = z = 0, its lowest point at
// y = -sink (a thing half buried, a homestead's pit, sits below the ground
// line), turned by `yaw` degrees so its front faces +z.
//
//   node scripts/tatooine/pack.mjs <raw.glb> <name> --metres 30 [--along w|h|l] [--faces 300000]
//        [--tex 8192] [--sink 0] [--yaw 0] [--upz]
//
// `--along`: what `--metres` measures, the width across x (w, the default:
// the longer of x and z), the height (h) or the length along z (l).
// `--upz` for a model made z up. Prints the manifest's entry, and writes it
// into public/models/tatooine/manifest.json (credit added by the caller).

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, getBounds, meshopt, metalRough, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ULTRA, cutsFor, triangles } from '../gen3d/budget.mjs';
import { toneMatrix } from './textures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const MODELS = join(ROOT, 'public', 'models', 'tatooine');
export const MANIFEST = join(MODELS, 'manifest.json');

// the four cuts of a model asked at `faces` (its ultra cut's), largest first
export function cutsOf(faces = ULTRA.faces, tex = ULTRA.tex) {
  return Object.entries(cutsFor(faces, tex, { ultra: true })).map(([tier, c]) => ({ tier, file: c.suffix, faces: c.faces, tex: c.tex, bytes: c.bytes }));
}

// the scale and offset that put a box of the model's raw bounds into the
// world's frame (pure: tested)
export function placement({ min, max }, { metres, along = 'w', sink = 0 }) {
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const measured = along === 'h' ? size[1] : along === 'l' ? size[2] : Math.max(size[0], size[2]);
  if (!(measured > 0)) throw new Error('the model has no size');
  const s = metres / measured;
  return {
    scale: s,
    offset: [(-s * (min[0] + max[0])) / 2, -s * min[1] - sink, (-s * (min[2] + max[2])) / 2],
    size: size.map((v) => Math.round(v * s * 100) / 100),
  };
}

const rotY = (deg) => {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
};
const UPZ = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

// every node under one, so a transform set on it is the model's
function wrap(doc, matrix) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  for (const extra of root.listScenes()) if (extra !== scene) extra.dispose();
  const top = doc.createNode('tatooine').setMatrix(matrix);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    top.addChild(child);
  }
  scene.addChild(top);
  return { scene, top };
}

let io;
async function getIO() {
  if (io) return io;
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  return io;
}

async function cutOnce(raw, name, cut, { metres, along, sink, yaw, upz, quality, sharp, io, toward }) {
  const doc = await io.read(raw);
  const root = doc.getRoot();
  const before = triangles(doc);
  await doc.transform(dedup(), metalRough(), prune());
  let turn = rotY(yaw);
  if (upz) turn = mul(turn, UPZ);
  const { scene, top } = wrap(doc, turn);
  const placed = placement(getBounds(scene), { metres, along, sink });
  const s = placed.scale;
  top.setMatrix(mul([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, ...placed.offset, 1], turn));
  if (before > cut.faces * 1.02) {
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: cut.faces / before, error: 0.0005, lockBorder: false }));
    // looser passes where the first stopped short of the budget (a model of
    // many small parts and seams, the sandcrawler, holds on to its edges)
    for (const error of [0.01, 0.03, 0.08]) {
      if (triangles(doc) <= cut.faces * 1.04) break;
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: (cut.faces / triangles(doc)) * 0.98, error }));
    }
    // last: where seams still hold it over (a scan's thousands of UV islands,
    // the sandcrawler's parts), meshoptimizer's sloppy simplifier, which
    // keeps a subset of the vertices (so their UVs) and ignores the seams
    if (triangles(doc) > cut.faces * 1.04) sloppy(doc, (cut.faces / triangles(doc)) * 0.97);
  }
  // (`toward`: the colour maps brought to a scene's rock: desaturated by
  // `sat`, then each channel scaled so the map's mean lands on `rgb` (sRGB),
  // its stains and grain kept)
  if (toward) {
    const colourMaps = new Set(root.listMaterials().map((m) => m.getBaseColorTexture()).filter(Boolean));
    for (const t of colourMaps) {
      const img = sharp(Buffer.from(t.getImage()));
      const grey = toneMatrix({ sat: toward.sat ?? 0.5 });
      // (rendered first: sharp's stats read its input, not the pipeline before them)
      const greyed = await sharp(Buffer.from(t.getImage())).recomb(grey).png().toBuffer();
      const { channels } = await sharp(greyed).stats();
      const tint = towardTint(channels.slice(0, 3).map((c) => c.mean), toward.rgb);
      const png = await img.recomb(toneMatrix({ sat: toward.sat ?? 0.5, tint })).png().toBuffer();
      t.setImage(new Uint8Array(png)).setMimeType('image/png');
    }
  }
  const largest = Math.max(...root.listTextures().map((t) => Math.max(...(t.getSize() ?? [0, 0]))), 0);
  const px = Math.min(cut.tex, largest || cut.tex);
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = join(MODELS, `${name}${cut.file}.glb`);
  await io.write(file, doc);
  return { placed, before, px, bytes: (await stat(file)).size, tris: Math.round(triangles(doc)), quality };
}

function sloppy(doc, ratio) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of [...mesh.listPrimitives()]) {
      const indices = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      // (triangles only: a line or point primitive, a cable, is left as it is)
      if (!indices || !pos || prim.getMode() !== 4 || indices.getCount() % 3) continue;
      const src = Uint32Array.from(indices.getArray());
      const target = Math.max(3, Math.floor((src.length * ratio) / 3) * 3);
      // (a quantized position is padded to four components: its stride is the accessor's)
      const positions = Float32Array.from(pos.getArray());
      const [out] = MeshoptSimplifier.simplifySloppy(src, positions, pos.getElementSize(), null, target, 1);
      // (a small part it empties goes: an accessor of nothing stops the encoder)
      if (out.length < 3) {
        prim.dispose();
        continue;
      }
      indices.setArray(pos.getCount() > 65535 ? out : Uint16Array.from(out));
    }
  }
}

// the per-channel scale that takes a map's mean (sRGB, 0..255) to a target (pure: tested)
export const towardTint = (mean, rgb) => mean.map((m, i) => (m > 1 ? rgb[i] / m : 1));

export async function pack(raw, name, { metres, along = 'w', faces = ULTRA.faces, tex = ULTRA.tex, texAt = {}, sink = 0, yaw = 0, upz = false, toward = null }) {
  const { default: sharp } = await import('sharp');
  const io = await getIO();
  await mkdir(MODELS, { recursive: true });
  const entry = { metres, along, sink, cuts: {} };
  // (`texAt`: a level's maps smaller still, for a model of many part maps)
  for (const cut of cutsOf(faces, tex).map((c) => (texAt[c.tier] ? { ...c, tex: Math.min(c.tex, texAt[c.tier]) } : c))) {
    // (a cut over its cap is made again with its maps squeezed harder: a
    // model of many part maps, the sandcrawler's 42, is mostly maps)
    let made = null;
    for (const quality of cut.tier === 'lo' ? [80, 72, 64, 56] : [86, 78, 70, 62, 55]) {
      made = await cutOnce(raw, name, cut, { metres, along, sink, yaw, upz, quality, sharp, io, toward });
      if (made.bytes <= cut.bytes) break;
    }
    const { placed, before, px, bytes, tris } = made;
    if (tris > cut.faces * 1.05) throw new Error(`${name}${cut.file}.glb: ${tris} triangles, over ${cut.faces}`);
    if (bytes > cut.bytes) throw new Error(`${name}${cut.file}.glb: ${(bytes / 1e6).toFixed(1)} MB, over ${(cut.bytes / 1e6).toFixed(1)} MB`);
    entry.size = placed.size;
    entry.footprint = Math.round((Math.hypot(placed.size[0], placed.size[2]) / 2) * 100) / 100;
    entry.cuts[cut.tier] = { file: `${name}${cut.file}.glb`, tris, tex: px, bytes };
    console.log(`  ${name}${cut.file}.glb  ${Math.round(before)} → ${tris} tris, ${px} px maps, ${(bytes / 1e6).toFixed(2)} MB`);
  }
  return entry;
}

export async function record(name, entry) {
  const manifest = existsSync(MANIFEST) ? JSON.parse(await readFile(MANIFEST, 'utf8')) : {};
  manifest[name] = { ...manifest[name], ...entry };
  const sorted = Object.fromEntries(Object.keys(manifest).sort().map((k) => [k, manifest[k]]));
  await writeFile(MANIFEST, `${JSON.stringify(sorted, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [raw, name, ...rest] = process.argv.slice(2);
  const opt = (k, d) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : d);
  if (!raw || !name || !opt('metres')) {
    console.error('usage: node scripts/tatooine/pack.mjs <raw.glb> <name> --metres m [--along w|h|l] [--faces n] [--tex px] [--sink m] [--yaw deg] [--upz]');
    process.exit(1);
  }
  const entry = await pack(raw, name, {
    metres: Number(opt('metres')),
    along: opt('along', 'w'),
    faces: Number(opt('faces', ULTRA.faces)),
    tex: Number(opt('tex', ULTRA.tex)),
    sink: Number(opt('sink', 0)),
    yaw: Number(opt('yaw', 0)),
    upz: rest.includes('--upz'),
  });
  await record(name, entry);
  console.log(JSON.stringify(entry));
}
