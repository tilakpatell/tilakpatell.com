// The galaxy's worlds' far-off buildings: for each surface model with more
// than 20,000 triangles, a light copy beside it
// (public/models/galaxy/surface/<kind>.lod1.glb) that the placer draws past
// three times the model's radius (placer.js: withLod). Unlike the space
// LODs (scripts/galaxy-lod.mjs, colours baked into a few thousand
// triangles), a building far off is still big on the screen, so it keeps
// its textures: a quarter of the triangles (meshoptimizer, borders free to
// move), its maps at half the size, meshopt-compressed like the rest.
//
//   node scripts/galaxy-surface-lod.mjs            every model in the catalogue
//   node scripts/galaxy-surface-lod.mjs theed hive just these
//   node scripts/galaxy-surface-lod.mjs --over=10000 coronetblock …
//                                                  a lower line, for what
//                                                  stands by the dozen (a
//                                                  city's houses)
//
// A model under the line gets no LOD (and an old one is left for the
// catalogue test to catch). The catalogue entry wants `lod: true` for each
// one made: the line printed for it says so.

import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dequantize, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'public', 'models', 'galaxy', 'surface');
export const LOD_OVER = 20000;
const WORTH = 0.65; // an LOD keeps at most this much of its model's triangles

const io = async () => {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
};

export function triangles(doc) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      if (p.getMode() !== 4) continue;
      const idx = p.getIndices();
      n += (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3;
    }
  return n;
}

// every primitive's triangles cut to `keep` of them, by meshoptimizer's
// sloppy simplifier (positions only)
function sloppy(doc, keep) {
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const idx = p.getIndices();
      const pos = p.getAttribute('POSITION');
      if (!idx || !pos || p.getMode() !== 4) continue;
      const indices = Uint32Array.from(idx.getArray());
      const target = Math.max(3, Math.floor((indices.length * keep) / 3) * 3);
      const [out] = MeshoptSimplifier.simplifySloppy(indices, Float32Array.from(pos.getArray()), 3, null, target, 0.02);
      idx.setArray(pos.getCount() > 65535 ? out : Uint16Array.from(out));
      compactPrimitive(p); // (the vertices no triangle uses any more, dropped)
    }
}

// A sloppy cut's colours, off its maps and onto its corners. The sloppy
// simplifier keeps each vertex's own UV but joins vertices of different
// islands of the atlas into one triangle, which then draws a smear of
// whatever lies between them in the picture: a white house with a slate
// roof came out dark and crumpled (Kestro City's, the drop worlds' audit of
// 2026-12-06). So the colours are read while the model still has its own
// triangles (`coloursOf`: each triangle's, at its middle, from the map made
// small, since a triangle of the copy stands for a patch of wall and not a
// pixel of it), and after the cut each corner of each triangle of the copy
// takes the colour of the nearest of them (`bakeColours`). The maps go: the
// copy is its shape and its colours, at a fifth of the bytes.
const BAKE = 256; // texels a side of the map the colours are read from
const CELLS = 24; // a side of the grid the model's triangles are found through
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export async function coloursOf(doc) {
  const maps = new Map();
  const out = new Map();
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const tex = p.getMaterial()?.getBaseColorTexture();
      const [idx, pos, uv] = [p.getIndices(), p.getAttribute('POSITION'), p.getAttribute('TEXCOORD_0')];
      if (!tex?.getImage() || !idx || !pos || !uv || p.getMode() !== 4) continue;
      if (!maps.has(tex)) maps.set(tex, await sharp(tex.getImage()).resize(BAKE, BAKE, { fit: 'fill' }).removeAlpha().raw().toBuffer());
      const px = maps.get(tex);
      const n = idx.getCount() / 3;
      const mid = new Float32Array(n * 3);
      const rgb = new Float32Array(n * 3);
      const [a, t] = [[0, 0, 0], [0, 0]];
      const wrap = (v) => Math.min(BAKE - 1, Math.floor((v - Math.floor(v)) * BAKE));
      for (let i = 0; i < n; i++) {
        let [u, v] = [0, 0];
        for (let c = 0; c < 3; c++) {
          const k = idx.getScalar(i * 3 + c);
          pos.getElement(k, a);
          uv.getElement(k, t);
          for (let d = 0; d < 3; d++) mid[i * 3 + d] += a[d] / 3;
          u += t[0] / 3;
          v += t[1] / 3;
        }
        const o = (wrap(v) * BAKE + wrap(u)) * 3;
        for (let c = 0; c < 3; c++) rgb[i * 3 + c] = toLinear(px[o + c] / 255);
      }
      // (a grid over the model's box: each cell the triangles whose middles are in it)
      const lo = pos.getMin([0, 0, 0]);
      const size = pos.getMax([0, 0, 0]).map((m, d) => Math.max(1e-6, m - lo[d]) / CELLS);
      const cellOf = (q) => q.map((v, d) => Math.max(0, Math.min(CELLS - 1, Math.floor((v - lo[d]) / size[d]))));
      const cells = new Map();
      for (let i = 0; i < n; i++) {
        const [x, y, z] = cellOf([mid[i * 3], mid[i * 3 + 1], mid[i * 3 + 2]]);
        const key = (x * CELLS + y) * CELLS + z;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(i);
      }
      // the colour of the triangle whose middle is nearest q: the cells round q's, a ring wider till one holds any
      const near = (q) => {
        const [cx, cy, cz] = cellOf(q);
        let [best, d2] = [-1, Infinity];
        for (let ring = 1; ring <= CELLS && (best < 0 || ring <= 2); ring++)
          for (let x = Math.max(0, cx - ring); x <= Math.min(CELLS - 1, cx + ring); x++)
            for (let y = Math.max(0, cy - ring); y <= Math.min(CELLS - 1, cy + ring); y++)
              for (let z = Math.max(0, cz - ring); z <= Math.min(CELLS - 1, cz + ring); z++)
                for (const i of cells.get((x * CELLS + y) * CELLS + z) ?? []) {
                  const d = (mid[i * 3] - q[0]) ** 2 + (mid[i * 3 + 1] - q[1]) ** 2 + (mid[i * 3 + 2] - q[2]) ** 2;
                  if (d < d2) [best, d2] = [i, d];
                }
        return best < 0 ? [1, 1, 1] : [rgb[best * 3], rgb[best * 3 + 1], rgb[best * 3 + 2]];
      };
      out.set(p, near);
    }
  return out;
}
// (each triangle of the copy its own three corners, so a colour is a face's and does not run along an edge
// into the next; a corner's colour read a third of the way to the triangle's middle, so a big face keeps some of its picture)
export function bakeColours(doc, colours) {
  const done = new Set();
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const near = colours.get(p);
      const [idx, pos, nor] = [p.getIndices(), p.getAttribute('POSITION'), p.getAttribute('NORMAL')];
      if (!near || !idx || !pos) continue;
      const n = idx.getCount();
      const [P, N, C] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3)];
      const a = [0, 0, 0];
      for (let i = 0; i < n; i += 3) {
        const mid = [0, 0, 0];
        for (let c = 0; c < 3; c++) {
          pos.getElement(idx.getScalar(i + c), a);
          P.set(a, (i + c) * 3);
          for (let d = 0; d < 3; d++) mid[d] += a[d] / 3;
          if (nor) N.set(nor.getElement(idx.getScalar(i + c), a), (i + c) * 3);
        }
        for (let c = 0; c < 3; c++) C.set(near([0, 1, 2].map((d) => P[(i + c) * 3 + d] * (2 / 3) + mid[d] / 3)), (i + c) * 3);
      }
      for (const name of p.listSemantics()) p.setAttribute(name, null);
      p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P));
      if (nor) p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N));
      p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(C));
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(n > 65535 ? Uint32Array.from({ length: n }, (_, i) => i) : Uint16Array.from({ length: n }, (_, i) => i)));
      done.add(p.getMaterial());
    }
  for (const m of done) m.setBaseColorTexture(null).setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9);
}

