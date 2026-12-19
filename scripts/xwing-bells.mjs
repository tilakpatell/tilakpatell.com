// The X-wing light cut's four engine bells, mended from the full cut's own.
//
// When xwing.lo.glb was thinned, each engine's mouth was closed by a few flat
// pieces (the ships lane's order on #3001, 7800807672). This takes each bell
// from xwing.glb (the shell and the grill inside it, every triangle whose
// middle lies within BELL of an engine's axis and behind its z), thins it only
// as far as it stays round, hollow and open (each judged against the full
// cut's own bell by rays, below), and puts it in the light cut in place of the
// crushed one. Nothing else in the file is touched: its other triangles, its
// texture coordinates, its maps and its node frames are kept as they are, and
// the new vertices are written on the light cut's own quantization grid.
//
// It takes the file as it finds it (#2989 changes the same file's maps), and a
// second run gives the same file as the first: the bell it put in is taken out
// and put in again.
//
//   node scripts/xwing-bells.mjs [--dry]      measures, and writes hero/xwing.lo.glb unless --dry

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { GENERATOR } from './lib/lighter-cuts.mjs';

// In the file's frame (nose toward −z, +y up; 1.093 m a unit): each engine's
// axis runs along z through its nozzle (7801449606: (±1.495, ±0.7665, 5.98)).
export const ENGINES = [
  [1.495, 0.7665],
  [1.495, -0.7665],
  [-1.495, 0.7665],
  [-1.495, -0.7665],
];
// The bell: within 0.30 of the axis (its outer lip is 0.28; the wing round it
// starts past 0.40) and behind z 4.85 (a ring where both cuts have an edge loop
// on the can, so the seam lies on the same cylinder in both).
export const BELL = { r: 0.3, z: 4.85 };
// The materials the bell is made of: its shell, and the grill in its throat.
export const SHELL = 'xwing_wings';
export const GRILL = 'xwing_fuselage';

// Which engine a point belongs to, or −1.
export function engineOf(x, y, z) {
  if (z < BELL.z) return -1;
  for (let e = 0; e < ENGINES.length; e++) if (Math.hypot(x - ENGINES[e][0], y - ENGINES[e][1]) < BELL.r) return e;
  return -1;
}

// Triangles split by where their middles lie: [kept, bell], as index arrays.
export function splitBell(pts, idx) {
  const keep = [];
  const bell = [];
  for (let t = 0; t < idx.length; t += 3) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let k = 0; k < 3; k++) {
      const v = idx[t + k] * 3;
      x += pts[v] / 3;
      y += pts[v + 1] / 3;
      z += pts[v + 2] / 3;
    }
    (engineOf(x, y, z) >= 0 ? bell : keep).push(idx[t], idx[t + 1], idx[t + 2]);
  }
  return [keep, bell];
}

// ---- judging a bell, by rays ----

