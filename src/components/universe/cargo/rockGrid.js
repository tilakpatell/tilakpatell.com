// The rocks round the ship filed in a grid, so a bolt is tried against the rocks along its way, not every rock. Made
// when cargo/index.js looks again at the rocks round the ship (every half second while the guns fire); each rock
// filed under every cell its ball touches (its outer ball, given a narrow test), and a rock so big it would touch
// more than MOST cells kept apart and tried on every bolt, so one huge lone rock can't fill the grid. A bolt walks
// the cells its way crosses, nearest first (Amanatides and Woo's walk), trying each rock once, and stops once the
// nearest it has met lies inside a cell it has walked: a rock met before that cell's end has the point it's met at
// in a cell walked already, its ball touching it, so it was tried. The same answer as rocks.js's rayHit, every rock
// tried (rockGrid.test.js), through the same meeting of one rock (rocks.js's meetRock) and the same tie (nearer).
// Pure (no three.js).
//
// MOST: the most cells a rock is filed under (3 × 3 × 3) before it's kept apart
// CELL_AT: how far up the rocks by width the one the cells are as wide as (0.95: nineteen in twenty rocks no wider than a cell)
// buildRockGrid(rocks, { narrow, at }) → { size, cells: Map, always: [i], count, filed } (`narrow`: filed by outer balls)
// gridHit(grid, from, to, narrow?) → rayHit's answer: { …rock, point, normal, t, i } | null
// gridTried() → how many rocks the last gridHit tried, for the checks; keyOf(x, y, z) → a cell's key in `cells`

import { asHit, meetRock, nearer } from './rocks';

export const MOST = 27;
const SPAN = 1 << 17; // (cells each way a key holds: ±65,536 cells, past any field and the range round the ship)
export const keyOf = (x, y, z) => ((x + SPAN) * 2 * SPAN + (y + SPAN)) * 2 * SPAN + (z + SPAN);

export const CELL_AT = 0.95;
export function buildRockGrid(rocks, { narrow = false, at = CELL_AT } = {}) {
  const radius = (r) => (narrow ? (r.out ?? r.r) : r.r);
  // (a cell as wide as the ball of the rock `at` of the way up them by width: past it a rock touches more cells)
  const widths = rocks.map((r) => 2 * radius(r)).sort((a, b) => a - b);
  const size = Math.max(1, widths.length ? widths[Math.min(widths.length - 1, Math.floor(widths.length * at))] : 1);
  const cells = new Map();
  const always = [];
  let filed = 0;
  for (let i = 0; i < rocks.length; i++) {
    const r = rocks[i];
    const R = radius(r);
    const lo = [0, 1, 2].map((a) => Math.floor((r.at[a] - R) / size));
    const hi = [0, 1, 2].map((a) => Math.floor((r.at[a] + R) / size));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > MOST) {
      always.push(i);
      continue;
    }
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          // (only the cells the ball touches, not every cell of the box round it)
          const dx = Math.max(x * size - r.at[0], 0, r.at[0] - (x + 1) * size);
          const dy = Math.max(y * size - r.at[1], 0, r.at[1] - (y + 1) * size);
          const dz = Math.max(z * size - r.at[2], 0, r.at[2] - (z + 1) * size);
          if (dx * dx + dy * dy + dz * dz > R * R) continue;
          const k = keyOf(x, y, z);
          let list = cells.get(k);
          if (!list) cells.set(k, (list = []));
          list.push(i);
          filed++;
        }
  }
  return { size, cells, always, rocks, narrow, count: rocks.length, filed, stamp: new Int32Array(rocks.length), shot: 0 };
}

let tried = 0;
export const gridTried = () => tried;

export function gridHit(grid, from, to, narrow = null) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  if (!(L > 0)) return null;
  const u = [d[0] / L, d[1] / L, d[2] / L];
  const { size, cells, rocks, stamp } = grid;
  // (each rock tried once a shot: its stamp)
  grid.shot = (grid.shot + 1) | 0 || 1;
  const shot = grid.shot;
  tried = 0;
  let best = null;
  const tryRock = (i) => {
    if (stamp[i] === shot) return;
    stamp[i] = shot;
    tried++;
    const h = meetRock(rocks[i], from, u, L, best ? best.t : L, narrow);
    if (h && nearer(h.t, i, best)) best = asHit(rocks[i], i, h, from, u);
  };
  for (const i of grid.always) tryRock(i);
  // (the walk: the cell the shot starts in, then each it crosses into, nearest first, to the shot's end)
  const cell = [0, 1, 2].map((a) => Math.floor(from[a] / size));
  const step = [0, 1, 2].map((a) => (u[a] > 0 ? 1 : u[a] < 0 ? -1 : 0));
  const next = [0, 1, 2].map((a) => (step[a] ? ((cell[a] + (step[a] > 0 ? 1 : 0)) * size - from[a]) / u[a] : Infinity));
  const delta = [0, 1, 2].map((a) => (step[a] ? size / Math.abs(u[a]) : Infinity));
  for (;;) {
    const list = cells.get(keyOf(cell[0], cell[1], cell[2]));
    if (list) for (const i of list) tryRock(i);
    // (where the shot leaves this cell: a meeting before it is final, every rock it could be tried already)
    const out = Math.min(next[0], next[1], next[2]);
    if ((best && best.t <= out) || out > L) break;
    const a = next[0] === out ? 0 : next[1] === out ? 1 : 2;
    cell[a] += step[a];
    next[a] += delta[a];
  }
  return best;
}
