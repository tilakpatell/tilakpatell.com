import { describe, expect, it } from 'vitest';
import { buildChunk } from './chunk.js';
import { nodeKey } from './cubeface.js';
import { N, groundAt, maxLevel, spacing } from './lattice.js';
import { C, MU, REACH, boxDistance, frustumPlanes, lensK, ranges, select } from './select.js';
import { testWorld } from './fixtures/world.js';

const inside = (planes, p) => planes.every(([a, b, c, d]) => a * p[0] + b * p[1] + c * p[2] + d >= 0);

describe('CDLOD selection', () => {
  it('sets each level\'s range from screen-space error, doubling a level coarser, never under the morph\'s floor', () => {
    const R = 6e6, top = maxLevel(R);
    const ultra = ranges({ R, K: lensK(2160, 60), tau: 1 }), low = ranges({ R, K: lensK(540, 60), tau: 4 });
    const floor = (2 * REACH * spacing(R, top)) / (2 * MU - 1);
    expect(ultra[0]).toBe(Infinity);
    for (let L = 2; L <= top; L++) expect(ultra[L - 1] / ultra[L]).toBeCloseTo(2, 12);
    expect(ultra[top]).toBeCloseTo(Math.max(floor, (C * spacing(R, top) * lensK(2160, 60)) / 1), 6);
    // Low coarsens no sooner than the floor lets it: the same lattice, fewer cells far off
    expect(low[top]).toBeCloseTo(floor, 6);
    expect(low[top]).toBeLessThanOrEqual(ultra[top]);
  });

  it('measures a lens in pixels a radian', () => {
    expect(lensK(1080, 90)).toBeCloseTo(540, 9);
  });

  it('keeps the four sides of the view, facing in', () => {
    const eye = [0, 0, 10], planes = frustumPlanes(eye, [0, 0, -1], [0, 1, 0], 60, 2);
    expect(inside(planes, [0, 0, 0])).toBe(true);
    expect(inside(planes, [0, 5, 0])).toBe(true); // tan 30° × 10 = 5.77 up
    expect(inside(planes, [0, 6, 0])).toBe(false);
    expect(inside(planes, [11, 0, 0])).toBe(true); // twice as wide
    expect(inside(planes, [12, 0, 0])).toBe(false);
    expect(inside(planes, [0, 0, 20])).toBe(false); // behind
  });

  it('measures the distance to a box', () => {
    expect(boxDistance([0, 0, 0], [1, 1, 1], [0.5, 0.5, 0.5])).toBe(0);
    expect(boxDistance([0, 0, 0], [1, 1, 1], [4, 5, 1])).toBe(5);
  });

  it('draws the planet whole from far off, finer under the eye, and the same twice', () => {
    const W = testWorld(5e3, 400, 0.03), built = new Map();
    const bounds = (f, L, i, j) => {
      const k = nodeKey(f, L, i, j);
      if (!built.has(k)) built.set(k, buildChunk(W, f, L, i, j));
      return built.get(k);
    };
    const r = ranges({ R: W.R, K: lensK(1080, 60), tau: 1 });
    const far = select({ eye: [0, 0, 1e9], R: W.R, ranges: r, bounds });
    expect(far.map((d) => d.level)).toEqual([0, 0, 0, 0, 0, 0]);
    const eye = [0, 0, W.R + groundAt(W, [0, 0, 1]) + 2];
    const near = select({ eye, R: W.R, ranges: r, bounds, horizon: W.R + W.hmin });
    expect(near.stretched).toBe(0);
    expect(Math.max(...near.map((d) => d.level))).toBe(maxLevel(W.R));
    // the horizon hides the far side: no chunk of the −Z face is drawn from over +Z
    expect(near.some((d) => d.face === 5)).toBe(false);
    expect(select({ eye, R: W.R, ranges: r, bounds, horizon: W.R + W.hmin })).toEqual(near);
    // a node whose children are not all built is drawn itself
    const partial = select({ eye, R: W.R, ranges: r, bounds: (f, L, i, j) => (L > 2 ? null : bounds(f, L, i, j)) });
    expect(Math.max(...partial.map((d) => d.level))).toBe(2);
    expect(N).toBe(32);
  });
});
