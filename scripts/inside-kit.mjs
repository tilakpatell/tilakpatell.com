// The holes in a station inside's doorways and windows (docks lane 3d), read
// off its kit's models: each model's triangles seen from the front, drawn
// into a grid, and the empty middle measured along its middle row and its
// middle column. A doorway is drawn that much bigger than its door, so its
// hole is the door's (universe/places/insideKit.js's OPENING, by family, the
// numbers this prints): the doorway and the window are the MegaKit's, a node
// in each family's kit file (scripts/inside-megakit.mjs). And the pad's
// deck, a family's Meshy model (scripts/meshy-interiors.mjs): the height, as
// a share of the model's, of the most upward-facing surface (its triangles'
// area by height), so the deck can be stood level with the bay's floor
// (insideKit.js's DECK).
//
//   node scripts/inside-kit.mjs     prints OPENING and DECK, and each piece's size in metres

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INSIDE_PIECES } from './meshy-interiors.mjs';
import { FAMILIES } from './inside-megakit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const N = 200; // the grid's cells a side

// a model's triangles in its scene's frame, as [x, y, z] triples (only a node's of that name, if one is given)
async function trianglesOf(file, node = null) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(file);
  const out = [];
  const walk = (node, parent) => {
    const m = multiply(parent, node.getMatrix());
    const mesh = node.getMesh();
    if (mesh)
      for (const p of mesh.listPrimitives()) {
        const pos = p.getAttribute('POSITION');
        const idx = p.getIndices();
        const count = idx ? idx.getCount() : pos.getCount();
        const at = (i) => apply(m, pos.getElement(idx ? idx.getScalar(i) : i, []));
        for (let i = 0; i + 2 < count; i += 3) out.push([at(i), at(i + 1), at(i + 2)]);
      }
    for (const child of node.listChildren()) walk(child, m);
  };
  for (const n of doc.getRoot().getDefaultScene().listChildren()) if (!node || n.getName() === node) walk(n, IDENTITY);
  return out;
}
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiply(a, b) {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k];
  return r;
}
const apply = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

// the front's coverage: a cell is solid if a triangle seen from the front (x, y) covers its middle
function coverage(tris) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of tris) for (const [x, y, z] of t) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  const grid = new Uint8Array(N * N);
  const gx = (x) => ((x - x0) / (x1 - x0)) * N;
  const gy = (y) => ((y - y0) / (y1 - y0)) * N;
  for (const [a, b, c] of tris) {
    const ax = gx(a[0]), ay = gy(a[1]), bx = gx(b[0]), by = gy(b[1]), cx = gx(c[0]), cy = gy(c[1]);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    for (let j = Math.max(0, Math.floor(Math.min(ay, by, cy))); j <= Math.min(N - 1, Math.ceil(Math.max(ay, by, cy))); j++)
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx, cx))); i <= Math.min(N - 1, Math.ceil(Math.max(ax, bx, cx))); i++) {
        const px = i + 0.5, py = j + 0.5;
        const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
        const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
        if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) grid[j * N + i] = 1;
      }
  }
  return { grid, size: [x1 - x0, y1 - y0, z1 - z0] };
}

// the empty run through the middle: along the middle row (its width) and up the middle column (its height, from the foot)
function hole({ grid }) {
  const mid = N / 2;
  const row = Math.floor(N * 0.45);
  let l = mid, r = mid;
  while (l > 0 && !grid[row * N + l - 1]) l--;
  while (r < N - 1 && !grid[row * N + r + 1]) r++;
  let b = row, t = row;
  while (b > 0 && !grid[(b - 1) * N + mid]) b--;
  while (t < N - 1 && !grid[(t + 1) * N + mid]) t++;
  return grid[row * N + mid] ? [0, 0] : [(r - l + 1) / N, (t + 1) / N];
}

// the height (a share of the model's) with the most upward-facing area: a pad's deck
function deckOf(tris) {
  let y0 = Infinity, y1 = -Infinity;
  for (const t of tris) for (const [, y] of t) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  const bins = new Float64Array(100);
  for (const [a, b, c] of tris) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area = Math.hypot(...n) / 2;
    if (!area || n[1] / (2 * area) < 0.9) continue;
    const y = (a[1] + b[1] + c[1]) / 3;
    bins[Math.min(99, Math.floor(((y - y0) / (y1 - y0)) * 100))] += area;
  }
  let best = 0;
  for (let i = 1; i < 100; i++) if (bins[i] > bins[best]) best = i;
  return (best + 0.5) / 100;
}

const opening = {};
const deck = {};
for (const family of Object.keys(FAMILIES))
  for (const piece of ['doorway', 'window']) {
    const cov = coverage(await trianglesOf(join(ROOT, 'public', 'models', 'universe', 'inside', `kit-${family}.glb`), piece));
    const [w, h] = hole(cov);
    (opening[family] ??= {})[piece] = [Number(w.toFixed(2)), Number(h.toFixed(2))];
    console.log(`${`kit-${family} ${piece}`.padEnd(16)} ${cov.size.map((v) => v.toFixed(2)).join(' × ')} m, its hole ${Math.round(w * 100)} % wide, ${Math.round(h * 100)} % high from its foot`);
  }
for (const [name, { family, piece }] of Object.entries(INSIDE_PIECES)) {
  const cov = coverage(await trianglesOf(join(ROOT, 'public', 'models', 'universe', 'inside', `${family}-${piece}.glb`)));
  const size = cov.size.map((v) => v.toFixed(2)).join(' × ');
  if (piece === 'pad') {
    deck[family] = Number(deckOf(await trianglesOf(join(ROOT, 'public', 'models', 'universe', 'inside', `${family}-${piece}.glb`))).toFixed(2));
    console.log(`${name.padEnd(16)} ${size} m, its deck ${Math.round(deck[family] * 100)} % up`);
  } else console.log(`${name.padEnd(16)} ${size} m`);
}
console.log('\nOPENING:', JSON.stringify(opening));
console.log('DECK:', JSON.stringify(deck));