// one model's light copy: `from` → `to`; resolves to { tris, low, bytes }
// or null when the model is under the line
export async function makeLod(from, to, { ratio = 0.25, error = 0.05, over = LOD_OVER } = {}) {
  const node = await io();
  const doc = await node.read(from);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const tris = triangles(doc);
  if (tris <= over) return null;
  let size = 0;
  for (const t of doc.getRoot().listTextures()) size = Math.max(size, ...(t.getSize() ?? [0]));
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error, lockBorder: false }), prune());
  if (size > 128) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size / 2, size / 2], quality: 80 }));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  let low = triangles(doc);
  let baked = false;
  // (a model the careful simplifier can't take far, all UV seams as the
  // generated ones are, is cut down sloppily: topology ignored, seams and
  // all, and its colours baked to its vertices, its maps left behind)
  if (low > WORTH * tris) {
    await doc.transform(dequantize());
    const colours = await coloursOf(doc);
    sloppy(doc, (ratio * tris) / low);
    bakeColours(doc, colours);
    baked = true;
    // (its new corners packed as the rest were)
    await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    low = triangles(doc);
  }
  // (one that still won't come down isn't worth a second download)
  if (low > WORTH * tris) return { tris, low, bytes: 0, skipped: true };
  await node.write(to, doc);
  return { tris, low, bytes: statSync(to).size, baked };
}

// the kinds kept rigged (people and beasts the actors move: never placed as
// buildings, so never drawn through an LOD), read from the catalogue as written
function rigged() {
  const dir = join(ROOT, 'src', 'components', 'galaxy', 'surface', 'catalog');
  const out = new Set();
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.js') && !f.includes('test')))
    for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/^\s+(\w+): \{[^\n]*\brig: true/gm)) out.add(m[1]);
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const over = Number(args.find((a) => a.startsWith('--over='))?.slice(7) ?? LOD_OVER);
  const only = args.filter((a) => !a.startsWith('--'));
  const skip = rigged();
  const files = readdirSync(DIR).filter((f) => f.endsWith('.glb') && !f.endsWith('.lod1.glb') && !f.endsWith('.ultra.glb') && !skip.has(f.slice(0, -4)));
  for (const f of files) {
    const kind = f.slice(0, -4);
    if (only.length && !only.includes(kind)) continue;
    const to = join(DIR, `${kind}.lod1.glb`);
    const made = await makeLod(join(DIR, f), to, { over });
    if (!made) {
      if (only.length) console.log(`${kind.padEnd(16)} under ${over} triangles: no LOD${existsSync(to) ? ' (an old one is there)' : ''}`);
      continue;
    }
    if (made.skipped) {
      if (existsSync(to)) rmSync(to);
      console.log(`${kind.padEnd(16)} ${made.tris} → ${made.low} triangles: not worth an LOD`);
      continue;
    }
    const full = statSync(join(DIR, f)).size;
    console.log(`${kind.padEnd(16)} ${made.tris} → ${made.low} triangles, ${(full / 1e6).toFixed(2)} → ${(made.bytes / 1e6).toFixed(2)} MB  (lod: true)${made.baked ? '  sloppy: colours baked' : ''}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
