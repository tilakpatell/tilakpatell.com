import { describe, expect, it } from 'vitest';
import { PILLARS, figures, flicker, kolamDots, tiers } from './gateplan';

describe('the gopuram’s tiers', () => {
  const list = tiers();
  it('stands on its base and stacks each storey on the last', () => {
    expect(list[0].y).toBe(0);
    for (let i = 1; i < list.length; i++) expect(list[i].y).toBeCloseTo(list[i - 1].y + list[i - 1].h);
  });
  it('narrows, thins and lowers as it rises', () => {
    for (let i = 2; i < list.length; i++) {
      expect(list[i].w).toBeLessThan(list[i - 1].w);
      expect(list[i].d).toBeLessThan(list[i - 1].d);
      expect(list[i].h).toBeLessThan(list[i - 1].h);
    }
  });
  it('is a tower, taller than it is wide', () => {
    const top = list.at(-1);
    expect(top.y + top.h).toBeGreaterThan(list[0].w);
  });
});

describe('the figures on the tiers', () => {
  const list = tiers();
  const all = figures(list);
  it('stand on a storey’s ledge, never on the base', () => {
    for (const f of all) expect(list.slice(1).some((t) => Math.abs(f.y - (t.y + 0.32)) < 1e-9)).toBe(true);
  });
  it('keep the front window clear', () => {
    expect(all.filter((f) => f.turn === 0 && Math.abs(f.x) < 1.4)).toHaveLength(0);
  });
  it('are a crowd, but one a phone can draw', () => {
    expect(all.length).toBeGreaterThan(150);
    expect(all.length).toBeLessThan(500);
  });
  it('are of three kinds, and stand both sides alike', () => {
    expect(new Set(all.map((f) => f.kind))).toEqual(new Set([0, 1, 2]));
    expect(all.filter((f) => f.turn === 0).length).toBeLessThan(all.filter((f) => f.turn === Math.PI).length);
  });
});

describe('the mandapam’s pillars', () => {
  it('are eight, mirrored, and clear of the doorway', () => {
    expect(PILLARS).toHaveLength(8);
    for (const p of PILLARS) {
      expect(PILLARS.some((q) => q.x === -p.x && q.z === p.z)).toBe(true);
      expect(Math.abs(p.x)).toBeGreaterThan(2.1 + 0.3);
    }
  });
});

describe('the kolam’s dots', () => {
  it('make a diamond of 2n² + 2n + 1', () => {
    for (const n of [1, 3, 7]) expect(kolamDots(n)).toHaveLength(2 * n * n + 2 * n + 1);
  });
});

describe('a flame’s flicker', () => {
  it('wavers about 1 and never goes out', () => {
    let lo = 9;
    let hi = 0;
    for (let t = 0; t < 20; t += 0.013) {
      const v = flicker(t, 3);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeGreaterThanOrEqual(0.75);
    expect(hi).toBeLessThanOrEqual(1.2);
    expect(hi - lo).toBeGreaterThan(0.15);
  });
  it('is not the same in two lamps', () => {
    expect(flicker(1, 0)).not.toBeCloseTo(flicker(1, 5));
  });
});
