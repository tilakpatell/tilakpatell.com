import { describe, expect, it } from 'vitest';
import { BOLT, FLASH, HIT_COST, flashAt, flashLight, hitCostOf, sparkHeat } from './hitLook';

describe('a hit’s flash', () => {
  it('is out before it starts and after its life, at its peak at once', () => {
    expect(flashAt(-0.01)).toBe(0);
    expect(flashAt(0)).toBe(0);
    expect(flashAt(FLASH.rise)).toBeCloseTo(1);
    expect(flashAt(FLASH.life)).toBe(0);
    expect(flashAt(Number.NaN)).toBe(0);
  });
  it('only fades past its peak, and stays a share', () => {
    let last = 1;
    for (let a = FLASH.rise; a < FLASH.life; a += 0.005) {
      const k = flashAt(a);
      expect(k).toBeLessThanOrEqual(last + 1e-12);
      expect(k).toBeGreaterThanOrEqual(0);
      last = k;
    }
    // mostly gone by the middle of its life
    expect(flashAt(FLASH.life / 2)).toBeLessThan(0.3);
  });
  it('lights more of a bigger ship, and a shield’s flare wider and softer than a hull’s', () => {
    const small = flashLight(0.3, FLASH.rise);
    const big = flashLight(1.2, FLASH.rise);
    expect(big.strength).toBeGreaterThan(small.strength);
    expect(big.reach).toBeGreaterThan(small.reach);
    const shield = flashLight(0.3, FLASH.rise, true);
    expect(shield.reach).toBeGreaterThan(small.reach);
    expect(shield.strength).toBeLessThan(small.strength);
    expect(flashLight(0.3, 1)).toBeNull();
    expect(flashLight(0, 0.05)).toBeNull();
  });
  it('lights the plating round a fighter brighter than the key, for a moment', () => {
    // a fighter 0.3 across, its plating `lift` off the light
    const { strength } = flashLight(0.3, FLASH.rise);
    const d = FLASH.lift * 0.3;
    expect(strength / (d * d)).toBeGreaterThan(2.35);
  });
});

describe('a bolt’s light', () => {
  it('lights a hull it passes close by, and not one far off', () => {
    expect(BOLT.strength / 0.15 ** 2).toBeGreaterThan(0.5); // (a sixth of a fighter's length off: seen)
    expect(BOLT.strength / 1 ** 2).toBeLessThan(0.1); // (a unit off: next to nothing)
  });
});

describe('a spark’s heat', () => {
  it('is white-hot, over the bloom, as it flies out, and only cools to nothing', () => {
    expect(Math.min(...sparkHeat(0))).toBeGreaterThan(1.4);
    expect(sparkHeat(1)).toEqual([0, 0, 0]);
    let last = sparkHeat(0).slice();
    for (let t = 0.02; t <= 1.0001; t += 0.02) {
      const now = sparkHeat(t).slice();
      for (let c = 0; c < 3; c++) expect(now[c]).toBeLessThanOrEqual(last[c] + 1e-9);
      expect(now[0]).toBeGreaterThanOrEqual(now[1]);
      expect(now[1]).toBeGreaterThanOrEqual(now[2]);
      last = now;
    }
  });
});

describe('what each level spends', () => {
  it('has every part on every level, Low the fewest', () => {
    const levels = ['low', 'mid', 'high', 'ultra'];
    for (const l of levels) for (const k of ['sparks', 'most', 'bolts']) expect(HIT_COST[l][k]).toBeGreaterThan(0);
    for (let i = 1; i < levels.length; i++) for (const k of ['sparks', 'most', 'bolts']) expect(HIT_COST[levels[i]][k]).toBeGreaterThan(HIT_COST[levels[i - 1]][k]);
    expect(hitCostOf('nope')).toBe(HIT_COST.high);
  });
});
