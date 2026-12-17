import { describe, expect, it } from 'vitest';
import { cutsOf, placement, towardTint } from './pack.mjs';

describe('packing one of Tatooine’s models', () => {
  it('cuts it four ways, Ultra first, each lighter', () => {
    const cuts = cutsOf();
    expect(cuts.map((c) => c.tier)).toEqual(['ultra', 'hq', 'mid', 'lo']);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i].faces).toBeLessThan(cuts[i - 1].faces);
  });
  it('stands it on the ground in metres, its footprint centred, sunk as asked', () => {
    const p = placement({ min: [2, 1, -1], max: [6, 3, 1] }, { metres: 8, along: 'w', sink: 0.5 });
    expect(p.scale).toBe(2);
    [-8, -2.5, 0].forEach((v, i) => expect(p.offset[i]).toBeCloseTo(v));
    expect(p.size).toEqual([8, 4, 4]);
  });
  it('brings a map’s mean to the scene’s rock colour', () => {
    expect(towardTint([100, 90, 80], [200, 180, 160])).toEqual([2, 2, 2]);
    expect(towardTint([0, 90, 80], [200, 180, 160])[0]).toBe(1);
  });
});
