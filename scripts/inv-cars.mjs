// Invincible's cars, from Daniel Zhabotinsky's low-poly cars on Sketchfab
// (CC BY 4.0; public/models/invincible/credits.json names each) into
// public/models/invincible/cars/: a car as two draws, so a street of them is
// instanced (src/components/invincible/world/cars.js).
//
//   paint   its body, white, where the source paints it by a colour alone:
//           the world gives each car its own colour through the instance
//   rest    everything else (trim, tyres, lights, glass, plates, and the
//           body where the source paints it by a picture: the cab, the
//           cruiser) on one atlas of 512-pixel tiles, with its roughness
//           and metal beside it
//
// The cabin is left out (its glass is drawn dark and solid), the badges
// too. Each car is turned nose to +z, stood on the ground and centred, and
// written twice: `<name>.glb` for near by (about 8,000 triangles) and
// `<name>.lod.glb` for the street beyond (about 3,000, its tiles 128
// pixels). The sources are the owner's downloads, kept out of the repo:
//
//   node scripts/inv-cars.mjs <folder with lt80.glb, kiri86.glb, …>

import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/models/invincible/cars');
// each source's nose: +1 toward its own +x, −1 toward −x
export const CARS = { lt80: 1, kiri86: 1, illinois90: 1, sw84: 1, kiri10: 1, taxi: 1, cruiser97: 1 };
const SKIP = /interior|badge/i;
const GLASS = /transperent|transparent/i;
const PAD = 4;

const from = process.argv[2];
if (!from) {
  console.error('usage: node scripts/inv-cars.mjs <folder of the downloaded GLBs>');
  process.exit(1);
}
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// a tile of the atlas from a material's picture (or a flat colour), `size` pixels with its edge repeated round it
async function tile(image, flat, size, { glass = false } = {}) {
  const inner = size - PAD * 2;
  let img = image ? sharp(Buffer.from(image)).resize(inner, inner, { fit: 'fill' }) : sharp({ create: { width: inner, height: inner, channels: 3, background: flat } });
  // (see-through glass is drawn solid: its picture over the dark of the cabin behind it)
  if (image) img = glass ? img.flatten({ background: '#06090c' }).modulate({ brightness: 0.45 }) : img.flatten({ background: '#ffffff' });
  return sharp(await img.png().toBuffer()).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
}

