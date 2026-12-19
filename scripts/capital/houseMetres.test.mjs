import { describe, expect, it } from 'vitest';
import { groups1d, muzzlesOf } from './houseMetres.mjs';

describe('groups1d', () => {
  it('finds the middles of k groups of values along a line, lowest first', () => {
    expect(groups1d([-3.1, -2.9, -1.05, -0.95, 1, 1.1, 0.9, 3, 3.2], 4).map((v) => Math.round(v * 100) / 100)).toEqual([-3, -1, 1, 3.1]);
  });
  it('gives fewer middles than asked for when there are fewer values', () => {
    expect(groups1d([2, 2], 4)).toEqual([2]);
  });
});

describe('muzzlesOf', () => {
  // eight barrels, four across and two high, each a ring of points around its axis, their mouths at z = −10
  const barrels = [];
  for (const x of [-3, -1, 1, 3]) for (const y of [2, 4]) for (let a = 0; a < 8; a++) {
    const r = 0.3;
    barrels.push([x + r * Math.cos((a * Math.PI) / 4), y + r * Math.sin((a * Math.PI) / 4), -10]);
    barrels.push([x + r * Math.cos((a * Math.PI) / 4), y + r * Math.sin((a * Math.PI) / 4), -2]);
  }

  it('places a muzzle at the mouth of each barrel, upper row first, port to starboard', () => {
    const m = muzzlesOf(barrels, { cols: 4, rows: 2, depth: 0.5 }).map((p) => p.map((v) => Math.round(v * 100) / 100));
    expect(m).toEqual([[-3, 4, -10], [-1, 4, -10], [1, 4, -10], [3, 4, -10], [-3, 2, -10], [-1, 2, -10], [1, 2, -10], [3, 2, -10]]);
  });

  it('reads only the points at the front, so the breech does not pull a muzzle back', () => {
    const m = muzzlesOf([...barrels, [0, 3, -2.5]], { cols: 4, rows: 2, depth: 0.5 });
    expect(m.every((p) => p[2] === -10)).toBe(true);
  });

  it('refuses a front that does not divide into the grid asked for', () => {
    expect(() => muzzlesOf([[0, 0, -1]], { cols: 4, rows: 2, depth: 0.5 })).toThrow(/4 × 2/);
  });
});
