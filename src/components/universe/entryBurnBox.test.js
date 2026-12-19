import { describe, expect, it } from 'vitest';
import { BURN, burnCube, burnFit, cubeAt } from './entryBurnBox';

const meta = {
  ship: 'xwing',
  size: 128,
  segments: 2,
  metres: 13.4,
  hull: [-6.7, 6.7],
  box: { x: [-10.72, 10.72], y: [-6.7, 6.7], z: [-11.39, 46.23] },
};

describe('the burn’s cube for a level', () => {
  it('is the finest on Ultra and High, a smaller cut of the same bake below', () => {
    expect(burnCube('ultra')).toBe(128);
    expect(burnCube('high')).toBe(128);
    expect(burnCube('mid')).toBe(64);
    expect(burnCube('low')).toBe(64);
  });

  it('is never left out on any level', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) expect(burnCube(level)).toBeGreaterThan(0);
    expect(BURN.steps.low).toBeGreaterThan(0);
  });
});

describe('the baked box fitted to the hull as it is drawn', () => {
  it('scales the box by the hull’s own length, its middle on the hull’s middle', () => {
    // (the hull drawn 0.26 map units long, where it was baked 13.4 m)
    const fit = burnFit(meta, 0.26);
    const k = 0.26 / 13.4;
    expect(fit.scale).toBeCloseTo(k);
    // the box runs from ahead of the nose to the wake's end, down the flow, about the hull's middle
    expect(fit.min[2]).toBeCloseTo(-11.39 * k);
    expect(fit.max[2]).toBeCloseTo(46.23 * k);
    expect(fit.min[0]).toBeCloseTo(-10.72 * k);
  });

  it('puts the hull’s middle where the bake had it, a hull baked off its box’s middle', () => {
    const fit = burnFit({ ...meta, hull: [-6.0, 7.4] }, 0.26);
    const k = 0.26 / 13.4;
    // (the live middle is the hull's: the box is moved by the bake's own offset of it)
    expect(fit.min[2]).toBeCloseTo((-11.39 - 0.7) * k);
  });
});

describe('a point of the box in the stacked cube', () => {
  it('keeps x, puts the run down the flow in y and the segment in z', () => {
    // the front half of the box is segment 0, the back half segment 1
    expect(cubeAt([0.25, 0.5, 0.25], 128, 2)).toEqual([0.25, 0.5, 0.25]);
    expect(cubeAt([0.25, 0.5, 0.75], 128, 2)).toEqual([0.25, 0.5, 0.75]);
  });

  it('never reads across a segment’s edge', () => {
    const [, y, z] = cubeAt([0.5, 0.0, 0.4999], 128, 2);
    // (y: the run's end held half a texel in; z: the block's own first row, not the one below)
    expect(y).toBeLessThan(1);
    expect(y).toBeGreaterThan(1 - 1 / 128);
    expect(z).toBeGreaterThanOrEqual(0.5 / 128);
    expect(z).toBeLessThan(0.5);
  });
});
