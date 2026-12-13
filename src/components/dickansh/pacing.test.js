import { describe, expect, it } from 'vitest';
import { chase, chasePose, follow, frameTime, share, slices, walked } from './pacing';
import { PACE, stride } from './walk';

// a path stepped at `fps` for `seconds`, a long frame of `drop` seconds dropped in at its middle
const path = (fps, seconds, step, drop = 0) => {
  let x = 0;
  let t = 0;
  const half = seconds / 2;
  while (t < seconds - 1e-9) {
    const dt = drop && t >= half && t < half + 1e-9 + 1 / fps ? drop : Math.min(1 / fps, seconds - t);
    x = step(x, dt, t);
    t += dt;
  }
  return x;
};

describe('follow', () => {
  it('lands where one long frame does, however the time is cut', () => {
    const one = follow(0, 10, 3, 0.5);
    expect(follow(follow(0, 10, 3, 0.2), 10, 3, 0.3)).toBeCloseTo(one, 12);
  });
  it('eases the same path at 30, 60 and 144 frames a second, and with a long frame dropped in', () => {
    const at = (fps, drop) => path(fps, 2, (x, dt) => follow(x, 5, 4, dt), drop);
    const ref = at(60);
    for (const fps of [30, 144]) expect(at(fps)).toBeCloseTo(ref, 9);
    expect(path(60, 2, (x, dt) => follow(x, 5, 4, dt), 0.2)).toBeCloseTo(ref, 9);
  });
  it('is what the old step did wrong: a fixed share a frame eases faster on a faster screen', () => {
    const old = (fps) => path(fps, 0.5, (x) => x + (5 - x) * 0.1);
    expect(Math.abs(old(144) - old(30))).toBeGreaterThan(1);
  });
  it('stays between where it was and where it goes, and never overshoots', () => {
    for (const dt of [0, 0.01, 0.1, 1, 100]) {
      const x = follow(2, 7, 3, dt);
      expect(x).toBeGreaterThanOrEqual(2);
      expect(x).toBeLessThanOrEqual(7);
    }
    expect(follow(2, 7, 3, -1)).toBe(2);
  });
  it('shares the way as follow goes it', () => {
    expect(2 + (7 - 2) * share(3, 0.2)).toBeCloseTo(follow(2, 7, 3, 0.2), 12);
    expect(share(3, 0)).toBe(0);
  });
});

describe('frameTime', () => {
  it('is the time since the last frame, in seconds', () => {
    expect(frameTime(1100, 1000, 0.016)).toBeCloseTo(0.1);
    expect(frameTime(1600, 1000, 0.05)).toBeCloseTo(0.6); // (software GL's 1.6 a second, walked whole)
  });
  it('takes the fallback with no last frame, the clock gone back, or a pause', () => {
    expect(frameTime(1000, 0, 0.016)).toBe(0.016);
    expect(frameTime(900, 1000, 0.016)).toBe(0.016);
    expect(frameTime(5000, 1000, 0.05)).toBe(0.05);
  });
  it('holds to its cap', () => {
    expect(frameTime(1900, 1000, 0.05, { cap: 0.25, pause: 2 })).toBe(0.25);
  });
});

describe('slices', () => {
  it('cuts a frame into equal slices no longer than the step that add to it', () => {
    for (const dt of [0.001, 0.05, 0.051, 0.2, 0.61, 1]) {
      const [n, size] = slices(dt, 0.05);
      expect(size).toBeLessThanOrEqual(0.05 + 1e-12);
      expect(n * size).toBeCloseTo(dt, 12);
      expect(n).toBe(Math.ceil(dt / 0.05 - 1e-9));
    }
  });
  it('is none for no time', () => {
    expect(slices(0, 0.05)).toEqual([0, 0]);
    expect(slices(-1, 0.05)).toEqual([0, 0]);
  });
});

describe('walked', () => {
  const open = { floor: 30, solids: [] };
  const from = { x: 0, z: 0, yaw: 0, y: 0, vy: 0, speed: 0, side: 0 };
  const go = (dt, seconds) => {
    let h = from;
    for (let t = 0; t < seconds - 1e-9; t += dt) h = walked(h, dt, 0.05, (was, s) => stride(was, { move: 1, turn: 0.3 }, s, open));
    return h;
  };
  it('walks the island’s floor as far, on the same curve, at 1.6 frames a second as at 60 (it dropped all but 50 ms of each)', () => {
    const fast = go(1 / 60, 3);
    for (const dt of [1 / 30, 1 / 144, 0.25, 0.6]) {
      const slow = go(dt, 3);
      expect(Math.hypot(slow.x - fast.x, slow.z - fast.z), `${dt}`).toBeLessThan(0.05 * PACE.walk);
    }
  });
  it('stands still for no time', () => {
    expect(walked(from, 0, 0.05, (h, s) => stride(h, { move: 1 }, s, open))).toEqual(from);
  });
});

describe('chase', () => {
  // a target at 2 m/s from 0, chased at 6 a second: one step of a whole frame against many small
  const run = (dts) => {
    let x = -1;
    let t = 0;
    for (const dt of dts) {
      x = chase(x, 2 * t, 2 * (t + dt), 6, dt);
      t += dt;
    }
    return x;
  };
  it('lands where one long step does, however the time is cut (a steady target)', () => {
    const one = run([0.6]);
    expect(run([0.1, 0.25, 0.25])).toBeCloseTo(one, 12);
    expect(run(Array(144).fill(0.6 / 144))).toBeCloseTo(one, 9);
  });
  it('is follow for a target standing still, and no move for no time', () => {
    expect(chase(1, 4, 4, 3, 0.2)).toBeCloseTo(follow(1, 4, 3, 0.2), 12);
    expect(chase(1, 4, 9, 3, 0)).toBe(1);
  });
  it('holds the same lag behind a steady walker at uneven frames, where follow’s wobbles', () => {
    const lagAt = (step) => {
      let x = 0;
      let t = 0;
      const lags = [];
      for (let i = 0; i < 400; i++) {
        const dt = [0.0125, 0.022, 0.0167, 0.013, 0.021][i % 5];
        x = step(x, 1.4 * t, 1.4 * (t + dt), dt);
        t += dt;
        if (t > 4) lags.push(1.4 * t - x);
      }
      return Math.max(...lags) - Math.min(...lags);
    };
    expect(lagAt((x, a, b, dt) => chase(x, a, b, 9, dt))).toBeLessThan(1e-9);
    expect(lagAt((x, a, b, dt) => follow(x, b, 9, dt))).toBeGreaterThan(1e-4); // (half a millimetre, at 1.4 m/s: the wobble)
  });
  it('chases a view, its up kept a unit, or takes it whole with motion turned down', () => {
    const want = { pos: [1, 2, 3], look: [0, 0, 0], up: [0, 2, 0] };
    expect(chasePose(null, null, want, 0.1, 9).up).toEqual([0, 1, 0]);
    expect(chasePose({ pos: [0, 0, 0], look: [0, 0, 0], up: [0, 1, 0] }, want, want, 0.1, 9, true).pos).toEqual([1, 2, 3]);
    const v = chasePose({ pos: [0, 0, 0], look: [0, 0, 0], up: [1, 0, 0] }, { pos: [0, 0, 0], look: [0, 0, 0], up: [1, 0, 0] }, want, 0.1, 9);
    expect(Math.hypot(...v.up)).toBeCloseTo(1, 12);
    expect(v.pos[0]).toBeGreaterThan(0);
    expect(v.pos[0]).toBeLessThan(1);
  });
});
