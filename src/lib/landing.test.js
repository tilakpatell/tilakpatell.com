import { describe, expect, it } from 'vitest';
import { FALCON, headingOf, makeLanding } from './landing';

// a world of flat ground at 2 m: the crash out of the east, the smooth one down onto a pad
const flat = () => 2;
const stand = (rest) => ({ walker: { at: [rest[0] - 30, rest[2]], yaw: 0 }, end: { at: [rest[0] - 30, 4, rest[2] + 8], look: [rest[0] - 30, 3, rest[2]], fov: 40 } });
const camera = ({ impact, rest }) => ({ back: () => 20, up: () => 8, side: () => 0, w: () => 4, watch: { at: impact, spot: [rest[0] - 40, 12, rest[2] + 40], w: 0.8 }, fov: 50 });
const worldAt = (scale, more = {}) =>
  makeLanding({
    ...more,
    ground: flat,
    scale,
    stand,
    crash: { hit: [100, 0], out: 200, v: [-50, -20, 0], camera },
    smooth: {
      keys: [
        { t: 0, at: [0, 150, 300], v: [0, -30, -60] },
        { t: 4, at: [0, 20, 40], v: [0, -6, -10] },
        { t: 6, at: [0, 2 + FALCON.lift * scale, 0], v: [0, 0, 0], heading: 0, pitch: 0, bank: 0 },
        { t: 12, at: [0, 2 + FALCON.lift * scale, 0], v: [0, 0, 0], heading: 0, pitch: 0, bank: 0 },
      ],
      down: 6,
      camera: () => ({ back: () => 30, up: () => 10, side: () => 0, w: () => 4, fov: 50 }),
    },
  });

describe('the landing engine', () => {
  const one = worldAt(1);
  const half = worldAt(0.5);

  it('turns a way along the ground into a heading whose nose is −z', () => {
    expect(headingOf(0, -1)).toBeCloseTo(0);
    expect(headingOf(-1, 0)).toBeCloseTo(Math.PI / 2);
  });

  it('sizes the ship by the world’s scale', () => {
    expect(one.LIFT).toBeCloseTo(FALCON.lift);
    expect(half.SPAN).toBeCloseTo(FALCON.span / 2);
    expect(half.LONG).toBeCloseTo(FALCON.long / 2);
  });

  it('brings the crash down where the world says it strikes, and on along its way to rest', () => {
    const p = one.landingPlan('crash');
    const hit = p.ship[Math.round(p.impact / p.step)].at;
    expect(Math.hypot(hit[0] - 100, hit[2])).toBeLessThan(1.5);
    expect(p.rest.at[0]).toBeLessThan(hit[0] - 20); // (ploughed on west)
    expect(p.still).toBeGreaterThan(p.impact);
    expect(p.T).toBeGreaterThan(p.still + one.GLIDE);
    // (falling: down all the way to the blow)
    for (let i = 1; i * p.step < p.impact; i++) expect(p.ship[i].at[1]).toBeLessThanOrEqual(p.ship[i - 1].at[1] + 1e-9);
  });

  it('ends the camera on the world’s own first frame of you, and leaves you where it says', () => {
    for (const o of ['crash', 'smooth']) {
      const p = one.landingPlan(o);
      const last = p.camera[p.camera.length - 1];
      const { walker, end } = stand(p.rest.at);
      expect(last.at[0]).toBeCloseTo(end.at[0], 5);
      expect(last.at[2]).toBeCloseTo(end.at[2], 5);
      expect(last.fov).toBeCloseTo(end.fov, 5);
      expect(p.walker).toEqual(walker);
    }
  });

  it('sets the smooth one down on its gear at its last waypoint', () => {
    const p = half.landingPlan('smooth');
    expect(p.rest.at[1]).toBeCloseTo(2 + half.LIFT, 3);
    expect(p.rest.gear).toBe(1);
    expect(half.scarOf(p)).toEqual([]);
  });

  it('scales the wreck the walk goes round, and the puffs, with the ship', () => {
    const big = one.solidsOf(one.landingPlan('crash'));
    const small = half.solidsOf(half.landingPlan('crash'));
    expect(small.length).toBe(big.length);
    small.forEach((c, i) => expect(c.r).toBeCloseTo(big[i].r / 2));
    const p1 = one.landingPlan('crash');
    const p2 = half.landingPlan('crash');
    const size = (L, p) => Math.max(...L.smokeAt(p, p.still + 2).map((q) => q.size));
    expect(size(half, p2)).toBeLessThan(size(one, p1) * 0.7);
  });

  it('keeps a small ship’s smoke as big as the world asks', () => {
    const smoky = worldAt(0.5, { smoke: 1 });
    const size = (L) => {
      const p = L.landingPlan('crash');
      return Math.max(...L.smokeAt(p, p.still + 2).map((q) => q.size));
    };
    expect(size(smoky)).toBeCloseTo(size(one), 6);
    expect(smoky.solidsOf(smoky.landingPlan('crash'))[0].r).toBeCloseTo(half.solidsOf(half.landingPlan('crash'))[0].r, 6);
  });

  it('answers no plan for a way down the world has none of', () => {
    const none = makeLanding({ ground: flat, stand, crash: null, smooth: null });
    expect(none.landingPlan('crash')).toBeNull();
    expect(none.landingPlan('smooth')).toBeNull();
  });
});
