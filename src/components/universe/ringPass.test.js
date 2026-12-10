import { describe, expect, it } from 'vitest';
import { BANDS, DUST_OPACITY, GRAIN, RING_PASS, alphaAt, crossing, metAt, passOf } from './ringPass';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => {
  const l = Math.hypot(...a);
  return a.map((v) => v / l);
};
// a seeded stream, so each property is checked on the same thousand cases every run
const rng = (seed) => {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
};
const ring = (at = [0, 0, 0], normal = [0, 1, 0], inner = 10, outer = 20) => ({ at, normal: norm(normal), inner, outer });

describe('crossing', () => {
  it('finds a straight drop through the band where it goes through', () => {
    const c = crossing([15, 2, 0], [15, -2, 0], ring());
    expect(c.t).toBeCloseTo(0.5, 12);
    expect(c.rho).toBeCloseTo(15, 12);
    expect(c.u).toBeCloseTo(0.5, 12);
    expect(c.point).toEqual([15, 0, 0]);
    expect(c.side).toBe(1);
    expect(c.mu).toBeCloseTo(1, 12);
  });

  it('misses through the gap inside the band and past its outer edge', () => {
    expect(crossing([5, 1, 0], [5, -1, 0], ring())).toBeNull();
    expect(crossing([25, 1, 0], [25, -1, 0], ring())).toBeNull();
    // (and on the same side all the way)
    expect(crossing([15, 1, 0], [15, 3, 0], ring())).toBeNull();
  });

  it('counts a step that ends exactly in the plane once, either way through', () => {
    const r = ring();
    // down: arriving counts, leaving below doesn't
    expect(crossing([15, 1, 0], [15, 0, 0], r)?.t).toBe(1);
    expect(crossing([15, 0, 0], [15, -1, 0], r)).toBeNull();
    // up: arriving doesn't, leaving above does
    expect(crossing([15, -1, 0], [15, 0, 0], r)).toBeNull();
    expect(crossing([15, 0, 0], [15, 1, 0], r)?.t).toBe(0);
  });

  it('catches a ring sweeping over a ship at rest (its own moving frame)', () => {
    const p = [15, 0, 0];
    const c = crossing(p, p, ring([0, -1, 0]), ring([0, 1, 0]));
    expect(c).not.toBeNull();
    expect(c.t).toBeCloseTo(0.5, 12);
    expect(c.point[1]).toBeCloseTo(0, 12);
    expect(c.side).toBe(1); // (the ship starts above the ring)
  });

  it('never misses however long the step: a whole sector in one frame', () => {
    const c = crossing([15, 1e6, 0], [15, -1e6, 0], ring());
    expect(c?.rho).toBeCloseTo(15, 6);
  });

  // the lemmas, each on a thousand random steps and rings
  const cases = (() => {
    const r = rng(11);
    const v = (k) => [(r() - 0.5) * k, (r() - 0.5) * k, (r() - 0.5) * k];
    return Array.from({ length: 1000 }, () => {
      const inner = 1 + r() * 30;
      return { p0: v(80), p1: v(80), r0: ring(v(10), v(2), inner, inner + 1 + r() * 40), shift: v(1e4), move: v(6) };
    });
  })();

  it('lands in the plane at t, inside the band', () => {
    let hits = 0;
    for (const { p0, p1, r0 } of cases) {
      const c = crossing(p0, p1, r0);
      if (!c) continue;
      hits++;
      expect(c.t).toBeGreaterThanOrEqual(0);
      expect(c.t).toBeLessThanOrEqual(1);
      const q = [0, 1, 2].map((i) => p0[i] + (p1[i] - p0[i]) * c.t - r0.at[i]);
      expect(Math.abs(dot(q, r0.normal))).toBeLessThan(1e-9);
      expect(c.point.map((x, i) => x - r0.at[i]).every((x, i) => Math.abs(x - q[i]) < 1e-9)).toBe(true);
      expect(c.rho).toBeGreaterThanOrEqual(r0.inner);
      expect(c.rho).toBeLessThanOrEqual(r0.outer);
    }
    expect(hits).toBeGreaterThan(20);
  });

  it('is the same step backwards: t to 1 − t, the same radius, the other side', () => {
    for (const { p0, p1, r0 } of cases) {
      const a = crossing(p0, p1, r0);
      const b = crossing(p1, p0, r0);
      expect(Boolean(a)).toBe(Boolean(b));
      if (!a) continue;
      expect(b.t).toBeCloseTo(1 - a.t, 9);
      expect(b.rho).toBeCloseTo(a.rho, 9);
      expect(b.side).toBe(-a.side);
    }
  });

  it('is the same moved anywhere: only where the ship is from the ring counts', () => {
    for (const { p0, p1, r0, shift } of cases) {
      const a = crossing(p0, p1, r0);
      const add = (x) => x.map((v, i) => v + shift[i]);
      const b = crossing(add(p0), add(p1), { ...r0, at: add(r0.at) });
      expect(Boolean(a)).toBe(Boolean(b));
      if (a) expect(b.rho).toBeCloseTo(a.rho, 6);
    }
  });

  it('a ring moving as the ship moves is the ship moving the other way past a ring at rest', () => {
    for (const { p0, p1, r0, move } of cases) {
      const r1 = { ...r0, at: r0.at.map((v, i) => v + move[i]) };
      const a = crossing(p0, p1, r0, r1);
      const b = crossing(p0, p1.map((v, i) => v - move[i]), r0);
      expect(Boolean(a)).toBe(Boolean(b));
      if (a) {
        expect(b.t).toBeCloseTo(a.t, 9);
        expect(b.rho).toBeCloseTo(a.rho, 9);
      }
    }
  });
});

