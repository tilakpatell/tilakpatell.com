import { describe, expect, it } from 'vitest';
import { aim, near, step } from './doorway';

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
