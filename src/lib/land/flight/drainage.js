// Catchments on Astra's spherical shelf survey. A priority flood from
// every sea sample routes inland basins through their lowest spill point.
// The same index is used in orbit and on the ground. No chart seam.
import { FIB_512 } from './characters.js';

const N = FIB_512.length;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
let neighbours;
function adjacent() {
  if (neighbours) return neighbours;
  const sets = FIB_512.map(() => new Set());
  FIB_512.forEach((v, i) => {
    const near = FIB_512.map((p, j) => ({ j, dot: dot(p, v) })).sort((a, b) => b.dot - a.dot);
    for (const { j } of near.slice(1, 7)) {
      sets[i].add(j);
      sets[j].add(i);
    }
  });
  neighbours = sets.map(s => Array.from(s));
  return neighbours;
}

export function watersheds(levels, climateAt) {
  const links = adjacent();
  const parent = new Int16Array(N).fill(-1);
  const spill = Float64Array.from(levels);
  const queue = [], order = [];
  const runoff = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    if (spill[i] <= 0) {
      parent[i] = i;
      order.push(i);
    } else {
      const [warm, moist] = climateAt ? climateAt(FIB_512[i]) : [1, .5];
      const rain = (.3 + 1.4 * moist) * (.58 + .42 * warm);
      runoff[i] = rain * (1 - .55 * Math.abs(FIB_512[i][1]));
    }
  }
  // All outlets have the same free surface, so enqueue the coast once.
  function visit(i) {
    for (const j of links[i]) if (parent[j] < 0) {
      parent[j] = i;
      spill[j] = Math.max(spill[i], spill[j]);
      let k = queue.length;
      while (k && spill[queue[k - 1]] < spill[j]) k--;
      queue.splice(k, 0, j);
    }
  }
  for (const i of order) visit(i);
  while (queue.length) {
    const i = queue.pop();
    order.push(i);
    visit(i);
  }
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k];
    if (parent[i] !== i) runoff[parent[i]] += runoff[i];
  }
  return { parent, spill, runoff };
}

// Only test reaches that overlap this cell. Cells are in body coordinates,
// including at the poles. The bend vanishes at both ends of every reach.
const grid = x => Math.floor(x * 16) + 24;
const key = (x, y, z) => x * 4096 + y * 64 + z;
export function drainageOf(levels, radius, seed, climateAt) {
  const { parent, spill, runoff } = watersheds(levels, climateAt);
  const cells = new Map();
  for (let i = 0; i < N; i++) {
    const j = parent[i];
    if (j < 0 || i === j || runoff[i] < 1.1) continue;
    const a = FIB_512[i], b = FIB_512[j];
    const side = [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
    const rate = Math.min(1, Math.sqrt(runoff[i] / 12));
    const width = (18 + 91 * rate) / radius;
    const phase = seed * .73 + i * 12.1;
    const start = Math.max(0, spill[i]);
    const end = Math.max(0, spill[j]);
    let p = a;
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const bend = .056 * Math.sin(t * Math.PI) * Math.sin(t * 11 + phase);
      const q = a.map((x, d) => x + (b[d] - x) * t + bend * side[d]);
      const len = Math.sqrt(dot(q, q));
      for (let d = 0; d < 3; d++) q[d] /= len;
      const delta = q.map((x, d) => x - p[d]);
      const seg = { p, delta, inv: 1 / dot(delta, delta), k, width, rate, start, end };
      const lo = q.map((x, d) => grid(Math.min(x, p[d]) - 4 * width));
      const hi = q.map((x, d) => grid(Math.max(x, p[d]) + 4 * width));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const id = key(x, y, z);
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(seg);
      }
      p = q;
    }
  }
  return (dir, height, marks) => {
    const spans = cells.get(key(grid(dir[0]), grid(dir[1]), grid(dir[2])));
    if (!spans) return height;
    let h = height, silt = 0;
    for (const { p, delta, inv, k, width, rate, start, end } of spans) {
      const x = dir[0] - p[0], y = dir[1] - p[1], z = dir[2] - p[2];
      const u = clamp((x * delta[0] + y * delta[1] + z * delta[2]) * inv);
      const dist2 = (x - delta[0]*u)**2 + (y - delta[1]*u)**2 + (z - delta[2]*u)**2;
      if (dist2 > 16 * width * width) continue;
      const t = (k - 1 + u) / 8;
      const grade = start + (end - start) * t;
      // Tributaries taper into the hills. Floodplains widen downstream.
      // Incise the tidal reach below the ocean datum. The upper catchment
      // is an exposed bed above the water sheet.
      const mouth = 1 - smooth(grade * 4);
      const d = Math.sqrt(dist2) / (width * (.72 + .28 * mouth));
      const bank = 1 - smooth((d - .16) / 2.96);
      const bed = 1 - smooth((d - .12) / .96);
      const floor = Math.max(0, grade - .105) * 158 - (6 + 26 * rate) * mouth;
      const floodplain = Math.min(height, floor + 17 + 8 * rate);
      const cut = height + bank * (floodplain - height);
      h = Math.min(h, cut + bed * (floor - cut));
      silt = Math.max(silt, bank);
    }
    if (marks) {
      marks.rock *= 1 - silt;
      marks.sed = Math.max(marks.sed, silt);
    }
    return h;
  };
}
