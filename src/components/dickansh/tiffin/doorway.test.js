import { describe, expect, it } from 'vitest';
import { CLOSE_RATE, OPEN_RATE, STOP_SPEED, aim, near, settle, step, untilShut } from './doorway';
import { follow } from '../pacing';

// the front's pair: its middle on the front wall (x 24), its normal into the hall (+x)
const front = { mid: [24, 78], normal: [1, 0], reach: 2.4, half: 1.2, oneWay: true };
// the swing door: in the wall between (x 33), its normal into the kitchen
const swing = { mid: [33, 85.1], normal: [1, 0], reach: 1.8, half: 0.8 };

describe('who is near a door', () => {
  it('finds the nearest within reach, and on which side', () => {
    expect(near(front, [[22.5, 78]])).toEqual({ d: 1.5, side: -1 });
    expect(near(front, [[30, 78], [25, 78.2]])?.side).toBe(1);
    expect(near(front, [[20, 78]])).toBeNull();
  });
  it('leaves out someone walking past along the wall', () => {
    expect(near(front, [[23.8, 75.9]])).toBeNull();
    expect(near(front, [[23.8, 76.9]])).not.toBeNull();
  });
});

describe('where a door wants to be', () => {
  it('the front pair opens inward from either side, and shuts with nobody near', () => {
    expect(aim(front, { open: 0, way: 0 }, [[22.6, 78]])).toBe(1);
    expect(aim(front, { open: 0, way: 0 }, [[25.4, 78]])).toBe(1);
    expect(aim(front, { open: 1, way: 1 }, [])).toBe(0);
  });
  it('the swing door opens away from whoever comes to it', () => {
    expect(aim(swing, { open: 0, way: 0 }, [[32, 85.1]])).toBe(1); // (from the hall: into the kitchen)
    expect(aim(swing, { open: 0, way: 0 }, [[34, 85.1]])).toBe(-1);
  });
  it('and keeps its way while they walk through it', () => {
    let s = { open: 0, way: 0 };
    for (let x = 31.5; x <= 34.5; x += 0.05) {
      const to = aim(swing, s, [[x, 85.1]]);
      if (x > 31.8 && x < 34.4) expect(to).toBe(1);
      s = step(s, to, 1 / 60);
    }
  });
});

describe('a door on the clock', () => {
  it('eases the same however the time is cut', () => {
    const a = step(step({ open: 0, way: 0 }, 1, 0.1), 1, 0.1);
    const b = step({ open: 0, way: 0 }, 1, 0.2);
    expect(a.open).toBeCloseTo(b.open, 10);
  });
  it('opens faster than it closes', () => {
    const opened = step({ open: 0, way: 0 }, 1, 0.2).open;
    const shut = 1 - step({ open: 1, way: 1 }, 0, 0.2).open;
    expect(opened).toBeGreaterThan(shut);
  });
  it('is there at once under reduced motion', () => {
    expect(step({ open: 0, way: 0 }, -1, 0.016, { reduced: true })).toEqual({ open: -1, way: -1 });
  });
  it('keeps its way while it swings shut', () => {
    expect(step({ open: -0.5, way: -1 }, 0, 0.05).way).toBe(-1);
  });
});

// (the leaves' last degrees: an ease alone creeps on for a second at less than a pixel a frame, and a
// stile a few pixels wide shimmers as it crawls across them)
describe('a door comes to its stop', () => {
  it('eases as before until the last of its swing, then keeps its pace to the stop', () => {
    const tail = STOP_SPEED / OPEN_RATE;
    expect(settle(1, OPEN_RATE, 0.2)).toBeCloseTo(follow(1, 0, OPEN_RATE, 0.2), 12);
    const g = settle(tail, OPEN_RATE, 0.05);
    expect(g).toBeCloseTo(tail - STOP_SPEED * 0.05, 12);
  });
  it('lands where one step of the whole time does, however the frames cut it', () => {
    for (const rate of [OPEN_RATE, CLOSE_RATE])
      for (const fps of [24, 30, 60, 144]) {
        let g = 1;
        let t = 0;
        while (t < 0.6 - 1e-9) {
          g = settle(g, rate, 1 / fps);
          t += 1 / fps;
        }
        expect(g, `${rate} at ${fps}`).toBeCloseTo(settle(1, rate, t), 9);
      }
  });
  it('is there, exactly, in a set time, and never past it', () => {
    for (const rate of [OPEN_RATE, CLOSE_RATE]) {
      const t = untilShut(1, rate);
      expect(settle(1, rate, t)).toBe(0);
      expect(settle(1, rate, t * 0.99)).toBeGreaterThan(0);
      expect(settle(1, rate, t + 5)).toBe(0);
    }
    expect(untilShut(1, OPEN_RATE)).toBeLessThan(0.6);
    expect(untilShut(1, CLOSE_RATE)).toBeLessThan(1.1);
  });
  it('never moves without time, and never goes back', () => {
    expect(settle(0.3, OPEN_RATE, 0)).toBeCloseTo(0.3, 12);
    let g = 1;
    for (let k = 0; k < 100; k++) {
      const next = settle(g, CLOSE_RATE, 1 / 60);
      expect(next).toBeLessThanOrEqual(g);
      expect(next).toBeGreaterThanOrEqual(0);
      g = next;
    }
  });
  it('stands still at rest: the leaves at their stop the frame after they reach it', () => {
    let s = { open: 0, way: 0 };
    const seen = [];
    for (let k = 0; k < 60; k++) seen.push((s = step(s, 1, 1 / 60)).open);
    const at = seen.indexOf(1);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(36);
    expect(seen.slice(at).every((x) => x === 1)).toBe(true);
  });
});
