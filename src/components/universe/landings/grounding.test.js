import { describe, expect, it } from 'vitest';
import { SHADE, SPOT, shadeReach, spotOf, texel } from './grounding';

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
