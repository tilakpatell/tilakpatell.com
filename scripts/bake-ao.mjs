// Bakes occlusion into the map's models (the design:
// docs/superpowers/specs/2026-12-11-space-light-design.md, D): each corner's
// share of its hemisphere shut by the model's own front faces within 5 % of
// its longest side, rays over the cosine hemisphere, a ray that first meets
// the back of a surface let through (src/lib/three/light/aoBake.js). Written
// into the GLB as `_AO` (one normalized byte a corner, occlusion: 0 open),
// which three's GLTFLoader names `_ao`; each primitive's extras carry the
// model's `aoMean`, which universe/spaceLight.js raises its ambient by.
// The GLB keeps its meshopt compression, quantisation and pictures.
//
//   node scripts/bake-ao.mjs [--check] [file.glb ...]
//
// With no files, the map's models (MODELS). `--check` bakes nothing and
// fails if any of them lacks its `_AO`. A model already baked is refused:
// bake its original (`git show <commit before the bake>:<file>`), so the
// old bytes are never baked twice.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';
import { REACH, RAYS, aoLevel, bakeOcclusion, buildBVH } from '../src/lib/three/light/aoBake.js';

export const MODELS = [
  'public/models/universe/rv-wings.glb',
  'public/models/universe/slave1.glb',
  'public/models/universe/xwing-traffic.glb',
  'public/models/universe/cr90.glb',
  'public/models/universe/venator.glb',
  'public/models/universe/breakingbad.glb',
  'public/models/universe/gaming.glb',
  'public/models/universe/mario.glb',
  'public/models/universe/marvel.glb',
  'public/models/universe/piranha.glb',
  'public/models/universe/trench.glb',
  'public/models/c137/rm/nx5.glb',
  // the hero Falcon (2026-12-16: its mandibles and dish shade the hull; the box mean, lit side, 0.086 → 0.087 with the lift)
  'public/models/universe/arrivals/falcon.glb',
];

// a column-major 4 × 4 applied to a point, and its upper 3 × 3 (inverse
// transpose) to a normal
const apply = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
function normalMatrix(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  // (the inverse's transpose: the cofactors over the determinant)
  return [A / det, B / det, C / det, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det];
}

export async function bakeFile(file, { rays = RAYS, reach = REACH, log = console.log } = {}) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(file);
  const root = doc.getRoot();
  // every drawn primitive where the scene puts it (the first node that draws it, for its own corners)
  const placed = [];
  const seen = new Set();
  for (const scene of root.listScenes())
    scene.traverse((node) => {
      const mesh = node.getMesh();
      if (!mesh || node.getSkin()) return;
      const m = node.getWorldMatrix();
      for (const p of mesh.listPrimitives()) {
        if (p.getMode() !== 4) continue;
        placed.push({ p, m, first: !seen.has(p) });
        seen.add(p);
      }
    });
  const tris = [];
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const v = [];
  for (const { p, m } of placed) {
    const pos = p.getAttribute('POSITION');
    const at = (k) => apply(m, ...pos.getElement(k, v));
    const idx = p.getIndices();
    const n = idx ? idx.getCount() : pos.getCount();
    for (let i = 0; i < n; i += 3) {
      for (let c = 0; c < 3; c++) {
        const w = at(idx ? idx.getScalar(i + c) : i + c);
        tris.push(...w);
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], w[k]);
          hi[k] = Math.max(hi[k], w[k]);
        }
      }
    }
  }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const bvh = buildBVH(Float32Array.from(tris));
  const t0 = Date.now();
  const baked = [];
  for (const { p, m, first } of placed) {
    if (!first) continue;
    const pos = p.getAttribute('POSITION');
    const nor = p.getAttribute('NORMAL');
    const count = pos.getCount();
    const points = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const nm = normalMatrix(m);
    for (let i = 0; i < count; i++) {
      points.set(apply(m, ...pos.getElement(i, v)), i * 3);
      const [x, y, z] = nor ? nor.getElement(i, v) : [0, 1, 0];
      normals.set([nm[0] * x + nm[3] * y + nm[6] * z, nm[1] * x + nm[4] * y + nm[7] * z, nm[2] * x + nm[5] * y + nm[8] * z], i * 3);
    }
    const occlusion = bakeOcclusion({ tris, bvh, points, normals, rays, reach: reach * size });
    const idx = p.getIndices();
    baked.push({ p, points, index: idx ? Array.from(idx.getArray()) : null, occlusion });
  }
  // the model's mean seen openness, every primitive together
  let positions = [];
  let index = [];
  let occlusion = [];
  for (const b of baked) {
    const base = positions.length / 3;
    positions = positions.concat(Array.from(b.points));
    occlusion = occlusion.concat(Array.from(b.occlusion));
    const k = b.index ?? Array.from({ length: b.points.length / 3 }, (_, i) => i);
    index = index.concat(k.map((x) => x + base));
  }
  const level = aoLevel({ positions, index, occlusion });
  const before = fs.statSync(file).size;
  const meshes = root.listMeshes();
  const glb = appendAO(new Uint8Array(fs.readFileSync(file)), {
    mean: level.mean,
    entries: baked.map((b) => {
      const mesh = meshes.findIndex((m) => m.listPrimitives().includes(b.p));
      return { mesh, primitive: meshes[mesh].listPrimitives().indexOf(b.p), occlusion: b.occlusion };
    }),
  });
  fs.writeFileSync(file, glb);
  log(`${file}: ${baked.length} primitives, ${occlusion.length} corners, mean ${level.mean.toFixed(3)} (lift ×${level.lift.toFixed(2)}), ${((Date.now() - t0) / 1000).toFixed(1)} s, ${(before / 1024) | 0} → ${(glb.length / 1024) | 0} KB`);
  return { mean: level.mean, before, after: glb.length };
}

