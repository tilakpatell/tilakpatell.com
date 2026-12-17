import { describe, expect, it } from 'vitest';
import { angleBetween, turnToward } from './turn';

const unit = (x, y, z) => {
  const n = Math.hypot(x, y, z);
  return { x: x / n, y: y / n, z: z / n };
};
const len = (v) => Math.hypot(v.x, v.y, v.z);

// the easing the map had: a part at a time, then a unit again
const partwise = (v, to, k) => {
  for (const a of ['x', 'y', 'z']) v[a] += Math.max(-k, Math.min(k, to[a] - v[a]));
  const n = len(v);
  for (const a of ['x', 'y', 'z']) v[a] /= n;
  return v;
};

describe('a light turned toward its star', () => {
  it('takes the step asked and no more', () => {
    const v = unit(1, 0, 0);
    const to = unit(0, 0, 1);
    turnToward(v, to, 0.2);
    expect(angleBetween(v, unit(1, 0, 0))).toBeCloseTo(0.2, 9);
    expect(angleBetween(v, to)).toBeCloseTo(Math.PI / 2 - 0.2, 9);
    expect(len(v)).toBeCloseTo(1, 12);
  });

  it('lands on the star when the step covers what is left, and at once when it is unbounded', () => {
    const to = unit(0.2, 0.5, -0.8);
    expect(turnToward(unit(0.25, 0.5, -0.8), to, 0.5)).toEqual(to);
    expect(turnToward(unit(-1, 0.1, 0.3), to, Infinity)).toEqual(to);
    expect(turnToward({ ...to }, to, 0)).toEqual(to);
  });

  it('never grows the angle left, and arrives in angle / step turns', () => {
    const to = unit(-0.3, 0.7, 0.4);
    const v = unit(0.6, -0.5, 0.2);
    const k = 2 / 60;
    let left = angleBetween(v, to);
    const turns = Math.ceil(left / k);
    for (let i = 0; i < turns; i++) {
      turnToward(v, to, k);
      const now = angleBetween(v, to);
      expect(now).toBeLessThanOrEqual(left + 1e-12);
      left = now;
    }
    expect(left).toBeLessThan(1e-9);
  });

  it('leaves the place the old easing could not: the star near straight behind (the far rim, measured)', () => {
    // the map's key at the far rim and where the Sun was, in the world's axes: 164° apart
    const stuck = unit(0.148, 0, -0.989);
    const sun = unit(0.133, 0, 0.991);
    const k = 2 / 60;
    const old = { ...stuck };
    for (let i = 0; i < 600; i++) partwise(old, sun, k);
    expect(angleBetween(old, sun)).toBeGreaterThan(2.8); // (ten seconds on, still a mirror image)
    const v = { ...stuck };
    for (let i = 0; i < 95; i++) turnToward(v, sun, k); // (2.86 rad at 2 a second)
    expect(angleBetween(v, sun)).toBeLessThan(1e-9);
  });

  it('goes round the level from straight behind, and over by x from straight up', () => {
    const v = unit(0, 0, -1);
    turnToward(v, unit(0, 0, 1), 0.3);
    expect(v.y).toBeCloseTo(0, 12);
    expect(angleBetween(v, unit(0, 0, 1))).toBeCloseTo(Math.PI - 0.3, 9);
    const up = unit(0, 1, 0);
    turnToward(up, unit(0, -1, 0), 0.3);
    expect(angleBetween(up, unit(0, -1, 0))).toBeCloseTo(Math.PI - 0.3, 9);
    expect(len(up)).toBeCloseTo(1, 12);
  });
});