// The nearest hit of a ray (o + t·d, t > 0) on a soup of triangles (9 numbers
// each), or Infinity.
export function nearest(soup, o, d) {
  let best = Infinity;
  for (let i = 0; i < soup.length; i += 9) {
    const e1x = soup[i + 3] - soup[i], e1y = soup[i + 4] - soup[i + 1], e1z = soup[i + 5] - soup[i + 2];
    const e2x = soup[i + 6] - soup[i], e2y = soup[i + 7] - soup[i + 1], e2z = soup[i + 8] - soup[i + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = o[0] - soup[i], sy = o[1] - soup[i + 1], sz = o[2] - soup[i + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-6 && t < best) best = t;
  }
  return best;
}

// Open: rays straight into the mouth from behind, on a polar grid within 0.17
// of the axis (inside the lip's 0.21), and the share that meet something
// before the grill's depth (z 5.8: a cap across the mouth). The full cut's
// bells: none.
export const MOUTH = { r: 0.17, capZ: 5.8, from: 8 };
export function capped(soup, [cx, cy]) {
  let n = 0;
  let hit = 0;
  for (let ri = 0; ri <= 6; ri++) {
    const r = (MOUTH.r * ri) / 6;
    const k = ri === 0 ? 1 : 24;
    for (let a = 0; a < k; a++) {
      const th = (2 * Math.PI * a) / k + ri * 0.13;
      const o = [cx + r * Math.cos(th), cy + r * Math.sin(th), MOUTH.from];
      const t = nearest(soup, o, [0, 0, -1]);
      n++;
      if (MOUTH.from - t > MOUTH.capZ) hit++;
    }
  }
  return hit / n;
}

// Round and hollow: rays out from the axis at slices along the bell, and the
// radius each meets the shell's inside at (Infinity where it meets nothing).
export const SLICES = [4.95, 5.15, 5.35, 5.55, 5.75, 5.92];
export const SPOKES = 72;
export function radii(soup, [cx, cy]) {
  const out = [];
  for (const z of SLICES) {
    for (let a = 0; a < SPOKES; a++) {
      const th = (2 * Math.PI * (a + 0.37)) / SPOKES;
      out.push(nearest(soup, [cx, cy, z], [Math.cos(th), Math.sin(th), 0]));
    }
  }
  return out;
}

// A cut's bell against the full cut's: the share of spokes whose radius is
// within `tol` of the full cut's (a miss where the full cut hits, or the
// reverse, is a fail).
export function roundAgainst(cut, full, tol = 0.012) {
  let ok = 0;
  for (let i = 0; i < full.length; i++) {
    const a = cut[i];
    const b = full[i];
    if ((a === Infinity && b === Infinity) || Math.abs(a - b) <= tol) ok++;
  }
  return ok / full.length;
}

// What a bell must keep, thinned, against the full cut's.
export const PASS = { round: 0.98, cappedOver: 0.02 };

// ---- the file ----

const ROOT = join(import.meta.dirname, '..');
const HERO = join(ROOT, 'public/models/galaxy/hero');

async function io() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

const apply = (W, v) => [W[0] * v[0] + W[4] * v[1] + W[8] * v[2] + W[12], W[1] * v[0] + W[5] * v[1] + W[9] * v[2] + W[13], W[2] * v[0] + W[6] * v[1] + W[10] * v[2] + W[14]];
// (the nodes are scaled and moved, never turned: KHR_mesh_quantization's own transforms)
const unapply = (W, p) => [(p[0] - W[12]) / W[0], (p[1] - W[13]) / W[5], (p[2] - W[14]) / W[10]];

// Every primitive the bell is made of, with its world positions.
function parts(doc) {
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const W = node.getWorldMatrix();
    if (Math.abs(W[1]) + Math.abs(W[2]) + Math.abs(W[4]) + Math.abs(W[6]) + Math.abs(W[8]) + Math.abs(W[9]) > 1e-9) throw new Error(`${node.getName()} is turned; the mend expects only scale and offset`);
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial()?.getName();
      if (mat !== SHELL && mat !== GRILL) continue;
      const P = prim.getAttribute('POSITION');
      const pts = new Float32Array(P.getCount() * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < P.getCount(); i++) pts.set(apply(W, P.getElement(i, v)), i * 3);
      // (a node of the cut file, scripts/xwing-parts.mjs, is `<part>--<the file's own node>`)
      out.push({ key: `${node.getName().split('--').pop()}|${mat}`, mat, node, W, prim, pts, idx: Array.from(prim.getIndices().getArray()) });
    }
  }
  return out;
}

function soupOf(list, engine, mats) {
  const s = [];
  for (const { pts, tris, mat } of list) {
    if (!mats.includes(mat)) continue;
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
      if (engineOf((pts[a] + pts[b] + pts[c]) / 3, (pts[a + 1] + pts[b + 1] + pts[c + 1]) / 3, (pts[a + 2] + pts[b + 2] + pts[c + 2]) / 3) !== engine) continue;
      s.push(pts[a], pts[a + 1], pts[a + 2], pts[b], pts[b + 1], pts[b + 2], pts[c], pts[c + 1], pts[c + 2]);
    }
  }
  return s;
}

