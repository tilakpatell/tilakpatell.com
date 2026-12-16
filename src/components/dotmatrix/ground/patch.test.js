import { describe, expect, it } from 'vitest';
import { ANCHOR, FAR, FAR_STEP, PATCH, SINK, STEP, WORLD, directionAt, farGrid, gridHeight, rawHeight, sampleGrid } from './patch';

describe('the patch of Astra the gaming world stands on', () => {
  it('is pinned to one world and one place on it', () => {
    expect(WORLD).toBe('u1:mw:0:2');
    expect(Math.hypot(...ANCHOR)).toBeCloseTo(1, 9);
    expect(PATCH).toBe(3072);
    expect(STEP).toBe(12);
  });

  it('puts the origin at the anchor and at height 0', () => {
    const d = directionAt(0, 0);
    ANCHOR.forEach((v, i) => expect(d[i]).toBeCloseTo(v, 12));
    expect(rawHeight(0, 0)).toBeCloseTo(0, 6);
  });

  it('is the same ground every run, with relief a walker can play on', () => {
    expect(rawHeight(600, -400)).toBe(rawHeight(600, -400));
    const hs = [];
    for (let x = -1536; x <= 1536; x += 512) for (let z = -1536; z <= 1536; z += 512) hs.push(rawHeight(x, z));
    const span = Math.max(...hs) - Math.min(...hs);
    expect(span).toBeGreaterThan(40);
    expect(span).toBeLessThan(400);
  });

  it('moves smoothly: a metre east is under a metre up or down', () => {
    for (let x = -1000; x <= 1000; x += 250) expect(Math.abs(rawHeight(x + 1, 300) - rawHeight(x, 300))).toBeLessThan(1);
  });

  it('samples a grid the walker and the drawing read, close to Astra between its points', () => {
    const grid = sampleGrid({ step: 96 });
    expect(grid.n).toBe(PATCH / 96 + 1);
    expect(grid.heights).toHaveLength(grid.n * grid.n);
    expect(gridHeight(grid, 0, 0)).toBeCloseTo(0, 6);
    for (const [x, z] of [[130, -70], [-900, 410], [1200, 1200]]) expect(Math.abs(gridHeight(grid, x, z) - rawHeight(x, z))).toBeLessThan(2);
  });

  it('holds its edge past the patch', () => {
    const grid = sampleGrid({ step: 512 });
    expect(gridHeight(grid, 5000, 0)).toBe(gridHeight(grid, 1536, 0));
  });

  it('rings the patch with Astra’s ground to the horizon, under the patch and meeting it at its edge', () => {
    const height = (x, z) => x * 0.01 + z * 0.02;
    const far = farGrid({ height });
    expect(far.n).toBe(FAR / FAR_STEP + 1);
    expect(gridHeight(far, 0, 0)).toBeCloseTo(-SINK, 5);
    expect(gridHeight(far, PATCH / 2, 0)).toBeCloseTo(height(PATCH / 2, 0), 5);
    expect(gridHeight(far, 4000, -3000)).toBeCloseTo(height(4000, -3000), 4);
  });
});
