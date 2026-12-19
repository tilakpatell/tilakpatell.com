// Hands a ship's model to Houdini for its fracture: every mesh of the file,
// its node transforms baked in (a mirrored node's triangles turned back the
// right way), as an OBJ in the file's own frame, and beside them the ship's
// frame and the break table the pieces must keep (lib/combat/shipParts.js's
// row, read as lib/combat/flight/breakup.js reads it).
//
//   npx vite-node scripts/houdini/ships/fracture_extract.mjs -- tie
//
// Writes scripts/houdini/ships/.work/<kind>/src/<mesh>.obj and
// scripts/houdini/ships/.work/<kind>/ship.json. Run through vite-node because
// shipParts.js is written for the site's bundler (imports without extensions).
// The ships it knows are SHIPS below: a ship's own file, its metres
// (data/hulls.js) and its mass in kilograms, which the site has nowhere else.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import { partsOf } from '../../../src/lib/combat/shipParts.js';
import { hullOf } from '../../../src/data/hulls.js';
import { bodyEntry, breakTable } from './fracture_lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');

// kg: an estimate, said so in every file it reaches. A TIE/ln is about a light
// jet's mass for its size: 7.24 m and a single seat, its wings thin panels on
// two struts round a 2 m ball. 4,000 kg is taken until the owner gives one.
export const SHIPS = {
  tie: { kg: 4000, kgFrom: 'estimate: a one-seat fighter of 7.24 m, a light jet’s mass for its size' },
};

const kind = process.argv.slice(2).filter((a) => a !== '--')[0] ?? 'tie';
if (!SHIPS[kind]) throw new Error(`no fracture set up for “${kind}”: add it to SHIPS`);
const row = partsOf(kind);
const metres = hullOf(kind).metres;
const file = join(ROOT, 'public', row.file);
const out = join(HERE, '.work', kind);
mkdirSync(join(out, 'src'), { recursive: true });

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(file);
await doc.transform(dequantize());

const mul = (m, [x, y, z], w = 1) => [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w];
const det3 = (m) => m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// normals go through the inverse transpose; the scales here are axis-aligned, so dividing by each scale² is enough
const normalMat = (m) => {
  const sx = Math.hypot(m[0], m[1], m[2]) ** 2, sy = Math.hypot(m[4], m[5], m[6]) ** 2, sz = Math.hypot(m[8], m[9], m[10]) ** 2;
  return [m[0] / sx, m[1] / sx, m[2] / sx, 0, m[4] / sy, m[5] / sy, m[6] / sy, 0, m[8] / sz, m[9] / sz, m[10] / sz, 0, 0, 0, 0, 1];
};

const meshes = [];
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
const seen = new Map();
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const m = node.getWorldMatrix();
  const flip = det3(m) < 0;
  const nm = normalMat(m);
  const parent = node.getParentNode()?.getName() ?? '';
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), nrm = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0');
    const idx = prim.getIndices();
    const P = [], N = [], T = [], F = [];
    const e = [0, 0, 0], u = [0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      const p = mul(m, pos.getElement(i, e));
      P.push(p);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
      N.push(nrm ? norm(mul(nm, nrm.getElement(i, e), 0)) : [0, 1, 0]);
      T.push(uv ? uv.getElement(i, u).slice() : [0, 0]);
    }
    const n = idx ? idx.getCount() : pos.getCount();
    for (let i = 0; i < n; i += 3) {
      const a = idx ? idx.getScalar(i) : i, b = idx ? idx.getScalar(i + 1) : i + 1, c = idx ? idx.getScalar(i + 2) : i + 2;
      F.push(flip ? [a, c, b] : [a, b, c]);
    }
    const base = parent.replace(/[^A-Za-z0-9]+/g, '_');
    const k = (seen.get(base) ?? 0) + 1;
    seen.set(base, k);
    const name = k > 1 ? `${base}_${k}` : base;
    meshes.push({ name, node: parent, mat: prim.getMaterial()?.getName() ?? 'none', P, N, T, F });
  }
}

const mid = lo.map((v, k) => (v + hi[k]) / 2);
const length = hi[2] - lo[2];
const frame = { mid, length, metres, lo, hi };

for (const { name, mat, P, N, T, F } of meshes) {
  const lines = [`# ${kind}: ${name}, material ${mat}, file frame`, `o ${name}`];
  for (const p of P) lines.push(`v ${p[0].toFixed(6)} ${p[1].toFixed(6)} ${p[2].toFixed(6)}`);
  for (const t of T) lines.push(`vt ${t[0].toFixed(6)} ${(1 - t[1]).toFixed(6)}`);
  for (const nn of N) lines.push(`vn ${nn[0].toFixed(5)} ${nn[1].toFixed(5)} ${nn[2].toFixed(5)}`);
  for (const f of F) lines.push(`f ${f.map((i) => `${i + 1}/${i + 1}/${i + 1}`).join(' ')}`);
  writeFileSync(join(out, 'src', `${name}.obj`), lines.join('\n') + '\n');
}

const { kg, kgFrom } = SHIPS[kind];
const ship = {
  kind,
  file: row.file,
  frame,
  kg,
  kgFrom,
  meshes: meshes.map(({ name, node, mat, P, F }) => ({ name, node, mat, verts: P.length, tris: F.length })),
  parts: row.parts.map(({ id, kind: k, box, root, axis, at }) => ({ id, kind: k, box, root: root ?? null, axis: axis ?? null, at: at ?? null })),
  table: breakTable(row, { metres, kg }),
  body: bodyEntry(row, { metres, kg }),
};
writeFileSync(join(out, 'ship.json'), JSON.stringify(ship, null, 1));
console.log(`${kind}: ${meshes.length} meshes, ${meshes.reduce((n, x) => n + x.F.length, 0)} triangles, length ${length.toFixed(3)} file units, ${ship.table.length} breakable parts → ${out}`);
