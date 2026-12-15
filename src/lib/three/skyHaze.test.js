import { describe, expect, it } from 'vitest';
import { AIR_K, airShare, hazeMaterial } from './skyHaze';

describe('the air between you and a far hull (skyHaze.js)', () => {
  it('softens a 1.6 km hull from bow to stern: some haze on the near end, more on the far', () => {
    const near = airShare(1200);
    const far = airShare(1200 + 1600);
    expect(near).toBeGreaterThan(0.1);
    expect(far).toBeGreaterThan(near * 1.8);
    expect(far).toBeLessThan(0.5); // (still a ship, never a silhouette lost in the air)
    expect(airShare(25000)).toBeCloseTo(1 - Math.exp(-3), 9); // (the visual range: 95 %)
    for (const junk of [0, -5, NaN, Infinity * -1]) expect(airShare(junk)).toBe(0);
    expect(AIR_K).toBeGreaterThan(0);
  });

  it('marks a material to be drawn through the air, its fog on for the hook', () => {
    const m = { fog: false, userData: {} };
    expect(hazeMaterial(m, { k: 0.001 })).toBe(m);
    expect(m.fog).toBe(true);
    expect(m.userData.air).toEqual({ k: 0.001 });
    expect(hazeMaterial({ fog: true, userData: {} }).userData.air.k).toBe(AIR_K);
    expect(hazeMaterial(null)).toBeNull();
  });
});
