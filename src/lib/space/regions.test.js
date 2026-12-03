import { describe, expect, it } from 'vitest';
import { REGION_KINDS, REGION_SIZE, generatedRegion, regionBlock } from './regions';

describe('the Expanse’s regions', () => {
  it('groups sectors 3 × 3 on the level, every height alike', () => {
    expect(REGION_SIZE).toBe(3);
    expect(regionBlock([0, 0, 0])).toEqual([0, 0]);
    expect(regionBlock([2, 5, 2])).toEqual([0, 0]);
    expect(regionBlock([3, 0, -1])).toEqual([1, -1]);
    expect(generatedRegion([4, 0, 4])).toEqual(generatedRegion([5, -7, 3]));
  });

  it('is the same region every time, and different regions differ', () => {
    expect(generatedRegion([30, 0, -12])).toEqual(generatedRegion([30, 0, -12]));
    const ids = new Set();
    const feels = new Set();
    for (let x = -20; x <= 20; x++)
      for (let z = -20; z <= 20; z++) {
        const r = generatedRegion([x * 3, 0, z * 3]);
        ids.add(r.id);
        feels.add(`${r.kind} ${r.danger} ${r.richness}`);
      }
    expect(ids.size).toBe(41 * 41);
    expect(feels.size).toBeGreaterThan(800);
  });

  it('has every kind, the Quiet most and the forges fewest, and gives none a name: the Expanse goes on without titles', () => {
    const count = Object.fromEntries(REGION_KINDS.map((k) => [k.id, 0]));
    for (let x = -40; x <= 40; x++) for (let z = -40; z <= 40; z++) count[generatedRegion([x * 3, 0, z * 3]).kind]++;
    for (const k of REGION_KINDS) expect(count[k.id], k.id).toBeGreaterThan(0);
    expect(count.deep).toBeGreaterThan(count.forge * 3);
    const r = generatedRegion([9, 0, 9]);
    expect(r.id).toBe('R:3,3');
    expect(Object.keys(r).sort()).toEqual(['danger', 'id', 'kind', 'richness']);
    for (const k of REGION_KINDS) expect(Object.keys(k).sort(), k.id).toEqual(['danger', 'id', 'richness', 'weight']);
  });

  it('holds danger and richness to 0 … 1, more of both further out', () => {
    const mean = (ring, key) => {
      let s = 0;
      let n = 0;
      for (let i = -ring; i <= ring; i++) for (const [x, z] of [[i, ring], [i, -ring], [ring, i], [-ring, i]]) (s += generatedRegion([x * 3, 0, z * 3])[key]), n++;
      return s / n;
    };
    for (let x = -30; x <= 30; x += 3)
      for (let z = -30; z <= 30; z += 3) {
        const r = generatedRegion([x * 3, 0, z * 3]);
        for (const v of [r.danger, r.richness]) expect(v >= 0 && v <= 1).toBe(true);
      }
    expect(mean(20, 'danger')).toBeGreaterThan(mean(2, 'danger'));
    expect(mean(20, 'richness')).toBeGreaterThan(mean(2, 'richness'));
  });
});
