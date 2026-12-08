import { describe, expect, it } from 'vitest';
import { INNER, SHADOW, TRACE, bendPast, stepOf, trace, traceDisk, traceTake, turnOf, wing } from './holeTrace';

const D = 60;
const cam = [0, 0, D];
// a ray from the camera whose straight line passes b from the hole, off to +x
const ray = (b) => {
  const s = Math.asin(b / D);
  return [Math.sin(s), 0, -Math.cos(s)];
};
const caught = (t) => t.fate === 'captured' || t.fate === 'spent';

describe('the light round a black hole', () => {
  it('is caught nearer than the shadow’s edge, 3√3/2 horizons, and gets away past it', () => {
    let lo = 2;
    let hi = 3.2;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (caught(trace(cam, ray(m), { bound: 30, steps: 160, n: [0, 0, 1] }))) lo = m;
      else hi = m;
    }
    expect(Math.abs(lo - SHADOW) / SHADOW).toBeLessThan(0.005);
    expect(trace(cam, ray(0.5), { bound: 30, steps: 160 }).fate).toBe('captured');
    expect(trace(cam, ray(3.2), { bound: 30, steps: 160 }).fate).toBe('escaped');
  });

  it('bends what passes by twice the horizon over how near it comes, far off, and far more near the shadow', () => {
    expect(bendPast(10, -1e9)).toBeCloseTo(2 / 10, 6);
    expect(bendPast(10, 0)).toBeCloseTo(1 / 10, 6);
    expect(wing(5, 0)).toBe(0);
    const near = turnOf(cam, ray(4), trace(cam, ray(4), { bound: 30, steps: 160 }), 30);
    const far = turnOf(cam, ray(20), trace(cam, ray(20), { bound: 30, steps: 160 }), 30);
    expect(far).toBeGreaterThan(0.09);
    expect(far).toBeLessThan(0.11);
    expect(near).toBeGreaterThan(3 * (2 / 4) * 0.5);
  });

  it('turns the sky with no seam where the trace hands over to the weak pull', () => {
    const turn = (b) => turnOf(cam, ray(b), trace(cam, ray(b), { bound: 30, steps: 160 }), 30);
    expect(Math.abs(turn(29.999) - turn(30.001))).toBeLessThan(0.0005); // (a hundredth of a degree: unseen)
  });

  it('meets the disk’s far side bent up over the shadow, seen from beside the disk', () => {
    // (looking along the disk's plane, a ray just over the shadow is bent down round the
    // hole onto the far side of the disk: the arch over the top)
    const from = [0, 0.4, D];
    const v = ray(0);
    const over = [0, Math.sin(Math.asin(3.4 / D)), -Math.cos(Math.asin(3.4 / D))];
    const t = trace(from, over, { n: [0, 1, 0], inner: INNER, outer: 20, bound: 30, steps: 160 });
    expect(t.hits.length).toBeGreaterThan(0);
    expect(t.hits[0].at[2]).toBeLessThan(0); // (behind the hole)
    expect(t.hits[0].rho).toBeGreaterThan(INNER);
    expect(trace(from, v, { n: [0, 1, 0], bound: 30, steps: 160 }).fate).toBe('captured');
  });

  it('stops at what’s drawn in front, and leaves what misses the bound to the weak pull', () => {
    expect(trace(cam, ray(2), { bound: 30, reach: 10 }).fate).toBe('reached');
    expect(trace(cam, ray(2), { bound: 30, reach: 40 }).fate).toBe('reached');
    expect(trace(cam, ray(31), { bound: 30 }).fate).toBe('escaped');
    expect(trace([0, 0, 0.5], ray(0), {}).fate).toBe('captured');
  });

  it('takes small steps by the hole and long ones far out', () => {
    expect(stepOf(1.5)).toBeLessThan(0.2);
    expect(stepOf(30)).toBeGreaterThan(2);
    expect(stepOf(1000)).toBe(3);
  });

  it('is traced near, and left to the meshes far off, faded across', () => {
    expect(traceTake(TRACE.near)).toBe(1);
    expect(traceTake(5)).toBe(1);
    expect(traceTake(TRACE.far)).toBe(0);
    const mid = traceTake((TRACE.near + TRACE.far) / 2);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(0.6);
    for (const n of Object.values(TRACE.steps)) expect(n).toBeGreaterThanOrEqual(90); // (fewer, and a ray by the shadow's edge runs out)
  });

  it('starts the disk at the last stable orbit and bounds the trace past its rim', () => {
    const d = traceDisk(30, 300);
    expect(d.inner * SHADOW).toBeCloseTo(INNER, 6);
    expect(d.outer).toBe(10);
    expect(d.bound).toBeGreaterThan(d.outer);
    expect(traceDisk(30, 60).bound).toBe(12);
  });
});
