import { describe, expect, it } from 'vitest';
import { GM, TIDE_LIMIT, bodiesOf, seededMoons, tideOf } from './tides';

const earth = { g: 9.80665, radiusKm: 6371 };
const moonAt = (direction) => ({ direction, rangeKm: 384400, gm: 4902.8, moon: true });

describe('the tide', () => {
  it('is the Moon’s on Earth: about a third of a metre under it, half that down at its horizon', () => {
    const high = tideOf([moonAt([0, 1, 0])], earth);
    const low = tideOf([moonAt([1, 0, 0])], earth);
    expect(high.level).toBeGreaterThan(0.3);
    expect(high.level).toBeLessThan(0.42);
    expect(low.level).toBeCloseTo(-high.level / 2, 6);
    expect(high.axis).toEqual([0, 1, 0]);
  });

  it('is as high under the far side as the near, twice a day', () => {
    expect(tideOf([moonAt([0, -1, 0])], earth).level).toBeCloseTo(tideOf([moonAt([0, 1, 0])], earth).level, 9);
  });

  it('lies between half its peak down and its peak up, and never past the limit', () => {
    for (let a = 0; a < 7; a += 0.3) {
      const t = tideOf([moonAt([Math.sin(a), Math.cos(a), 0]), { direction: [Math.cos(a * 1.7), Math.sin(a * 1.7), 0], rangeKm: 1.5e8, gm: GM.sun }], earth);
      expect(t.level).toBeLessThanOrEqual(t.peak + 1e-9);
      expect(t.level).toBeGreaterThanOrEqual(-t.peak / 2 - 1e-9);
    }
    expect(tideOf([{ direction: [0, 1, 0], rangeKm: 9000, gm: GM.earth, moon: true }], earth).level).toBe(TIDE_LIMIT);
  });

  it('has none with nothing to raise it', () => {
    expect(tideOf([], earth)).toEqual({ level: 0, peak: 0, axis: null });
  });

  it('follows a planet’s own star and moons round the flight’s day', () => {
    const profile = { flux: 1, gravity: 9.8, radiusKm: 6371 };
    const moons = seededMoons(41.5, 2);
    expect(seededMoons(41.5, 2)).toEqual(moons);
    expect(seededMoons(3, 0)).toEqual([]);
    const at = (t) => tideOf(bodiesOf(profile, moons, t), { g: profile.gravity, radiusKm: profile.radiusKm }).level;
    const levels = Array.from({ length: 48 }, (_, i) => at(i * 50));
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.01);
    for (const b of bodiesOf(profile, moons, 777)) expect(Math.hypot(...b.direction)).toBeCloseTo(1, 9);
    // (a rogue world, no star: its moons alone)
    expect(bodiesOf({ flux: 0 }, moons, 0)).toHaveLength(2);
  });
});