// The occlusion put into a GLB without touching a byte of what's there: a
// stream a primitive appended to its binary chunk (meshopt-compressed where
// the file is, as a VEC4 of normalized bytes, the occlusion in x, since a
// vertex attribute's elements go on 4-byte boundaries), an accessor and a
// `_AO` attribute for it, and the model's mean in each primitive's extras.
// A file baked already is refused: bake its original.
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const pad4 = (n) => (n + 3) & ~3;
export function appendAO(bytes, { entries, mean }) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLen = view.getUint32(12, true);
  if (view.getUint32(16, true) !== JSON_CHUNK) throw new Error('no JSON chunk first');
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const binAt = 20 + jsonLen;
  const binLen = binAt < bytes.length ? view.getUint32(binAt, true) : 0;
  if (binLen && view.getUint32(binAt + 4, true) !== BIN_CHUNK) throw new Error('no BIN chunk second');
  const bin = binLen ? bytes.subarray(binAt + 8, binAt + 8 + binLen) : new Uint8Array(0);
  for (const e of entries) if (json.meshes[e.mesh].primitives[e.primitive].attributes._AO != null) throw new Error('already baked: bake the original');
  json.buffers ??= [{ byteLength: 0 }];
  const binIdx = json.buffers.findIndex((b) => b.uri == null && !b.extensions?.EXT_meshopt_compression?.fallback);
  const fallbackIdx = json.buffers.findIndex((b) => b.extensions?.EXT_meshopt_compression?.fallback);
  const meshopt = fallbackIdx >= 0 && json.extensionsUsed?.includes('EXT_meshopt_compression');
  const parts = [bin];
  let binEnd = bin.length;
  const add = (data) => {
    const at = pad4(binEnd);
    if (at > binEnd) parts.push(new Uint8Array(at - binEnd));
    parts.push(data);
    binEnd = at + data.length;
    return at;
  };
  json.bufferViews ??= [];
  json.accessors ??= [];
  for (const e of entries) {
    const count = e.occlusion.length;
    const raw = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) raw[i * 4] = Math.round(Math.min(1, Math.max(0, e.occlusion[i])) * 255);
    let bv;
    if (meshopt) {
      const packed = MeshoptEncoder.encodeGltfBuffer(raw, count, 4, 'ATTRIBUTES');
      const fb = json.buffers[fallbackIdx];
      const offset = pad4(fb.byteLength);
      fb.byteLength = offset + raw.length;
      bv = { buffer: fallbackIdx, byteOffset: offset, byteLength: raw.length, byteStride: 4, target: 34962, extensions: { EXT_meshopt_compression: { buffer: binIdx, byteOffset: add(packed), byteLength: packed.length, byteStride: 4, mode: 'ATTRIBUTES', count } } };
    } else bv = { buffer: binIdx, byteOffset: add(raw), byteLength: raw.length, byteStride: 4, target: 34962 };
    json.bufferViews.push(bv);
    json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5121, normalized: true, count, type: 'VEC4' });
    const prim = json.meshes[e.mesh].primitives[e.primitive];
    prim.attributes._AO = json.accessors.length - 1;
    prim.extras = { ...(prim.extras ?? {}), aoMean: Number(mean.toFixed(4)) };
  }
  const newBin = new Uint8Array(pad4(binEnd));
  let o = 0;
  for (const p of parts) {
    newBin.set(p, o);
    o += p.length;
  }
  json.buffers[binIdx].byteLength = binEnd;
  let text = new TextEncoder().encode(JSON.stringify(json));
  const jsonPadded = new Uint8Array(pad4(text.length)).fill(0x20);
  jsonPadded.set(text);
  text = jsonPadded;
  const total = 12 + 8 + text.length + 8 + newBin.length;
  const out = new Uint8Array(total);
  const w = new DataView(out.buffer);
  w.setUint32(0, 0x46546c67, true);
  w.setUint32(4, 2, true);
  w.setUint32(8, total, true);
  w.setUint32(12, text.length, true);
  w.setUint32(16, JSON_CHUNK, true);
  out.set(text, 20);
  w.setUint32(20 + text.length, newBin.length, true);
  w.setUint32(24 + text.length, BIN_CHUNK, true);
  out.set(newBin, 28 + text.length);
  return out;
}

export async function checkFile(file) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(file);
  return doc
    .getRoot()
    .listMeshes()
    .every((m) => m.listPrimitives().every((p) => p.getMode() !== 4 || p.getAttribute('_AO')));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const files = args.filter((a) => !a.startsWith('--'));
  const list = files.length ? files : MODELS;
  let bad = 0;
  for (const f of list) {
    if (check) {
      const ok = await checkFile(f);
      if (!ok) {
        bad++;
        console.log(`${f}: not baked (node scripts/bake-ao.mjs ${f})`);
      }
    } else await bakeFile(f);
  }
  if (bad) process.exit(1);
}