// A triangle by its three corners, the same whichever corner comes first.
export function triKey(pts, idx, t) {
  const c = [0, 1, 2].map((k) => Array.from(pts.subarray(idx[t + k] * 3, idx[t + k] * 3 + 3)).join(','));
  const r = c.indexOf([...c].sort()[0]);
  return [c[r], c[(r + 1) % 3], c[(r + 2) % 3]].join(';');
}

// The four bells judged: worst roundness against the full cut, worst capped share.
export function judge(list, fullList) {
  let round = 1;
  let cap = 0;
  for (let e = 0; e < ENGINES.length; e++) {
    const full = radii(soupOf(fullList, e, [SHELL]), ENGINES[e]);
    round = Math.min(round, roundAgainst(radii(soupOf(list, e, [SHELL]), ENGINES[e]), full));
    cap = Math.max(cap, capped(soupOf(list, e, [SHELL, GRILL]), ENGINES[e]) - capped(soupOf(fullList, e, [SHELL, GRILL]), ENGINES[e]));
  }
  return { round, capped: cap };
}

// The full cut's bell triangles, thinned to an error (in the file's units) with
// their seam with the can held.
// (every open edge held: the seam with the can, the grill's loose pieces and
// each texture seam stay where they are)
function thin({ pts, tris }, error) {
  if (!error) return tris;
  const [out] = MeshoptSimplifier.simplify(new Uint32Array(tris), pts, 3, 0, error, ['LockBorder', 'ErrorAbsolute']);
  return Array.from(out);
}

// The full cut's points put on the light cut's grid (each node's own scale and
// offset, 16 bits a side), so a bell is chosen the same way in either file and a
// second run takes out exactly what the first put in.
function onGrid(h, l) {
  const pts = new Float32Array(h.pts.length);
  for (let i = 0; i < pts.length; i += 3) {
    const q = unapply(l.W, [h.pts[i], h.pts[i + 1], h.pts[i + 2]]).map((c) => Math.round(Math.max(-1, Math.min(1, c)) * 32767) / 32767);
    pts.set(apply(l.W, q), i);
  }
  return { ...h, pts, W: l.W };
}

const TRIES = [0.0005, 0.001, 0.0015, 0.002, 0.003, 0.004, 0.006, 0.008, 0.01, 0.012, 0.016, 0.02, 0.025, 0.03, 0.04];

// Both cuts read, the full cut's bells on the light cut's grid, and the light
// cut's bells as they stand, judged against them.
async function read() {
  const nio = await io();
  const lo = await nio.read(join(HERO, 'xwing.lo.glb'));
  const his = parts(await nio.read(join(HERO, 'xwing.glb')));
  const los = parts(lo);
  const fullBells = his.map((h) => {
    const l = los.find((x) => x.key === h.key);
    if (!l) throw new Error(`the light cut has no ${h.key}`);
    const g = onGrid(h, l);
    return { ...g, tris: splitBell(g.pts, g.idx)[1] };
  });
  const judged = judge(
    los.map((l) => ({ ...l, tris: l.idx })),
    fullBells,
  );
  return { nio, lo, los, fullBells, judged };
}

// The light cut's bells as they stand, against the full cut's.
export async function measure() {
  return (await read()).judged;
}

