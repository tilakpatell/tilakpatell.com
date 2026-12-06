import { describe, expect, it } from 'vitest';
import { fieldRocks } from '../things/layout';
import { ROCKS, faceOf, fieldRocksAt, nearestRock, rayHit } from './rocks';

const row = { id: 'E:0,0:w1', seed: 1234567n, size: 480, at: [1000, 0, 0] };

describe('the rocks ore breaks off', () => {
  it('places a field’s rocks where drawers.js draws them, the first n the same on every tier', () => {
    const rocks = fieldRocksAt(row, 8);
    const raw = fieldRocks(row, 96).slice(0, 8);
    rocks.forEach((r, i) => {
      expect(r.at).toEqual([1000 + raw[i].x, raw[i].y, raw[i].z]);
      expect(r.r).toBeCloseTo(raw[i].r * (row.size / 60) * 0.9);
    });
  });

  it('finds the rock whose skin is nearest', () => {
    const rocks = [{ k: 0, at: [0, 0, 0], r: 10 }, { k: 1, at: [30, 0, 0], r: 2 }];
    expect(nearestRock(rocks, [14, 0, 0])).toMatchObject({ k: 0, gap: 4 });
    expect(nearestRock(rocks, [26, 0, 0])).toMatchObject({ k: 1, gap: 2 });
  });

  it('meets the first rock along a shot’s way, with its skin’s point and normal', () => {
    const rocks = [{ k: 0, at: [50, 0, 0], r: 5 }, { k: 1, at: [20, 0, 0], r: 2 }];
    const h = rayHit(rocks, [0, 0, 0], [100, 0, 0]);
    expect(h.k).toBe(1);
    expect(h.point[0]).toBeCloseTo(18);
    expect(h.normal).toEqual([-1, 0, 0]);
    expect(rayHit(rocks, [0, 10, 0], [100, 10, 0])).toBeNull();
    expect(rayHit(rocks, [0, 0, 0], [10, 0, 0])).toBeNull(); // (short of it)
  });

  it('faces a rock toward the ship', () => {
    const f = faceOf({ at: [0, 0, 0], r: 4 }, [0, 10, 0]);
    expect(f.at).toEqual([0, 4, 0]);
    expect(f.out).toEqual([0, 1, 0]);
  });

  it('mines at a rock, not across a field', () => {
    expect(ROCKS.reach).toBeLessThan(row.size / 4);
  });
});

describe('a field’s rocks for the tier', () => {
  it('takes as many as the tier draws, the low tier’s first among them', () => {
    const r96 = fieldRocksAt(row, 96);
    expect(r96).toHaveLength(96);
    expect(r96.slice(0, 48)).toEqual(fieldRocksAt(row, 48));
    expect(fieldRocksAt(row, 240)).toHaveLength(240);
  });
  it('falls back to the low tier’s count for no count, or junk', () => {
    for (const n of [undefined, null, 0, -3, NaN]) expect(fieldRocksAt(row, n)).toHaveLength(ROCKS.shown);
  });
});
