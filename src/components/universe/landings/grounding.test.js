import { describe, expect, it } from 'vitest';
import { SHADE, SPOT, shadeReach, snapTo, spotOf, texel } from './grounding';

describe('the shadow box round whoever walks', () => {
  it('takes in more ground the higher the level, and high’s for a level it does not know', () => {
    expect(shadeReach('low')).toBeLessThan(shadeReach('mid'));
    expect(shadeReach('mid')).toBeLessThan(shadeReach('high'));
    expect(shadeReach('high')).toBeLessThan(shadeReach('ultra'));
    expect(shadeReach('nope')).toBe(SHADE.reach.high);
  });
  it('gives a texel under three centimetres at each level’s own map', () => {
    // (the space light's plan: 1024 at mid, 2048 at high and ultra; 512 where low has one)
    expect(texel('mid', 1024)).toBeLessThan(0.03);
    expect(texel('high', 2048)).toBeLessThan(0.03);
    expect(texel('ultra', 2048)).toBeLessThan(0.03);
    expect(texel('low', 512)).toBeLessThan(0.035);
  });
});

describe('the spot under a figure', () => {
  it('is the whole of the contact without a shadow map: wider and darker than under one', () => {
    const bare = spotOf(false, 1.8);
    const mapped = spotOf(true, 1.8);
    expect(bare.size).toBeGreaterThan(mapped.size);
    expect(bare.dark).toBeGreaterThan(mapped.dark);
  });
  it('is about a figure’s footprint under a shadow map, not a disc round them', () => {
    expect(spotOf(true, 1.8).size).toBeCloseTo(SPOT.mapped.wide * 1.8, 9);
    expect(spotOf(true, 1.8).size).toBeLessThan(0.7);
  });
  it('shrinks and pales as they leave the ground, and is gone SPOT.gone up', () => {
    const on = spotOf(false, 1.8, 0);
    const up = spotOf(false, 1.8, 0.75);
    expect(up.size).toBeLessThan(on.size);
    expect(up.dark).toBeCloseTo(on.dark / 2, 9);
    expect(spotOf(false, 1.8, SPOT.gone).dark).toBe(0);
    expect(spotOf(false, 1.8, 9).dark).toBe(0);
    expect(spotOf(false, 1.8, 9).size).toBeGreaterThan(0);
  });
  it('is never under the ground’s side of things: a figure below it counts as on it', () => {
    expect(spotOf(true, 1.8, -1)).toEqual(spotOf(true, 1.8, 0));
  });
});

describe('the shadow box held to whole texels', () => {
  // a shadow camera's axes, turned any way: x and y at right angles, z their normal
  const X = [0.6, 0, 0.8];
  const Y = [0, 1, 0];
  const Z = [0.8, 0, -0.6];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const T = 0.0125;
  it('puts the point on a whole number of texels along both of the camera’s axes', () => {
    const q = snapTo([1.2345, -0.777, 3.3331], X, Y, T, []);
    expect(dot(q, X) / T).toBeCloseTo(Math.round(dot(q, X) / T), 6);
    expect(dot(q, Y) / T).toBeCloseTo(Math.round(dot(q, Y) / T), 6);
  });
  it('moves it no more than half a texel either way, and not at all along the light', () => {
    const p = [1.2345, -0.777, 3.3331];
    const q = snapTo(p, X, Y, T, []);
    expect(Math.abs(dot(q, X) - dot(p, X))).toBeLessThanOrEqual(T / 2 + 1e-12);
    expect(Math.abs(dot(q, Y) - dot(p, Y))).toBeLessThanOrEqual(T / 2 + 1e-12);
    expect(dot(q, Z)).toBeCloseTo(dot(p, Z), 9);
  });
  it('steps by whole texels as the walker goes: the ground keeps its texel', () => {
    // a slow walk along x, a twentieth of a texel a frame: the snapped point holds, then jumps one texel
    const steps = new Set();
    let last = null;
    for (let i = 0; i < 200; i++) {
      const p = [X[0] * i * T * 0.05, 0, X[2] * i * T * 0.05];
      const at = dot(snapTo(p, X, Y, T, []), X);
      if (last !== null) steps.add(Math.round((at - last) / T));
      last = at;
    }
    expect([...steps].sort()).toEqual([0, 1]);
  });
  it('is where it was once it is on the grid, and may write over the point it was given', () => {
    const q = snapTo([1.2345, -0.777, 3.3331], X, Y, T, []);
    const again = snapTo(q, X, Y, T);
    expect(again).toBe(q);
    expect(dot(again, X)).toBeCloseTo(dot(q, X), 12);
  });
  it('leaves the point be without a texel to hold it to', () => {
    expect(snapTo([1, 2, 3], X, Y, 0, [])).toEqual([1, 2, 3]);
    expect(snapTo([1, 2, 3], X, Y, NaN, [])).toEqual([1, 2, 3]);
  });
});