describe('what a pass meets', () => {
  it('is the opacity square on, and all of it along the plane', () => {
    for (const a of [0, 0.1, 0.5, 0.9]) expect(metAt(a, 1)).toBeCloseTo(a, 12);
    expect(metAt(0.3, 0)).toBeCloseTo(1 - 0.7 ** (1 / RING_PASS.mu), 12);
    expect(metAt(1, 0.5)).toBe(1);
    expect(metAt(0, 0.01)).toBe(0);
  });

  it('meets more the denser the ring and the more slanted the way through', () => {
    const r = rng(3);
    for (let i = 0; i < 500; i++) {
      const a = r() * 0.99;
      const b = a + (1 - a) * r() * 0.99;
      const m = 0.05 + r() * 0.95;
      const n = m * r();
      expect(metAt(b, m)).toBeGreaterThanOrEqual(metAt(a, m));
      expect(metAt(a, n)).toBeGreaterThanOrEqual(metAt(a, m) - 1e-12);
      expect(metAt(a, m)).toBeGreaterThanOrEqual(0);
      expect(metAt(a, m)).toBeLessThanOrEqual(1);
    }
  });

  it('is 1 − e^−τ: the depth along the way and the share met agree', () => {
    const p = passOf({ alpha: 0.4, mu: 0.5, speed: 3.3 });
    expect(1 - Math.exp(-p.tau)).toBeCloseTo(p.f, 12);
    expect(p.tau).toBeCloseTo(-Math.log(0.6) / 0.5, 12);
  });

  it('is felt past the cruise and a hit on the shields at the boost', () => {
    const slow = passOf({ alpha: 0.5, mu: 1, speed: 1 });
    const cruise = passOf({ alpha: 0.5, mu: 1, speed: RING_PASS.cruise });
    const boost = passOf({ alpha: 0.5, mu: 1, speed: RING_PASS.boost });
    expect(slow.knock).toBe(0);
    expect(cruise.knock).toBe(0);
    expect(boost.knock).toBeCloseTo(0.5, 12);
    expect(boost.shake).toBeGreaterThan(cruise.shake);
    expect(cruise.spray).toBeGreaterThan(slow.spray);
    expect(boost.drag).toBeCloseTo(RING_PASS.drag * 0.5, 12);
  });
});

describe('the bands', () => {
  it('is nothing at both edges, and within 0 … 1 across', () => {
    for (const band of Object.values(BANDS)) {
      expect(band(0)).toBeCloseTo(0, 6);
      expect(band(1)).toBeCloseTo(0, 6);
      for (let u = 0; u <= 1; u += 0.001) {
        expect(band(u)).toBeGreaterThanOrEqual(0);
        expect(band(u)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('has the sitar ring’s gap two-thirds out', () => {
    expect(BANDS.music(0.64)).toBeLessThan(0.1);
    expect(Math.max(BANDS.music(0.6), BANDS.music(0.68))).toBeGreaterThan(0.3);
  });

  it('meets each as it is drawn: the grain’s mean, the dust’s opacity', () => {
    expect(alphaAt('music', 0.3)).toBeCloseTo(BANDS.music(0.3) * GRAIN, 12);
    expect(alphaAt('dust', 0.5)).toBeCloseTo(BANDS.dust(0.5) * DUST_OPACITY, 12);
    expect(alphaAt('generated', 0.5)).toBeCloseTo(0.62, 12);
  });
});
