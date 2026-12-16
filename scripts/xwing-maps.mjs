// The X-wing's missing maps, from its own original and its own colour
// (docs/assets/hero-ships.md, "The baked maps"). charles.woods's model came as an
// OBJ with two colour maps and nothing else; the owner: "x wing is missing color
// and layers". Each cut's painted hull (xwing_fuselage, xwing_wings) is given:
//
// - a normal map, baked from the 1,003,732-face original onto the cut
//   (scripts/xwing-maps/bake.py, Blender's Cycles: rays from the cut's hull to
//   the original's surface);
// - occlusion, baked on the cut's own geometry (the same script), never darker than the share of rays that
//   leave the ship from each face (its --expo map: a face with a coplanar twin a hair above it is black to
//   Cycles' rays, which start at the surface);
// - metal and roughness, read from its own colour map (`orm` below): its paint
//   at the ship profile's 0.6, the grime darker than the panel round it
//   rougher, brown dirt rougher still, a small grey speck brighter than what is
//   round it worn through to the metal.
//
// Occlusion, roughness and metal are one map (glTF's order: R, G, B), on the
// colour's own UV, at the colour's size (2,048; the light cut 1,024): nothing is
// made bigger than it was made. The normal map is 4,096 on the full cut (the
// bake's own size); the light cut has none (its budget, below).
//
// And the light cut's nose: its simplifier took the xwing_nose surface (the power
// coupling behind the cockpit and the cap on the nose's tip) from 2,456 faces to
// 41. It gets the full cut's own back.
//
//   node scripts/xwing-maps.mjs <folder of bakes> [hi,lo] [--nose-only]
//
// --nose-only: the light cut's nose and nothing else. The maps wait on the galaxy's arrival budget
// (models.test.js): High had about 100 KB under its 28 MB, and the full cut's maps are several MB.
//
// The folder holds bake.py's PNGs: hi-<material>-{normal,ao,emit}.png (from
// hero/xwing.glb) and lo-<material>-{normal,ao,emit}.png (from hero/xwing.lo.glb).

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { GENERATOR } from './lib/lighter-cuts.mjs';

const ROOT = join(import.meta.dirname, '..');
const HERO = join(ROOT, 'public/models/galaxy/hero');
export const HULL = ['xwing_fuselage', 'xwing_wings'];
// (the light cut within its arrival's budget, models.test.js: 5 MB at Low, 9 at Mid, where it is counted twice,
// as the lighter cut and as the row's own `mid`, so a byte on it costs two. It keeps its occlusion-metal-rough at
// 1,024, WebP quality 75 (a mean error under 3 of 255 a channel), the layer that reads at the range it is drawn;
// a normal map, even at 512 (71 KB), put Mid over. normal 0: none.)
export const CUTS = { hi: { file: 'xwing.glb', normal: 4096, orm: 2048, q: [95, 92] }, lo: { file: 'xwing.lo.glb', normal: 0, orm: 1024, q: [0, 75] } };

const smooth = (x, lo, hi) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// a separable Gaussian, clamped at the edges
function blur(src, w, h, sigma) {
  const r = Math.ceil(sigma * 3);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / sigma) ** 2));
  const sum = k.reduce((a, b) => a + b);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))];
      tmp[y * w + x] = s / sum;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += k[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
      out[y * w + x] = s / sum;
    }
  return out;
}

// metal and roughness from a colour map's texels (sRGB, 3 channels): the roughness and metalness per texel
export function orm(rgb, w, h) {
  const n = w * h;
  const lum = new Float32Array(n);
  const sat = new Float32Array(n);
  const brown = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = linear(rgb[i * 3] / 255);
    const g = linear(rgb[i * 3 + 1] / 255);
    const b = linear(rgb[i * 3 + 2] / 255);
    const top = Math.max(r, g, b);
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sat[i] = top > 1e-4 ? 1 - Math.min(r, g, b) / top : 0;
    brown[i] = r > g && g > b && sat[i] > 0.25 && sat[i] < 0.75 && lum[i] < 0.12 ? 1 : 0;
  }
  const mean = blur(lum, w, h, 24);
  const fine = blur(lum, w, h, 3);
  const rough = new Float32Array(n);
  const metal = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const rel = (lum[i] - mean[i]) / Math.max(mean[i], 1e-3);
    // paint at the ship profile's 0.6 (lib/three/gltf.js, SHIP_PROFILE.roughness[1], what FINISH gave it);
    // grime, darker than the panel round it, rougher; clean paint a little smoother
    let ro = 0.6 + 0.25 * smooth(-rel, 0.1, 0.6) - 0.06 * smooth(rel, 0.05, 0.3);
    // brown dirt and rust (the red paint is saturated and brighter: not this)
    if (brown[i]) ro = Math.max(ro, 0.6 + 0.25 * smooth(sat[i], 0.25, 0.5));
    // worn through to the metal: a small grey speck brighter than what is round it
    const speck = smooth(fine[i] / Math.max(mean[i], 1e-3), 1.25, 1.6) * (1 - smooth(sat[i], 0.1, 0.2)) * smooth(lum[i], 0.15, 0.3);
    metal[i] = 0.8 * speck;
    rough[i] = Math.min(0.92, Math.max(0.3, ro * (1 - speck) + 0.35 * speck));
  }
  return { rough, metal };
}

