import { describe, expect, it } from 'vitest';
import { MOST, buildRockGrid, gridHit, gridTried, keyOf } from './rockGrid';
import { fieldRocksAt, rayHit } from './rocks';

let seed = 17;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + (b - a) * rand();

// (a field's rocks as cargo/index.js lists them, its shards, lone rocks among them, and one huge lone rock)
function rocksRound() {
  const rows = [
    { id: 'E:0,0:w1', seed: 1234567n, size: 480, at: [0, 0, 0] },
    { id: 'E:0,0:w2', seed: 7654321n, size: 360, at: [700, 40, -200] },
  ];
  const rocks = [];
  for (const row of rows) for (const r of fieldRocksAt(row, 240)) rocks.push({ ...r, out: r.drawn * 1.37 });
  for (let i = 0; i < 40; i++) {
    const r = between(20, 60);
    rocks.push({ k: 0, at: [between(-500, 900), between(-150, 150), between(-500, 500)], r, out: r });
  }
  rocks.push({ k: 0, at: [300, 0, 100], r: 240, out: 240 });
  return rocks;
}
// (a stand-in narrow test: a ball a little inside the outer one, so it can miss where the broad pass met)
const narrow = (r, from, u, far) => {
  const R = (r.out ?? r.r) * 0.8;
  const m = [from[0] - r.at[0], from[1] - r.at[1], from[2] - r.at[2]];
  const b = m[0] * u[0] + m[1] * u[1] + m[2] * u[2];
  const c = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] - R * R;
  const disc = b * b - c;
  if ((c > 0 && b > 0) || disc < 0) return null;
  const t = Math.max(0, -b - Math.sqrt(disc));
  return t <= far ? { t, normal: [0, 1, 0] } : null;
};
const same = (a, b, what) => {
  if (!b) return expect(a, what).toBeNull();
  expect(a, what).not.toBeNull();
  expect(a.i, what).toBe(b.i);
  expect(a.t, what).toBeCloseTo(b.t, 9);
  a.normal.forEach((v, k) => expect(v, what).toBeCloseTo(b.normal[k], 9));
};

describe('the rocks round the ship, in a grid', () => {
  it('gives every shot the answer trying every rock gives: the same rock, where, and its normal', () => {
    const rocks = rocksRound();
    for (const n of [false, true]) {
      const grid = buildRockGrid(rocks, { narrow: n });
      // (the huge one kept apart, tried on every bolt; the rest filed)
      expect(grid.always.length, String(n)).toBeGreaterThan(0);
      let hits = 0;
      for (let k = 0; k < 10000; k++) {
        const from = [between(-700, 1100), between(-250, 250), between(-700, 700)];
        const way = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
        const len = k % 10 === 0 ? between(500, 3000) : between(1, 60);
        const l = Math.hypot(...way);
        const to = from.map((v, a) => v + (way[a] / l) * len);
        const want = rayHit(rocks, from, to, n ? narrow : null);
        same(gridHit(grid, from, to, n ? narrow : null), want, `${n} ${k}`);
        if (want) hits++;
      }
      expect(hits, String(n)).toBeGreaterThan(400);
    }
  });

  it('agrees on the awkward shots: none long, along a cell’s edge, longer than the grid, from inside a rock', () => {
    const rocks = rocksRound();
    const grid = buildRockGrid(rocks);
    const s = grid.size;
    const shots = [
      [[10, 0, 10], [10, 0, 10]],
      [[s * 3, s * 2, -900], [s * 3, s * 2, 900]],
      [[-900, s * 4, s * 5], [900, s * 4, s * 5]],
      [[-5000, 0, 0], [5000, 0, 0]],
      [[rocks[0].at[0], rocks[0].at[1], rocks[0].at[2]], [rocks[0].at[0] + 50, rocks[0].at[1], rocks[0].at[2]]],
      [[300, 0, 100], [300, 0, 900]],
    ];
    for (const [from, to] of shots) same(gridHit(grid, from, to), rayHit(rocks, from, to), `${from} ${to}`);
  });

  it('meets the nearer of two rocks met a hair apart in cells side by side, and on a tie the first listed', () => {
    // (two balls the shot meets 1e-7 apart, both past the cell wall at x = 30: the farther one's ball reaches back
    // into the cell before the wall, so the walk meets it first; the nearer lies wholly past the wall, and the walk
    // must not stop till it has tried that cell too)
    const wall = 30;
    const apart = [
      { k: 0, at: [37 + 1e-7, 8.5, 0.5], r: 10 },
      { k: 1, at: [36, 0.5, 0.5], r: 5 },
    ];
    for (const order of [apart, [apart[1], apart[0]]]) {
      // (cells the width of the narrowest rock's ball, 10: the wall at 30 a cell's wall)
      const grid = buildRockGrid(order, { at: 0 });
      expect(grid.size).toBe(10);
      expect(grid.cells.get(keyOf(2, 0, 0)), 'the farther reaches back').toContain(order.indexOf(apart[0]));
      expect(grid.cells.get(keyOf(2, 0, 0)) ?? [], 'the nearer does not').not.toContain(order.indexOf(apart[1]));
      const from = [wall - 20, 0.5, 0.5];
      const to = [wall + 40, 0.5, 0.5];
      const h = gridHit(grid, from, to);
      expect(h.k, order.map((r) => r.k).join()).toBe(1);
      same(h, rayHit(order, from, to), order.map((r) => r.k).join());
    }
    const tie = [
      { k: 0, at: [45, 0.5, 0.5], r: 5 },
      { k: 1, at: [45, 0.5, 0.5], r: 5 },
      { k: 2, at: [5, 5, 5], r: 5 },
    ];
    const grid = buildRockGrid(tie, { at: 0 });
    const h = gridHit(grid, [0, 0.5, 0.5], [80, 0.5, 0.5]);
    expect(h.i).toBe(0);
    same(h, rayHit(tie, [0, 0.5, 0.5], [80, 0.5, 0.5]), 'tie');
  });

  it('keeps a rock apart that would fill more than MOST cells, and tries few rocks a shot', () => {
    const rocks = rocksRound();
    const grid = buildRockGrid(rocks, { narrow: true });
    const huge = rocks.findIndex((r) => r.r === 240);
    expect(grid.always).toContain(huge);
    for (const [k, list] of grid.cells) expect(list.includes(huge), String(k)).toBe(false);
    expect(MOST).toBe(27);
    // (a short shot through the field tries a handful, not all the rocks)
    let most = 0;
    for (let k = 0; k < 500; k++) {
      const from = [between(-400, 400), between(-100, 100), between(-400, 400)];
      const to = from.map((v) => v + between(-8, 8));
      gridHit(grid, from, to);
      most += gridTried();
    }
    expect(most / 500).toBeLessThan(rocks.length / 20);
  });
});
