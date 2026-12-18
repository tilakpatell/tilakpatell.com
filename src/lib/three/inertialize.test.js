import { describe, expect, it } from 'vitest';
import { HALF_LIFE, copyPose, createInertializer, createPose, dampingOf, turnBetween } from './inertialize';

// a seeded pose: each bone a unit quaternion turned off the identity by up to `spread` radians
function posed(nb, seed, spread = 1.2) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const p = createPose(nb);
  for (let b = 0; b < nb; b++) {
    const ax = [r() - 0.5, r() - 0.5, r() - 0.5];
    const l = Math.hypot(...ax) || 1;
    const a = (r() - 0.5) * 2 * spread;
    const k = Math.sin(a / 2) / l;
    p.q.set([ax[0] * k, ax[1] * k, ax[2] * k, Math.cos(a / 2)], b * 4);
  }
  p.hip.set([r() * 0.1, 0.9 + r() * 0.2, r() * 0.1]);
  return p;
}
const angle = (a, b, i) => Math.hypot(...turnBetween(a.q, i * 4, b.q, i * 4));
const NB = 22;

describe('a change of clip, inertialized', () => {
  it('shows the pose the figure was in on the frame of the change: no pop', () => {
    const from = posed(NB, 1);
    const to = posed(NB, 2);
    const inert = createInertializer(NB);
    inert.transition(from, null, to, null, 1 / 60);
    const out = inert.apply(to, createPose(NB), 0);
    for (let b = 0; b < NB; b++) expect(angle(out, from, b)).toBeLessThan(1e-5);
    for (let d = 0; d < 3; d++) expect(out.hip[d]).toBeCloseTo(from.hip[d], 6);
  });

  it('lets the difference go along the spring, to the new clip, and stops', () => {
    const from = posed(NB, 3);
    const to = posed(NB, 4);
    const inert = createInertializer(NB);
    inert.transition(from, null, to, null, 1 / 60);
    const out = createPose(NB);
    const start = inert.offset();
    const y = dampingOf(HALF_LIFE);
    let t = 0;
    for (let f = 0; f < 6; f++) {
      inert.apply(to, out, 1 / 60);
      t += 1 / 60;
    }
    // from rest the spring leaves (1 + yt) e^(−yt) of the offset
    expect(inert.offset() / start).toBeCloseTo((1 + y * t) * Math.exp(-y * t), 4);
    for (let f = 0; f < 120; f++) inert.apply(to, out, 1 / 60);
    expect(inert.live).toBe(false);
    for (let b = 0; b < NB; b++) expect(angle(out, to, b)).toBeLessThan(1e-4);
  });

  it('never swings past the new clip, whatever spin the old one had', () => {
    for (let seed = 10; seed < 30; seed++) {
      const fromPrev = posed(NB, seed);
      const from = posed(NB, seed + 100, 1);
      const to = posed(NB, seed + 200);
      const inert = createInertializer(NB);
      inert.transition(from, fromPrev, to, null, 1 / 30);
      const out = createPose(NB);
      let last = Array.from({ length: NB }, (_, b) => angle(from, to, b));
      for (let f = 0; f < 90; f++) {
        inert.apply(to, out, 1 / 60);
        const now = Array.from({ length: NB }, (_, b) => angle(out, to, b));
        // (an offset only ever shrinks: no bone overshoots and comes back)
        now.forEach((a, b) => expect(a).toBeLessThanOrEqual(last[b] + 1e-6));
        last = now;
      }
    }
  });

  it('moves each bone by no more in a frame than the spring allows: the change is smooth', () => {
    const from = posed(NB, 41);
    const to = posed(NB, 42);
    const inert = createInertializer(NB);
    inert.transition(from, null, to, null, 1 / 60);
    const out = createPose(NB);
    const was = copyPose(from, createPose(NB));
    const y = dampingOf(HALF_LIFE);
    for (let f = 0; f < 60; f++) {
      inert.apply(to, out, 1 / 60);
      // (the spring's fastest from rest is y/e of the offset a second, at t = 1/y)
      for (let b = 0; b < NB; b++) expect(angle(out, was, b)).toBeLessThan((angle(from, to, b) * y) / Math.E / 60 + 1e-3);
      copyPose(out, was);
    }
  });

  it('carries the hips’ height across the change the same way', () => {
    const from = createPose(1);
    from.q.set([0, 0, 0, 1]);
    from.hip.set([0, 1, 0]);
    const to = copyPose(from, createPose(1));
    to.hip.set([0, 0.8, 0]);
    const inert = createInertializer(1);
    inert.transition(from, null, to, null, 1 / 60);
    const out = createPose(1);
    const heights = [];
    for (let f = 0; f < 40; f++) heights.push(inert.apply(to, out, 1 / 60).hip[1]);
    heights.reduce((a, b) => (expect(b).toBeLessThanOrEqual(a + 1e-9), b));
    expect(heights.at(-1)).toBeCloseTo(0.8, 2);
  });
});
