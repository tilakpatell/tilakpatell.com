import { describe, expect, it } from 'vitest';
import { SYSTEMS } from './profiles';
import { WEAR, regenOf, repairCost, wearAfter } from './repairs';

const all = (n) => Object.fromEntries(SYSTEMS.map((s) => [s, n]));

describe('a worn hull', () => {
  it('wears a little with each hit and a lot when shot down, never past whole', () => {
    expect(wearAfter(0, { damage: 100 })).toBeCloseTo(0.2, 6);
    expect(wearAfter(0.2, { down: true })).toBeCloseTo(0.2 + WEAR.perDown, 6);
    expect(wearAfter(0.9, { damage: 400, down: true })).toBe(1);
    expect(wearAfter(NaN, { damage: -5 })).toBe(0);
  });

  it('brings the shields back slower the more it’s worn', () => {
    expect(regenOf(0)).toBe(1);
    expect(regenOf(1)).toBeCloseTo(1 - WEAR.slows, 6);
    expect(regenOf(0.5)).toBeGreaterThan(regenOf(0.8));
  });

  it('costs more to repair on a better ship, and nothing when sound', () => {
    expect(repairCost(0, all(5))).toBe(0);
    expect(repairCost(1, all(1))).toBe(WEAR.price[1]);
    expect(repairCost(1, all(5))).toBe(WEAR.price[5]);
    expect(repairCost(0.5, all(3))).toBe(Math.round(WEAR.price[3] / 2));
    expect(repairCost(0.001, all(1))).toBe(1);
    expect(repairCost(1, { engines: 5 })).toBeGreaterThan(repairCost(1, {}));
  });
});
