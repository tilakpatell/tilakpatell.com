import { describe, expect, it } from 'vitest';
import { CAMERA, cameraProject, cameraReach, cameraUnproject, horizonOf, liftOf } from './camera';

const view = (over = {}) => ({ focus: [700, 50, -300], range: 90000, yaw: 0, pitch: CAMERA.pitch, follow: false, lens: 'camera', ...over });
const pts = [[1200, 0, -300], [-5000, 800, 2500], [40000, -3000, 1000], [3, 0, 4], [0, 0, -80000]];

describe('the nav map’s camera', () => {
  it('centres on the focus and puts a range to its side at the rim, on a true scale', () => {
    const v = view();
    expect(cameraProject(v, v.focus)).toMatchObject({ u: 0, v: 0, depth: 0, scale: 1, inside: true, seen: true });
    expect(cameraProject(v, [700 + 90000, 50, -300]).u).toBeCloseTo(1, 12);
    expect(cameraProject(v, [700 - 45000, 50, -300]).u).toBeCloseTo(-0.5, 12); // (half as far is half as far: no fisheye)
    // (no rim: a place past the range is still charted, till the light's reach gives out)
    expect(cameraProject(v, [700 + 90000 * 2, 50, -300]).inside).toBe(true);
    expect(cameraProject(v, [700 + 90000 * CAMERA.show + 1, 50, -300]).inside).toBe(false);
    expect(cameraProject(v, [700, 50 + 90000 * 30, -300]).inside).toBe(true); // (a height never takes a place off: its stem is capped)
  });
  it('draws a height as a short stem: its own while it’s small, never past the cap however high', () => {
    expect(liftOf(0)).toBe(0);
    expect(liftOf(0.01)).toBeCloseTo(0.01, 3);
    expect(liftOf(-0.01)).toBeCloseTo(-0.01, 3);
    expect(liftOf(40)).toBeCloseTo(CAMERA.lift, 9);
    expect(liftOf(-40)).toBeCloseTo(-CAMERA.lift, 9);
    expect(liftOf(NaN)).toBe(0);
    // (a ship a thousand lengths over the disc: the home system stays on the stage under it, each station by its foot)
    const v = view({ focus: [0, 1000, 0], range: 381 });
    const st = cameraProject(v, [140, 0, 0]);
    expect(st.seen && st.inside).toBe(true);
    expect(st.v).toBeGreaterThan(st.foot[1]);
    expect(Math.hypot(st.u - st.foot[0], st.v - st.foot[1])).toBeLessThan(CAMERA.lift * 1.6);
  });
  it('draws the near side bigger than the far, and the far side nearer the top', () => {
    const v = view();
    const near = cameraProject(v, [700, 50, -300 + 60000]);
    const far = cameraProject(v, [700, 50, -300 - 60000]);
    expect(near.scale).toBeGreaterThan(1);
    expect(far.scale).toBeLessThan(1);
    expect(near.v).toBeGreaterThan(0);
    expect(far.v).toBeLessThan(0);
    expect(Math.abs(far.v)).toBeLessThan(near.v); // (the plane runs off: the far half is the shorter on the page)
    expect(near.depth).toBeGreaterThan(far.depth);
  });
  it('stands a place over its foot when it is above the focus’s level, under it when below', () => {
    for (const v of [view(), view({ yaw: 1.1, pitch: 1.0 })]) {
      const above = cameraProject(v, [20000, 9050, 4000]);
      const below = cameraProject(v, [20000, -8950, 4000]);
      const level = cameraProject(v, [20000, 50, 4000]);
      expect(above.v).toBeLessThan(above.foot[1]);
      expect(below.v).toBeGreaterThan(below.foot[1]);
      expect([level.u, level.v]).toEqual(level.foot);
      above.foot.forEach((c, i) => expect(c).toBeCloseTo(below.foot[i], 12));
    }
  });
  it('unprojects what it projects on the focus’s level, at any zoom, turn and tilt', () => {
    for (const v of [view(), view({ range: 300, focus: [0, 0, 0] }), view({ yaw: -2.2, pitch: CAMERA.pitchMax }), view({ pitch: 0 })]) {
      for (const [x, , z] of pts.map((p) => p.map((c) => (c * v.range) / 90000))) {
        const at = [v.focus[0] + x, v.focus[1], v.focus[2] + z];
        const p = cameraProject(v, at);
        cameraUnproject(v, [p.u, p.v]).forEach((c, i) => expect(c).toBeCloseTo(at[i], 4));
      }
    }
  });
  it('holds a hand past the horizon on the plane, and says where the horizon is', () => {
    const v = view({ pitch: CAMERA.pitchMax });
    const h = horizonOf(v);
    expect(h).toBeLessThan(0); // (up the page from the focus)
    expect(h).toBeGreaterThan(horizonOf(view())); // (and nearer it the further the chart is tipped)
    expect(horizonOf(view({ pitch: 0 }))).toBeNull();
    const [x, y, z] = cameraUnproject(v, [0.2, h - 3]);
    expect(Math.hypot(x - v.focus[0], z - v.focus[2])).toBeLessThanOrEqual(CAMERA.far * v.range + 1e-6);
    expect(y).toBe(v.focus[1]);
  });
  it('never draws what’s behind the eye where it isn’t', () => {
    const v = view({ pitch: 1.0 });
    const behind = cameraProject(v, [700, 50 + 90000 * 4, -300 + 90000 * 4]);
    expect(behind.seen).toBe(false);
    expect(Number.isFinite(behind.u) && Number.isFinite(behind.v)).toBe(true);
  });
  it('sizes a body by its reach and how near it is', () => {
    const v = view();
    expect(cameraReach(v, v.focus, 9000)).toBeCloseTo(0.1, 12);
    expect(cameraReach(v, [700, 50, -300 + 60000], 9000)).toBeGreaterThan(0.1);
    expect(cameraReach(v, v.focus, 0)).toBe(0);
  });
});
