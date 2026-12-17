import { describe, expect, it } from 'vitest';
import { trueBox, against, shipsMd } from './ships.mjs';

describe('trueBox', () => {
  it('scales a model’s bounds so its length is its row of HULLS, nose along z', () => {
    const b = trueBox([10.98, 2.13, 12.26], 13.4);
    expect(b.length).toBeCloseTo(13.4);
    expect(b.width).toBeCloseTo(12.0, 1);
    expect(b.height).toBeCloseTo(2.33, 2);
  });
  it('takes the longer side across the ground as the length, for a saucer wider than long', () => {
    const b = trueBox([8.53, 4.09, 6.92], 6);
    expect(b.length).toBeCloseTo(6);
    expect(b.width).toBeCloseTo(6 * (6.92 / 8.53), 2);
  });
});

describe('against', () => {
  const ships = [
    { id: 'xwing', box: { length: 13.4, width: 12, height: 2.3 } },
    { id: 'falcon', box: { length: 34.75, width: 24.8, height: 6.7 } },
  ];
  const openings = [
    { station: 'A', what: 'mouth', width: 20, height: 8 },
    { station: 'A', what: 'pad', diameter: 30 },
  ];
  it('gives every ship at every opening: metres to spare and whether it goes', () => {
    const rows = against(ships, openings);
    expect(rows).toHaveLength(4);
    const fm = rows.find((r) => r.ship === 'falcon' && r.what === 'mouth');
    expect(fm.goes).toBe(false);
    expect(fm.side).toBeCloseTo(-2.4);
    const xp = rows.find((r) => r.ship === 'xwing' && r.what === 'pad');
    expect(xp.goes).toBe(true);
  });
  it('writes a table, refused first, then the tight, and counts the rest', () => {
    const md = shipsMd(against(ships, openings));
    const lines = md.split('\n');
    expect(lines[2]).toMatch(/falcon/);
    expect(lines[2]).toMatch(/does not go/);
    expect(md).toMatch(/goes, tight/);
    expect(md).toMatch(/1 other pairs go/);
  });
});
