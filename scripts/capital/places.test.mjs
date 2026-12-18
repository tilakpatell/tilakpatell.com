import { describe, expect, it } from 'vitest';
import { blockedShare, CLEAR, fieldOf, findPlace, footprintRise, LEVEL, near, rayHit, topAt } from './places.mjs';

// a deck at y = 0 from x −50 to 50 and z −50 to 50, a step up to y = 3 for x > 20, and a wall 20 high along x = −10
// for z from −5 to 5
function quad(a, b, c, d, V, T) {
  const i = V.length;
  V.push(a, b, c, d);
  T.push([i, i + 1, i + 2], [i, i + 2, i + 3]);
}
function deck() {
  const V = [], T = [];
  quad([-50, 0, -50], [-50, 0, 50], [20, 0, 50], [20, 0, -50], V, T);
  quad([20, 3, -50], [20, 3, 50], [50, 3, 50], [50, 3, -50], V, T);
  quad([-10, 0, -5], [-10, 20, -5], [-10, 20, 5], [-10, 0, 5], V, T);
  return { V, T };
}

describe('the places a gun can stand', () => {
  it('meets a triangle along a ray, and nothing past its reach', () => {
    const m = deck();
    expect(rayHit(m, [0, 10, 0], [0, -1, 0], 100)).toBeCloseTo(10, 9);
    expect(rayHit(m, [0, 10, 0], [0, -1, 0], 5)).toBeNull();
    expect(rayHit(m, [0, 5, 0], [-1, 0, 0], 100)).toBeCloseTo(10, 9);
    expect(rayHit(m, [0, 5, 0], [1, 0, 0], 100)).toBeNull();
    expect(topAt(m, 30, 0)).toBe(3);
    expect(topAt(m, 60, 0)).toBeNull();
  });

  it('measures how far the plating rises under a footprint, as a share of its width', () => {
    const m = deck();
    expect(footprintRise(m, [0, 0, 0], 10)).toBe(0);
    // across the step at x = 20: 3 m in a 10 m base
    expect(footprintRise(m, [20, 0, 0], 10)).toBeCloseTo(0.3, 9);
    expect(footprintRise(m, [0, 0, 0], 10)).toBeLessThanOrEqual(LEVEL);
  });

  it('gives a heavy or ion gun its own beam and a point-defence gun the whole turn', () => {
    expect(fieldOf('heavy', [5, 0, 0]).yaw).toEqual([0, Math.PI]);
    expect(fieldOf('heavy', [-5, 0, 0]).yaw).toEqual([Math.PI, 2 * Math.PI]);
    expect(fieldOf('ion', [0, 0, 0]).yaw).toEqual([0, 2 * Math.PI]);
    expect(fieldOf('defence', [5, 0, 0]).yaw).toEqual([0, 2 * Math.PI]);
  });

  it('counts the share of a gun’s field the hull blocks within its reach', () => {
    const m = deck();
    // in the open: nothing
    expect(blockedShare(m, [10, 0, 0], 4, fieldOf('defence', [10, 0, 0]))).toBe(0);
    // right beside the wall, the whole turn: the side toward the wall is blocked
    const by = blockedShare(m, [-8, 0, 0], 4, fieldOf('defence', [-8, 0, 0]));
    expect(by).toBeGreaterThan(CLEAR);
    expect(by).toBeLessThan(0.6);
    // a starboard gun beside it faces away from the wall: clear
    expect(blockedShare(m, [-8, 0, 0], 4, { yaw: [0, Math.PI], up: fieldOf('heavy', [1, 0, 0]).up })).toBe(0);
  });

  it('finds the nearest place to a wanted spot that is level and clear', () => {
    const m = deck();
    const at = findPlace(m, [-8, 0, 0], 4, (p) => fieldOf('defence', p), 30);
    expect(at).not.toBeNull();
    expect(footprintRise(m, at, 4)).toBeLessThanOrEqual(LEVEL);
    expect(blockedShare(m, at, 4, fieldOf('defence', at))).toBeLessThanOrEqual(CLEAR);
    expect(Math.hypot(at[0] + 8, at[2])).toBeLessThan(15);
    // and none where nothing within reach will do
    expect(findPlace(m, [-8, 0, 0], 4, (p) => fieldOf('defence', p), 1)).toBeNull();
  });

  it('keeps only the triangles near a point, so a ship of a million is measured quickly', () => {
    const m = near(deck(), [0, 0, 0], 12);
    expect(m.T.length).toBeLessThan(deck().T.length + 1);
    expect(rayHit(m, [0, 5, 0], [-1, 0, 0], 100)).toBeCloseTo(10, 9);
  });
});