export async function mend({ write = true } = {}) {
  const { nio, lo, los, fullBells, judged: before } = await read();
  // (the bells are mended on the file as made, before scripts/xwing-parts.mjs cuts it into its parts)
  if (lo.getRoot().listNodes().some((n) => n.getName().includes('--'))) throw new Error('the light cut is cut into its parts already: mend its bells on the uncut file, then cut it again');
  // thinned as far as the bells still pass
  let chosen = { error: 0, bells: fullBells };
  for (const error of TRIES) {
    const bells = fullBells.map((b) => ({ ...b, tris: thin(b, error) }));
    const j = judge(bells, fullBells);
    if (j.round < PASS.round || j.capped > PASS.cappedOver) break;
    chosen = { error, bells, judged: j };
  }
  const bellTris = chosen.bells.reduce((n, b) => n + b.tris.length / 3, 0);
  // each into the light cut, in place of its crushed bell
  let removed = 0;
  for (const l of los) {
    const b = chosen.bells.find((h) => h.key === l.key);
    if (!b) throw new Error(`the full cut has no ${l.key}`);
    const [kept] = splitBell(l.pts, l.idx);
    // (a few of a thinned bell's triangles have their middles just outside BELL; on a second run they are kept,
    // and are the bell's own again: each kept triangle that is one of the bell's is left to the bell)
    const bellHas = new Set();
    for (let t = 0; t < b.tris.length; t += 3) bellHas.add(triKey(b.pts, b.tris, t));
    const keep = [];
    for (let t = 0; t < kept.length; t += 3) if (!bellHas.has(triKey(l.pts, kept, t))) keep.push(kept[t], kept[t + 1], kept[t + 2]);
    removed += (l.idx.length - keep.length) / 3;
    graft(l, keep, b);
  }
  const after = judge(
    parts(lo).map((l) => ({ ...l, tris: l.idx })),
    fullBells,
  );
  const file = join(HERO, 'xwing.lo.glb');
  const was = statSync(file).size;
  // (glTF-Transform drops a file's generator on reading it: the light cut keeps scripts/lighter-cuts.mjs's stamp,
  // which its list of light cuts is made from)
  lo.getRoot().getAsset().generator = GENERATOR;
  if (write) await nio.write(file, lo);
  return { error: chosen.error, removed, added: bellTris, before, after, bytes: write ? statSync(file).size - was : null };
}

// The light cut's primitive, kept triangles and the bell's, on its own grid,
// its vertices compacted to those still drawn (in their order).
function graft(l, keep, b) {
  const { prim, W } = l;
  const sem = prim.listSemantics();
  const used = new Map();
  const order = [];
  for (const i of keep) if (!used.has(i)) (used.set(i, order.length), order.push(i));
  const fromHi = new Map();
  const bOrder = [];
  for (const i of b.tris) if (!fromHi.has(i)) (fromHi.set(i, order.length + bOrder.length), bOrder.push(i));
  const n = order.length + bOrder.length;
  for (const s of sem) {
    const acc = prim.getAttribute(s);
    const theirs = b.prim.getAttribute(s);
    if (!theirs) throw new Error(`${l.key}: the full cut has no ${s}`);
    const size = acc.getElementSize();
    const arr = new (acc.getArray().constructor)(n * size);
    const src = acc.getArray();
    order.forEach((i, j) => arr.set(src.subarray(i * size, i * size + size), j * size));
    acc.setArray(arr);
    const v = new Array(size).fill(0);
    bOrder.forEach((i, j) => {
      theirs.getElement(i, v);
      let out = v;
      if (s === 'POSITION') {
        out = unapply(W, [b.pts[i * 3], b.pts[i * 3 + 1], b.pts[i * 3 + 2]]).map((c) => Math.max(-1, Math.min(1, c)));
      } else if (s === 'NORMAL') {
        // (scale and offset only: a normal turns with neither, and is renormalised on the grid)
        const len = Math.hypot(v[0], v[1], v[2]) || 1;
        out = v.map((c) => c / len);
      }
      acc.setElement(order.length + j, out);
    });
  }
  const idx = new Uint32Array(keep.length + b.tris.length);
  keep.forEach((i, k) => (idx[k] = used.get(i)));
  b.tris.forEach((i, k) => (idx[keep.length + k] = fromHi.get(i)));
  const I = prim.getIndices();
  I.setArray(n > 65535 || I.getArray() instanceof Uint32Array ? idx : new Uint16Array(idx));
}

if (process.argv[1] === import.meta.filename) {
  const r = await mend({ write: !process.argv.includes('--dry') });
  console.log(JSON.stringify(r, null, 1));
}
