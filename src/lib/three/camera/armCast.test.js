import { describe, expect, it } from 'vitest';
import { ARM_CAST, castCluster, clampHeight } from './armCast';

// a box room [-w/2, w/2] wide in x and 20 m long in z: solid outside it
const room = (w) => (x, _y, z) => Math.abs(x) > w / 2 || Math.abs(z) > 10;

describe('the arm’s cluster cast', () => {
  it('finds the wall straight behind to within a few millimetres', () => {
    const hit = castCluster(room(4), [0, 1.6, 0], [1, 0, 0], 3);
    // (the wall at x 2; the corner rays meet it at the same plane)
    expect(hit).toBeGreaterThan(2 - 0.01);
    expect(hit).toBeLessThanOrEqual(2);
  });

  it('pulls in for a 2.30 m-wide room where a 2.15 m arm would pass through the wall', () => {
    const hit = castCluster(room(2.3), [0, 1.6, 0], [1, 0, 0], 2.15 + 0.12);
    expect(hit).toBeCloseTo(1.15, 1);
    expect(hit).toBeLessThan(2.15);
  });

  it('holds the camera off a corner the middle ray slips past', () => {
    // a post 0.1 m to the side of the arm's line: the middle ray misses it, a corner ray does not
    const post = (x, _y, z) => x > 1 && x < 1.3 && z > 0.05 && z < 0.2;
    expect(castCluster(post, [0, 1.6, 0], [1, 0, 0], 3, { radius: 0 })).toBeNull();
    const hit = castCluster(post, [0, 1.6, 0], [1, 0, 0], 3);
    expect(hit).toBeGreaterThan(0.95);
    expect(hit).toBeLessThanOrEqual(1);
  });

  it('says nothing where nothing is in reach', () => {
    expect(castCluster(room(20), [0, 1.6, 0], [0, 0, -1], 2)).toBeNull();
    expect(castCluster(() => false, [0, 0, 0], [1, 0, 0], 5)).toBeNull();
  });

  it('passes over a corner ray that starts inside the wall, and stops at 0 when the pivot is inside', () => {
    // (the walker against the wall at x 2: the corner ray toward it starts in it)
    const hit = castCluster(room(4), [1.95, 1.6, 0], [0, 0, 1], 3);
    expect(hit).toBeNull();
    expect(castCluster(room(4), [3, 1.6, 0], [1, 0, 0], 3)).toBe(0);
  });

  it('takes an arm straight up or down', () => {
    const ceiling = (_x, y) => y > 3;
    expect(castCluster(ceiling, [0, 1.6, 0], [0, 1, 0], 3)).toBeCloseTo(1.4, 1);
  });

  it('refuses what is not a cast', () => {
    expect(castCluster(null, [0, 0, 0], [1, 0, 0], 2)).toBeNull();
    expect(castCluster(room(4), [0, 0, 0], [1, 0, 0], 0)).toBeNull();
  });
});

describe('the camera kept off the floor and the ceiling', () => {
  it('keeps its margins', () => {
    expect(clampHeight(0.05, 0, 3)).toBeCloseTo(ARM_CAST.under);
    expect(clampHeight(2.95, 0, 3)).toBeCloseTo(3 - ARM_CAST.over);
    expect(clampHeight(1.5, 0, 3)).toBe(1.5);
    // (a step down: the pit's floor is the floor there)
    expect(clampHeight(-1, -0.9, 4)).toBeCloseTo(-0.9 + ARM_CAST.under);
  });
  it('leaves the floor’s margin where a ceiling is lower than both', () => {
    expect(clampHeight(1, 0, 0.2)).toBeCloseTo(ARM_CAST.under);
  });
  it('lets a side with no number go', () => {
    expect(clampHeight(9, 0, null)).toBe(9);
    expect(clampHeight(-9, undefined, 3)).toBe(-9);
  });
});
