// The lighter cut of a model that has 2,048-texel maps and no cut of its
// own: <name>.lo.glb beside <name>.glb, the same nodes, mesh, bones and clips
// (the accessors written back as they were read, meshopt-compressed without
// filters, so nothing moves), and each map over LO_MAX texels a side resized
// offline to fit it (Lanczos, WebP). A mid or low device fetches it in place
// of the plain file (src/lib/three/lighterCuts.js, written here; the shared
// loader, src/lib/three/gltf.js, swaps the URL), where it used to fetch the
// whole file and halve each map on a canvas (src/lib/three/textures.js's
// fitTexture). high and ultra fetch the plain file, as before.
//
//   node scripts/lighter-cuts.mjs [--list] [--only <path prefix>] [--force]
//
// --list names the models with no cut and writes nothing. A cut already on
// disk is kept unless --force. The list module is written from what is on
// disk, so it always names exactly the cuts there are.
//
// Left out: Battlefront; a model with a cut of its own (.lo, .hq, .ultra,
// the galaxy surface's .lod1, a station's <name>lo.glb); a model whose maps
// are GPU-compressed (KTX2 is dropped to its fitting mip at load, no canvas).

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { GENERATOR, LO_MAX, hasOwnCut, isCandidate, listModule } from './lib/lighter-cuts.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const LIST = join(ROOT, 'src/lib/three/lighterCuts.js');

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.glb')) out.push(p);
  }
  return out;
}

// the JSON chunk's images, each with its pixel size, read without decoding a mesh
async function header(file, { images: withImages = true } = {}) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) return null;
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + jl));
  const bin = 20 + jl + 8;
  const images = [];
  for (const im of withImages ? (json.images ?? []) : []) {
    if (im.bufferView == null) continue;
    const bv = json.bufferViews[im.bufferView];
    const at = bin + (bv.byteOffset ?? 0);
    const meta = await sharp(b.subarray(at, at + bv.byteLength))
      .metadata()
      .catch(() => null);
    images.push({ mime: im.mimeType, width: meta?.width ?? 0, height: meta?.height ?? 0 });
  }
  return { bytes: b.length, images, extensions: json.extensionsUsed ?? [], generator: json.asset?.generator ?? '' };
}

async function io() {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
}

// every map over LO_MAX brought under it; the rest left byte for byte
async function cut(nio, src, dst) {
  const doc = await nio.read(src);
  let resized = 0;
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage();
    if (!img) continue;
    const meta = await sharp(img).metadata();
    if (Math.max(meta.width, meta.height) <= LO_MAX) continue;
    const out = await sharp(img)
      .resize({ width: LO_MAX, height: LO_MAX, fit: 'inside', kernel: 'lanczos3' })
      .webp({ quality: 90, alphaQuality: 100, effort: 6 })
      .toBuffer();
    t.setImage(new Uint8Array(out)).setMimeType('image/webp');
    if (t.getURI()) t.setURI(t.getURI().replace(/\.(png|jpe?g)$/i, '.webp'));
    resized += 1;
  }
  if (!doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_texture_webp')) {
    const { EXTTextureWebP } = await import('@gltf-transform/extensions');
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
  doc.getRoot().getAsset().generator = GENERATOR;
  // (quantize: the method that writes each accessor as it is, no lossy filter)
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await nio.write(dst, doc);
  return resized;
}

const files = walk(PUBLIC)
  .filter((f) => !/[\\/](battlefront|bf2017|bf2-web)[\\/]/i.test(f))
  .filter((f) => !only || relative(PUBLIC, f).startsWith(only.replace(/^\/?(public\/)?/, '')));
const rows = [];
for (const f of files) {
  const rel = relative(PUBLIC, f).split('\\').join('/');
  if (!isCandidate(rel)) continue;
  const lo = join(PUBLIC, rel.replace(/\.glb$/, '.lo.glb'));
  const ours = existsSync(lo) && (await header(lo, { images: false }))?.generator === GENERATOR;
  if (!ours && hasOwnCut(rel, (r) => existsSync(join(PUBLIC, r)))) continue;
  const h = await header(f);
  if (!h || h.extensions.includes('KHR_texture_basisu')) continue;
  const max = Math.max(0, ...h.images.map((i) => Math.max(i.width, i.height)));
  if (max <= LO_MAX) continue;
  rows.push({ rel, bytes: h.bytes, max });
}

if (flag('list')) {
  for (const r of rows) console.log(`${(r.bytes / 1e6).toFixed(2).padStart(7)} MB  ${r.max}  /${r.rel}`);
  console.log(`${rows.length} models, ${(rows.reduce((a, r) => a + r.bytes, 0) / 1e6).toFixed(1)} MB`);
} else {
  const nio = await io();
  let before = 0;
  let after = 0;
  for (const r of rows) {
    const dst = join(PUBLIC, r.rel.replace(/\.glb$/, '.lo.glb'));
    if (!existsSync(dst) || flag('force')) await cut(nio, join(PUBLIC, r.rel), dst);
    const lo = readFileSync(dst).length;
    before += r.bytes;
    after += lo;
    console.log(`${(r.bytes / 1e6).toFixed(2).padStart(7)} → ${(lo / 1e6).toFixed(2).padStart(6)} MB  /${r.rel}`);
  }
  console.log(`${rows.length} cuts: ${(before / 1e6).toFixed(1)} MB → ${(after / 1e6).toFixed(1)} MB`);
}

// the list the loader reads: every plain file with a cut this script made
// (its generator stamp), whatever --only said this run
if (!flag('list')) {
  const made = [];
  for (const f of walk(PUBLIC)) {
    const rel = relative(PUBLIC, f).split('\\').join('/');
    if (!rel.endsWith('.lo.glb') || !isCandidate(rel.replace(/\.lo\.glb$/, '.glb')) || !existsSync(join(PUBLIC, rel.replace(/\.lo\.glb$/, '.glb')))) continue;
    if ((await header(f, { images: false }))?.generator === GENERATOR) made.push(rel.replace(/\.lo\.glb$/, '.glb'));
  }
  writeFileSync(LIST, listModule(made));
  console.log(`${made.length} listed in ${relative(ROOT, LIST)}`);
}
