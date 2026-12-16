import { describe, expect, it } from 'vitest';
import { FLIGHT, clampToGround, dive, frameAt, speedFor, step, view } from './flight.js';
import { groundAt, latticeDir } from './lattice.js';
import { testWorld } from './fixtures/world.js';

const W = testWorld(6e6);
const len = (v) => Math.hypot(...v);
const clearance = (eye) => len(eye) - W.R - groundAt(W, eye.map((x) => x / len(eye)));

describe('the flight camera', () => {
  it('goes the same share of its height a second, from a walk to half the world', () => {
    expect(speedFor(0, W.R)).toBe(FLIGHT.walk);
    expect(speedFor(1000, W.R)).toBeCloseTo(800, 9);
    expect(speedFor(1e6, W.R) / speedFor(1e5, W.R)).toBeCloseTo(10, 9);
    expect(speedFor(1e9, W.R)).toBe(W.R / 2);
  });

  it('never goes under the ground: flown at random, it stands at least eye height over the drawn triangles', () => {
    let s = { eye: dive(W, latticeDir(4, 3, 77, 200), 50, 50, 0).eye, heading: 0.3, pitch: 0 };
    let lowest = Infinity;
    for (let n = 0; n < 2000; n++) {
      const k = Math.sin(n * 12.9898) * 43758.5453;
      const r = (j) => Math.sin(k * (j + 1));
      s = step(W, s, { ahead: r(1), side: r(2), rise: r(3) - 0.6, turn: r(4), tilt: r(5) }, 1 / 30);
      lowest = Math.min(lowest, clearance(s.eye));
    }
    expect(lowest).toBeGreaterThanOrEqual(FLIGHT.eyeHeight - 1e-6);
  });

  it('lifts an eye that is under the ground onto it, and leaves one above alone', () => {
    const dir = latticeDir(2, 5, 300, 400), g = groundAt(W, dir);
    const under = dir.map((x) => x * (W.R + g - 10)), over = dir.map((x) => x * (W.R + g + 100));
    expect(clearance(clampToGround(W, under))).toBeCloseTo(FLIGHT.eyeHeight, 6);
    expect(clampToGround(W, over)).toBe(over);
  });

  it('looks along its heading and pitch, on the ground\'s own tangent', () => {
    const eye = dive(W, latticeDir(4, 0, 16, 16), 100, 100, 0).eye;
    const { up, north, east } = frameAt(eye);
    expect(Math.abs(up[0] * north[0] + up[1] * north[1] + up[2] * north[2])).toBeLessThan(1e-12);
    const level = view({ eye, heading: Math.PI / 2, pitch: 0 });
    expect(level.forward.map((x, a) => x - east[a]).every((d) => Math.abs(d) < 1e-12)).toBe(true);
    const down = view({ eye, heading: 0, pitch: -Math.PI / 2 + 1e-9 });
    expect(down.forward[0] * up[0] + down.forward[1] * up[1] + down.forward[2] * up[2]).toBeLessThan(-0.999);
  });

  it('dives from orbit to 2 m in equal shares of its height', () => {
    const dir = latticeDir(4, 3, 77, 200);
    const h = [0, 0.25, 0.5, 0.75, 1].map((t) => clearance(dive(W, dir, 4e6, 2, t).eye));
    expect(h[0]).toBeCloseTo(4e6, 3);
    expect(h[4]).toBeCloseTo(2, 6);
    for (let k = 1; k < 4; k++) expect(h[k] / h[k + 1]).toBeCloseTo(h[0] / h[1], 3);
  });
});
