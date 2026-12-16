import { describe, expect, it } from 'vitest';
import { HURT, HURT_COST, OUT, PUFF, SITES, SYSTEMS, carried, costOf, grow, heatAt, hurtOf, share, smokeOf, thin } from './hurtLook';

describe('how far under a threshold', () => {
  it('is nothing at and over it, all at nothing, and only grows as health falls', () => {
    expect(share(0.5, 0.5)).toBe(0);
    expect(share(0.9, 0.5)).toBe(0);
    expect(share(0, 0.5)).toBe(1);
    let last = -1;
    for (let h = 1; h >= -0.001; h -= 0.01) {
      const k = share(h, 0.5);
      expect(k).toBeGreaterThanOrEqual(last);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      last = k;
    }
  });
});

describe('the health it reads', () => {
  it('takes the contract’s four systems, bare or under `systems`', () => {
    expect(hurtOf({ engines: 0.2, wings: 1, guns: 0.6, shields: 0 })).toMatchObject({ engines: 0.2, wings: 1, guns: 0.6, shields: 0, hull: false });
    expect(hurtOf({ systems: { engines: 0.4 } })).toMatchObject({ engines: 0.4, wings: 1, guns: 1, shields: 1 });
  });
  it('takes one number for a hull with no systems yet, and says so', () => {
    expect(hurtOf(0.3)).toEqual({ engines: 0.3, wings: 0.3, guns: 0.3, shields: 0.3, hull: true });
  });
  it('reads nothing it does not understand as whole, and keeps health inside 0 … 1', () => {
    expect(hurtOf(null)).toMatchObject({ engines: 1, wings: 1, guns: 1, shields: 1 });
    expect(hurtOf(Number.NaN).engines).toBe(1);
    expect(hurtOf({ engines: -3, wings: 7 })).toMatchObject({ engines: 0, wings: 1 });
  });
  it('has a place and a way out for every system', () => {
    for (const s of SYSTEMS) {
      expect(SITES[s]).toHaveLength(3);
      expect(Math.hypot(...OUT[s])).toBeCloseTo(1);
    }
  });
});

describe('the smoke a system gives off', () => {
  it('is none over half, smoke under it, fire under a quarter', () => {
    expect(smokeOf(1)).toBeNull();
    expect(smokeOf(HURT.smoke)).toBeNull();
    const s = smokeOf(0.4);
    expect(s.rate).toBeGreaterThan(0);
    expect(s.fire).toBe(0);
    expect(smokeOf(0.2).fire).toBeGreaterThan(0);
    expect(smokeOf(0).fire).toBe(1);
  });
  it('thickens, darkens, quickens and lasts longer as health falls', () => {
    let last = null;
    for (let h = 0.49; h >= 0; h -= 0.01) {
      const s = smokeOf(h);
      if (last) for (const k of ['rate', 'density', 'dark', 'size', 'life', 'fire']) expect(s[k]).toBeGreaterThanOrEqual(last[k]);
      expect(s.density).toBeLessThanOrEqual(1);
      expect(s.dark).toBeLessThanOrEqual(1);
      last = s;
    }
    expect(smokeOf(0).rate).toBe(PUFF.rate);
  });
});

describe('a puff over its life', () => {
  it('grows from its first size to PUFF.grow of it, only ever wider', () => {
    expect(grow(0)).toBe(1);
    expect(grow(1)).toBeCloseTo(PUFF.grow);
    for (let t = 0; t < 1; t += 0.05) expect(grow(t + 0.05)).toBeGreaterThanOrEqual(grow(t));
  });
  it('thickens in, thins out, and never goes past its most or under nothing', () => {
    expect(thin(0, 0)).toBe(0);
    expect(thin(0.1, PUFF.fadeIn)).toBeCloseTo(0.9);
    expect(thin(1, 3)).toBe(0);
    for (let t = 0; t <= 1; t += 0.1) {
      expect(thin(t, 1)).toBeGreaterThanOrEqual(0);
      expect(thin(t, 1)).toBeLessThanOrEqual(1);
    }
  });
  it('falls behind the ship it left: the share of its way it keeps only shrinks', () => {
    expect(carried(0)).toBe(PUFF.keep);
    expect(carried(1)).toBeLessThan(carried(0.5));
    expect(carried(10)).toBeLessThan(0.01);
  });
  it('burns only when born burning, and cools out over PUFF.burn', () => {
    expect(heatAt(0, 0)).toBe(0);
    expect(heatAt(0, 1)).toBe(1);
    expect(heatAt(PUFF.burn, 1)).toBe(0);
    expect(heatAt(PUFF.burn / 2, 0.5)).toBeCloseTo(0.25);
  });
});

describe('what each level spends', () => {
  it('has every level, each with every part, Low cheapest and Ultra the picture', () => {
    const levels = ['low', 'mid', 'high', 'ultra'];
    for (const l of levels) for (const k of ['puffs', 'rate', 'bigger', 'octaves']) expect(HURT_COST[l][k]).toBeGreaterThan(0);
    for (let i = 1; i < levels.length; i++) {
      expect(HURT_COST[levels[i]].puffs).toBeGreaterThan(HURT_COST[levels[i - 1]].puffs);
      expect(HURT_COST[levels[i]].bigger).toBeLessThanOrEqual(HURT_COST[levels[i - 1]].bigger);
    }
    expect(HURT_COST.ultra).toMatchObject({ rate: 1, bigger: 1 });
    expect(costOf('nope')).toBe(HURT_COST.high);
  });
  it('keeps the trail as thick on Low: fewer puffs, each bigger, cover about the same', () => {
    for (const l of ['low', 'mid', 'high']) {
      const { rate, bigger } = HURT_COST[l];
      expect(rate * bigger * bigger).toBeGreaterThan(0.75);
    }
  });
});
