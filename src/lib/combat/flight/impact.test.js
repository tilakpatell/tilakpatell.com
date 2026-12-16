import { describe, expect, it } from 'vitest';
import { IMPACT, closing, impact, reducedMass, spin, squareness } from './impact';

// a small seeded generator, so every run crashes the same hundred pairs
const seeded = (start) => {
  let s = start;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
};
const unit = (r) => {
  const v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const vel = (r) => [(r() * 2 - 1) * 20, (r() * 2 - 1) * 20, (r() * 2 - 1) * 20];
const ke = (m, v) => 0.5 * m * (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);

// the hundred pairs the two laws are read over: finite masses, any velocities,
// any normal
const hundred = () => {
  const r = seeded(7);
  const out = [];
  for (let i = 0; i < 100; i += 1) {
    out.push({
      a: { mass: 0.5 + r() * 49.5, vel: vel(r) },
      b: { mass: 0.5 + r() * 49.5, vel: vel(r) },
      normal: unit(r),
    });
  }
  return out;
};

describe('an impact', () => {
  it('reduces two masses to one, and nothing to nothing', () => {
    expect(reducedMass(2, 2)).toBe(1);
    expect(reducedMass(1, Infinity)).toBe(1);
    expect(reducedMass(Infinity, 1)).toBe(1);
    expect(reducedMass(0, 5)).toBe(0);
    expect(reducedMass(-1, 5)).toBe(0);
    expect(reducedMass(NaN, 5)).toBe(0);
  });

  it('closes only towards, and measures how head-on a hit is', () => {
    const n = [0, 0, 1];
    expect(closing([0, 0, 5], [0, 0, 0], n)).toBe(0); // (parting)
    expect(closing([0, 0, -5], [0, 0, 0], n)).toBe(5); // (closing)
    expect(squareness([0, 0, -5], [0, 0, 3], n)).toBeCloseTo(1, 9); // (head-on)
    expect(squareness([10, 0, -0.05], [0, 0, 0], n)).toBeLessThan(0.01); // (a pass along the surface)
    const r = seeded(11);
    for (let i = 0; i < 50; i += 1) {
      const s = squareness(vel(r), vel(r), unit(r));
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
    }
  });

  it('is nothing at all when two bodies part', () => {
    const a = { mass: 3, vel: [0, 0, 4] };
    const b = { mass: 5, vel: [0, 0, 0] };
    const res = impact(a, b, [0, 0, 1]);
    expect(res.kind).toBe('none');
    expect(res.energy).toBe(0);
    expect(res.a.vel).toEqual([0, 0, 4]);
    expect(res.b.vel).toEqual([0, 0, 0]);
    expect(res.a.damage).toBe(0);
    expect(res.b.damage).toBe(0);
  });

  it('keeps momentum', () => {
    const kinds = new Set();
    for (const { a, b, normal } of hundred()) {
      kinds.add(impact(a, b, normal).kind);
      const before = [
        a.mass * a.vel[0] + b.mass * b.vel[0],
        a.mass * a.vel[1] + b.mass * b.vel[1],
        a.mass * a.vel[2] + b.mass * b.vel[2],
      ];
      const res = impact(a, b, normal);
      const after = [
        a.mass * res.a.vel[0] + b.mass * res.b.vel[0],
        a.mass * res.a.vel[1] + b.mass * res.b.vel[1],
        a.mass * res.a.vel[2] + b.mass * res.b.vel[2],
      ];
      for (let i = 0; i < 3; i += 1) expect(after[i]).toBeCloseTo(before[i], 9);
    }
    expect(kinds.has('square')).toBe(true);
    expect(kinds.has('scrape')).toBe(true);
  });

  it('never gains speed: a crash spends energy, it does not make it', () => {
    for (const { a, b, normal } of hundred()) {
      const before = ke(a.mass, a.vel) + ke(b.mass, b.vel);
      const res = impact(a, b, normal);
      expect(ke(a.mass, res.a.vel) + ke(b.mass, res.b.vel)).toBeLessThanOrEqual(before + 1e-9);
    }
  });

  it('splits damage by mass: the lighter takes it', () => {
    const equal = impact({ mass: 2, vel: [0, 0, -10] }, { mass: 2, vel: [0, 0, 6] }, [0, 0, 1]);
    expect(equal.kind).toBe('square');
    expect(equal.a.damage).toBeCloseTo(equal.b.damage, 9);
    expect(equal.a.damage).toBeGreaterThan(0);

    const fighter = impact({ mass: 1, vel: [0, 0, -20] }, { mass: 100, vel: [0, 0, 0] }, [0, 0, 1]);
    expect(fighter.a.damage / fighter.b.damage).toBeCloseTo(100, 6);

    const hull = impact({ mass: 1, vel: [0, 0, -20] }, { mass: Infinity, vel: [0, 0, 0] }, [0, 0, 1]);
    expect(hull.b.vel).toEqual([0, 0, 0]);
    expect(hull.b.damage).toBe(0);
    expect(hull.a.damage).toBeGreaterThan(0);
  });

  it('costs a scrape never more than a square hit of the same closing', () => {
    const n = [0, 0, 1];
    const square = impact({ mass: 3, vel: [0, 0, -2] }, { mass: 3, vel: [0, 0, 0] }, n);
    const scrape = impact({ mass: 3, vel: [8, 0, -2] }, { mass: 3, vel: [0, 0, 0] }, n);
    expect(square.kind).toBe('square');
    expect(scrape.kind).toBe('scrape');
    expect(scrape.closing).toBeCloseTo(square.closing, 9);
    expect(scrape.a.damage).toBeLessThan(square.a.damage);
    expect(scrape.b.damage).toBeLessThan(square.b.damage);
  });

  it('caps damage at most', () => {
    const res = impact({ mass: 5, vel: [0, 0, -1000] }, { mass: 5, vel: [0, 0, 0] }, [0, 0, 1]);
    expect(res.a.damage).toBe(IMPACT.most);
    expect(res.b.damage).toBe(IMPACT.most);
  });

  it('touches nothing it was given', () => {
    const a = { mass: 4, vel: [3, -2, -9] };
    const b = { mass: 7, vel: [-1, 1, 4] };
    const normal = [0.8, 0, 0.6];
    const before = [a.vel, b.vel, normal];
    const res = impact(a, b, normal);
    expect([a.vel, b.vel, normal]).toEqual(before);
    expect(res.a.vel).not.toBe(a.vel);
    expect(res.b.vel).not.toBe(b.vel);
  });

  it('spins a body an impulse landed off its middle', () => {
    const centre = [1, 2, 3];
    expect(spin(centre, centre, [0, 5, 0], 2)).toEqual([0, 0, 0]);
    const off = spin([2, 2, 3], centre, [0, 0, 1], 2); // (arm [1,0,0] cross [0,0,1] = [0,-1,0])
    expect(off[0]).toBeCloseTo(0, 9);
    expect(off[1]).toBeLessThan(0);
    expect(off[2]).toBeCloseTo(0, 9);
    expect(off[1]).toBeCloseTo(-0.5, 9);
    const hard = spin([100, 0, 0], [0, 0, 0], [0, 0, 1000], 1);
    expect(Math.sqrt(hard[0] * hard[0] + hard[1] * hard[1] + hard[2] * hard[2])).toBeLessThanOrEqual(IMPACT.spinMost);
    expect(spin([2, 0, 0], [0, 0, 0], [0, 0, 1], 0)).toEqual([0, 0, 0]);
    expect(spin([2, 0, 0], [0, 0, 0], [0, 0, 1], -2)).toEqual([0, 0, 0]);
    expect(spin([2, 0, 0], [0, 0, 0], [0, 0, 1], Infinity)).toEqual([0, 0, 0]);
  });
});

describe('bodies that are no bodies', () => {
  const n = [1, 0, 0];
  it('a body with no mass, or a mass that is no number, is nothing to hit: nothing moves, nothing is hurt, no number is lost', () => {
    for (const mass of [0, -3, NaN, undefined]) {
      const r = impact({ mass, vel: [-5, 0, 0] }, { mass: 2, vel: [5, 0, 0] }, n);
      expect(r.kind).toBe('none');
      expect([r.a.damage, r.b.damage, r.energy]).toEqual([0, 0, 0]);
      expect(r.a.vel).toEqual([-5, 0, 0]);
      expect(r.b.vel).toEqual([5, 0, 0]);
    }
  });
  it('two bodies that cannot be moved do not move, and hurt nothing', () => {
    const r = impact({ mass: Infinity, vel: [-1, 0, 0] }, { mass: Infinity, vel: [1, 0, 0] }, n);
    expect(r.kind).toBe('none');
    expect(Number.isNaN(r.a.damage) || Number.isNaN(r.b.damage)).toBe(false);
    expect(r.a.vel).toEqual([-1, 0, 0]);
  });
});