async function build(name, nose) {
  const doc = await io.read(join(from, `${name}.glb`));
  const root = doc.getRoot();
  const groups = { paint: { pos: [], nor: [], uv: [], idx: [] }, rest: { pos: [], nor: [], uv: [], idx: [] } };
  const tiles = []; // a material each
  let paintOf = null;
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const W = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (!mat || SKIP.test(mat.getName())) continue;
      const base = mat.getBaseColorTexture();
      const isPaint = /bodymat/i.test(mat.getName()) && !base;
      if (isPaint) paintOf = mat;
      let t = -1;
      if (!isPaint) {
        t = tiles.findIndex((x) => x.mat === mat);
        if (t < 0) t = tiles.push({ mat }) - 1;
      }
      const g = isPaint ? groups.paint : groups.rest;
      const P = prim.getAttribute('POSITION');
      const N = prim.getAttribute('NORMAL');
      const U = prim.getAttribute('TEXCOORD_0');
      const start = g.pos.length / 3;
      const p = [0, 0, 0];
      const uv = [0, 0];
      for (let i = 0; i < P.getCount(); i++) {
        P.getElement(i, p);
        g.pos.push(W[0] * p[0] + W[4] * p[1] + W[8] * p[2] + W[12], W[1] * p[0] + W[5] * p[1] + W[9] * p[2] + W[13], W[2] * p[0] + W[6] * p[1] + W[10] * p[2] + W[14]);
        N.getElement(i, p);
        const n = [W[0] * p[0] + W[4] * p[1] + W[8] * p[2], W[1] * p[0] + W[5] * p[1] + W[9] * p[2], W[2] * p[0] + W[6] * p[1] + W[10] * p[2]];
        const l = Math.hypot(...n) || 1;
        g.nor.push(n[0] / l, n[1] / l, n[2] / l);
        if (U) U.getElement(i, uv);
        // (kept as the source's, with its tile: placed in the atlas once the tiles are counted)
        g.uv.push(U ? uv[0] : 0.5, U ? uv[1] : 0.5, t);
      }
      const I = prim.getIndices();
      for (let i = 0; i < I.getCount(); i++) g.idx.push(start + I.getScalar(i));
    }
  }

  // nose to +z, on the ground, centred
  const all = [...groups.paint.pos, ...groups.rest.pos];
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < all.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], all[i + k])), (hi[k] = Math.max(hi[k], all[i + k]));
  const mid = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  for (const g of Object.values(groups)) {
    for (let i = 0; i < g.pos.length; i += 3) {
      const x = g.pos[i] - mid[0];
      const z = g.pos[i + 2] - mid[2];
      g.pos[i] = -nose * z;
      g.pos[i + 1] -= mid[1];
      g.pos[i + 2] = nose * x;
      const nx = g.nor[i];
      g.nor[i] = -nose * g.nor[i + 2];
      g.nor[i + 2] = nose * nx;
    }
  }

  // the atlas: as many columns as it takes, two rows
  const cols = Math.ceil(tiles.length / 2);
  const rows = tiles.length > cols ? 2 : 1;
  const uvs = new Float32Array((groups.rest.uv.length / 3) * 2);
  for (let i = 0, j = 0; i < groups.rest.uv.length; i += 3, j += 2) {
    const t = groups.rest.uv[i + 2];
    // (a picture that repeats is taken once: a wheel's or a plate's never does)
    const u = groups.rest.uv[i] - Math.floor(groups.rest.uv[i]);
    const v = groups.rest.uv[i + 1] - Math.floor(groups.rest.uv[i + 1]);
    uvs[j] = ((t % cols) + u) / cols;
    uvs[j + 1] = (Math.floor(t / cols) + v) / rows;
  }
  const atlas = async (size, pick) => {
    const parts = await Promise.all(tiles.map((t) => pick(t.mat, size)));
    return sharp({ create: { width: cols * size, height: rows * size, channels: 3, background: '#000000' } })
      .composite(parts.map((input, i) => ({ input, left: (i % cols) * size, top: Math.floor(i / cols) * size })))
      .png()
      .toBuffer();
  };
  const colour = (m, size) => {
    const c = m.getBaseColorFactor();
    return tile(m.getBaseColorTexture()?.getImage(), { r: c[0] * 255, g: c[1] * 255, b: c[2] * 255 }, size, { glass: GLASS.test(m.getName()) });
  };
  // (glTF's: roughness in green, metal in blue; glass and lamps smooth, the rest as the source says)
  const surface = (m, size) => {
    const smooth = /glass/i.test(m.getName());
    const picture = smooth ? null : m.getMetallicRoughnessTexture()?.getImage();
    return tile(picture, { r: 0, g: (smooth ? 0.08 : m.getRoughnessFactor()) * 255, b: (smooth ? 0.1 : Math.min(0.6, m.getMetallicFactor())) * 255 }, size);
  };

  const write = async (file, { ratio, error, size }) => {
    const out = new Document();
    const buffer = out.createBuffer();
    const scene = out.createScene(name);
    const make = (key, material) => {
      const g = groups[key];
      if (!g.idx.length) return;
      const prim = out
        .createPrimitive()
        .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(new Float32Array(g.pos)).setBuffer(buffer))
        .setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(new Float32Array(g.nor)).setBuffer(buffer))
        .setIndices(out.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.idx)).setBuffer(buffer))
        .setMaterial(material);
      if (key === 'rest') prim.setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(uvs).setBuffer(buffer));
      scene.addChild(out.createNode(key).setMesh(out.createMesh(key).addPrimitive(prim)));
    };
    make('paint', out.createMaterial('paint').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.32).setMetallicFactor(0.45));
    make(
      'rest',
      out
        .createMaterial('rest')
        .setBaseColorTexture(out.createTexture('atlas').setMimeType('image/png').setImage(await atlas(size, colour)))
        .setMetallicRoughnessTexture(out.createTexture('surface').setMimeType('image/png').setImage(await atlas(size, surface))),
    );
    await out.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error }), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await mkdir(OUT, { recursive: true });
    await io.write(join(OUT, file), out);
    let tris = 0;
    for (const m of out.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
    return `${file} ${tris} triangles, ${((await stat(join(OUT, file))).size / 1024).toFixed(0)} KiB`;
  };
  const paint = paintOf ? paintOf.getBaseColorFactor().slice(0, 3).map((v) => +v.toFixed(3)) : null;
  console.log(name, `${cols}×${rows} tiles`, paint ? `paint ${paint}` : 'painted by its picture', `${(hi[0] - lo[0]).toFixed(2)} long, ${(hi[2] - lo[2]).toFixed(2)} wide, ${(hi[1] - lo[1]).toFixed(2)} high`);
  console.log('  ', await write(`${name}.glb`, { ratio: 0.6, error: 0.004, size: 512 }));
  console.log('  ', await write(`${name}.lod.glb`, { ratio: 0.2, error: 0.02, size: 128 }));
}

for (const [name, nose] of Object.entries(CARS)) await build(name, nose);
