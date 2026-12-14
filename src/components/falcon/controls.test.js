import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { controller } from './controls';
import { exterior } from './views';

const VIEW = { innerWidth: 1440, innerHeight: 900 };
function rig() {
  const canvas = { setPointerCapture: vi.fn() };
  const camera = new PerspectiveCamera(34, 1, 0.012, 220);
  const redraw = vi.fn();
  const c = controller(canvas, camera, redraw, VIEW);
  return { canvas, camera, redraw, c };
}
const OVERVIEW = exterior[0];
const SEAT = { name: 'Cockpit', position: [0, 1.58, 1.045], target: [0, 1.17, -1.34], fov: 74 };

describe('the explorer’s camera', () => {
  it('orbits the hull from a view’s pose, looking at its target', () => {
    const { camera, c, redraw } = rig();
    c.reset(OVERVIEW, false);
    c.apply(1440, 900);
    expect(camera.position.toArray().map((v) => +v.toFixed(3))).toEqual(OVERVIEW.position);
    const ahead = camera.getWorldDirection(new Vector3());
    const want = new Vector3(...OVERVIEW.target).sub(camera.position).normalize();
    expect(ahead.distanceTo(want)).toBeLessThan(1e-6);
    expect(redraw).toHaveBeenCalled();
  });

  it('stands still inside and turns its head', () => {
    const { camera, c } = rig();
    c.reset(SEAT, true);
    c.apply(1440, 900);
    expect(camera.position.toArray().map((v) => +v.toFixed(3))).toEqual(SEAT.position);
    c.orbit(300, 0);
    c.apply(1440, 900);
    expect(camera.position.toArray().map((v) => +v.toFixed(3))).toEqual(SEAT.position);
    const ahead = camera.getWorldDirection(new Vector3());
    expect(ahead.x).not.toBeCloseTo(0, 2);
  });

  it('never tips over the top or under the keel', () => {
    const { camera, c } = rig();
    c.reset(OVERVIEW, false);
    c.orbit(0, 1e6);
    c.apply(1440, 900);
    expect(camera.position.y).toBeGreaterThan(0);
    expect(Number.isFinite(camera.quaternion.x)).toBe(true);
    c.orbit(0, -2e6);
    c.apply(1440, 900);
    expect(camera.position.y).toBeLessThan(0);
    expect(camera.position.distanceTo(new Vector3(...OVERVIEW.target))).toBeCloseTo(new Vector3(...OVERVIEW.position).distanceTo(new Vector3(...OVERVIEW.target)), 3);
  });

  it('zooms by its lens, between limits: far closer outside than in', () => {
    const fovAfter = (view, inside, factor) => {
      const { camera, c } = rig();
      c.reset(view, inside);
      c.apply(1600, 900);
      const base = camera.fov;
      for (let i = 0; i < 60; i++) c.magnify(factor);
      c.apply(1600, 900);
      return camera.fov / base;
    };
    const tan = (deg) => Math.tan((deg * Math.PI) / 360);
    // (the lens’ tangent is scaled, so the limits are on that)
    const ratio = (view, inside, factor) => {
      const { camera, c } = rig();
      c.reset(view, inside);
      c.apply(1600, 900);
      const base = tan(camera.fov);
      for (let i = 0; i < 60; i++) c.magnify(factor);
      c.apply(1600, 900);
      return tan(camera.fov) / base;
    };
    expect(ratio(OVERVIEW, false, 0.81)).toBeCloseTo(0.072, 3);
    expect(ratio(OVERVIEW, false, 1 / 0.81)).toBeCloseTo(2.65, 3);
    expect(ratio(SEAT, true, 0.81)).toBeCloseTo(0.25, 3);
    expect(ratio(SEAT, true, 1 / 0.81)).toBeCloseTo(1.26, 3);
    expect(fovAfter(OVERVIEW, false, 0.81)).toBeLessThan(1);
  });

  it('widens the lens on a tall screen so the ship still fits, and goes back to the pose on reset', () => {
    const { camera, c } = rig();
    c.reset(OVERVIEW, false);
    c.apply(1600, 900);
    const wide = camera.fov;
    c.apply(800, 1000);
    expect(camera.fov).toBeGreaterThan(wide);
    c.magnify(0.5);
    c.orbit(200, 80);
    c.reset();
    c.apply(1600, 900);
    expect(camera.fov).toBeCloseTo(wide, 6);
    expect(camera.position.toArray().map((v) => +v.toFixed(3))).toEqual(OVERVIEW.position);
  });

  it('draws the hull a little above the middle, under the rail, and dead centre for a still', () => {
    const { camera, c } = rig();
    c.reset(OVERVIEW, false);
    c.apply(1600, 900);
    expect(camera.view.offsetY).toBeCloseTo(900 * 0.065, 6);
    c.apply(1600, 900, true);
    expect(camera.view.offsetY).toBe(0);
    const still = camera.clone();
    c.apply(3840, 2160, true, still);
    expect(still.view.fullWidth).toBe(3840);
  });

  it('does nothing before it has a view', () => {
    const { c, redraw } = rig();
    c.apply(100, 100);
    c.magnify(0.5);
    expect(redraw).not.toHaveBeenCalled();
  });
});