const raw = async (img, size, channels) => {
  const { data, info } = await sharp(Buffer.from(img), { limitInputPixels: false })
    .resize(size, size, { kernel: 'lanczos3' })
    .removeAlpha()
    .toColourspace(channels === 1 ? 'b-w' : 'srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const webp = async (data, w, h, quality) => new Uint8Array(await sharp(Buffer.from(data), { raw: { width: w, height: h, channels: 3 } }).webp({ quality, effort: 5 }).toBuffer());

async function io() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

// one cut's hull dressed in its maps
async function dress(nio, cut, bakes, nose, { maps = true } = {}) {
  const file = join(HERO, CUTS[cut].file);
  const doc = await nio.read(file);
  await doc.transform(dequantize());
  const { normal: N, orm: O, q: [nq, oq] } = CUTS[cut];
  for (const m of doc.getRoot().listMaterials().filter((m) => maps && HULL.includes(m.getName()))) {
    const name = m.getName();
    const colour = m.getBaseColorTexture();
    const c = await raw(colour.getImage(), O, 3);
    const ao = await raw(await sharp(join(bakes, `${cut}-${name}-ao.png`)).toBuffer(), O, 1);
    // (and its floor: each face's share of the rays that leave the ship, from past a coplanar twin that blacks
    // out Cycles' own rays; no occlusion within 0.8 is darker than that)
    const floor = await raw(await sharp(join(bakes, `${cut}-${name}-emit.png`)).toBuffer(), O, 1);
    const { rough, metal } = orm(c.data, c.w, c.h);
    const px = new Uint8Array(O * O * 3);
    for (let i = 0; i < O * O; i++) {
      px[i * 3] = Math.max(ao.data[i], floor.data[i]);
      px[i * 3 + 1] = Math.round(rough[i] * 255);
      px[i * 3 + 2] = Math.round(metal[i] * 255);
    }
    const ormTex = doc.createTexture(`${name}_orm`).setMimeType('image/webp').setImage(await webp(px, O, O, oq));
    const uv = m.getBaseColorTextureInfo().getTexCoord();
    if (N) {
      const nm = await raw(await sharp(join(bakes, `${cut}-${name}-normal.png`)).toBuffer(), N, 3);
      m.setNormalTexture(doc.createTexture(`${name}_normal`).setMimeType('image/webp').setImage(await webp(nm.data, N, N, nq)));
      m.getNormalTextureInfo().setTexCoord(uv);
    }
    m.setOcclusionTexture(ormTex).setMetallicRoughnessTexture(ormTex);
    m.getOcclusionTextureInfo().setTexCoord(uv);
    m.getMetallicRoughnessTextureInfo().setTexCoord(uv);
    // (the map is the value: the factors multiply it)
    m.setMetallicFactor(1).setRoughnessFactor(1).setOcclusionStrength(1);
  }
  if (nose) {
    // the full cut's own nose in place of the light cut's
    const mine = doc.getRoot().listMeshes().flatMap((me) => me.listPrimitives().map((p) => [me, p])).find(([, p]) => p.getMaterial()?.getName() === 'xwing_nose');
    const theirs = nose.getRoot().listMeshes().flatMap((me) => me.listPrimitives()).find((p) => p.getMaterial()?.getName() === 'xwing_nose');
    const [mesh, old] = mine;
    const prim = doc.createPrimitive().setMaterial(old.getMaterial()).setMode(theirs.getMode());
    const copy = (a) => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized());
    for (const s of theirs.listSemantics()) prim.setAttribute(s, copy(theirs.getAttribute(s)));
    prim.setIndices(copy(theirs.getIndices()));
    mesh.removePrimitive(old);
    mesh.addPrimitive(prim);
    old.dispose();
  }
  await doc.transform(prune());
  if (cut === 'lo') doc.getRoot().getAsset().generator = GENERATOR; // (the light cut's stamp: scripts/lighter-cuts.mjs's list keeps naming it)
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 }));
  await nio.write(file, doc);
  return { file, bytes: statSync(file).size };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const bakes = process.argv[2];
  if (!bakes) throw new Error('usage: node scripts/xwing-maps.mjs <folder of bakes>');
  const nio = await io();
  // (the nose read from the full cut before it is rewritten; the light cut is dressed last)
  const full = await nio.read(join(HERO, CUTS.hi.file));
  await full.transform(dequantize());
  for (const cut of (process.argv[3] ?? 'hi,lo').split(',')) {
    const { file, bytes } = await dress(nio, cut, bakes, cut === 'lo' ? full : null, { maps: !process.argv.includes('--nose-only') });
    console.log(`${(bytes / 1e6).toFixed(2)} MB  ${file}`);
  }
}
