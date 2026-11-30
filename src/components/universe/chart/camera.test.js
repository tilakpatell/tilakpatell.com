import { describe, expect, it } from 'vitest';
import { CAMERA, cameraProject, cameraReach, cameraUnproject, horizonOf, scaleRings } from './camera';

const view = (over = {}) => ({ focus: [700, 50, -300], range: 90000, yaw: 0, pitch: CAMERA.pitch, follow: false, lens: 'camera', ...over });
const pts = [[1200, 0, -300], [-5000, 800, 2500], [40000, -3000, 1000], [3, 0, 4], [0, 0, -80000]];

describe('the nav map’s camera', () => {
  it('centres on the focus and puts a range to its side at the rim, on a true scale', () => {
    const v = view();
    expect(cameraProject(v, v.focus)).toMatchObject({ u: 0, v: 0, depth: 0, scale: 1, inside: true, seen: true });
    expect(cameraProject(v, [700 + 90000, 50, -300]).u).toBeCloseTo(1, 12);
    expect(cameraProject(v, [700 - 45000, 50, -300]).u).toBeCloseTo(-0.5, 12); // (half as far is half as far: no fisheye)
    expect(cameraProject(v, [700 + 90001, 50, -300]).inside).toBe(false);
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
    expect(h).toBeLessThan(-1); // (off the top of the disc at the steepest tilt)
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
  it('rings the focus at round distances, the rim last', () => {
    expect(scaleRings(120000)).toEqual([{ r: 50000, rim: false }, { r: 100000, rim: false }, { r: 120000, rim: true }]);
    expect(scaleRings(300)).toEqual([{ r: 100, rim: false }, { r: 200, rim: false }, { r: 300, rim: true }]);
    for (const range of [301, 4700, 99999, 3000000]) {
      const rings = scaleRings(range);
      expect(rings.at(-1)).toEqual({ r: range, rim: true });
      for (const { r, rim } of rings.slice(0, -1)) {
        expect(rim).toBe(false);
        expect(r).toBeLessThan(range * 0.9);
        expect([1, 2, 5]).toContain(Math.round(r / 10 ** Math.floor(Math.log10(r))));
      }
    }
    expect(scaleRings(0)).toEqual([]);
  });
});
