import { describe, expect, it } from 'vitest';
import { makeGround } from './ground';
import { gridHeight } from './patch';
import { registry } from '../zones/index';

describe('the ground made once a visit', () => {
  it('is Astra’s patch carved by the zones and painted', () => {
    const { grid, splat, far, farSplat } = makeGround({ step: 48, masks: registry.masksOf(), registry });
    expect(splat).toHaveLength(grid.n * grid.n * 4);
    expect(farSplat).toHaveLength(far.n * far.n * 4);
    expect(gridHeight(grid, 0, 0)).toBeCloseTo(0, 3);
    expect(gridHeight(grid, 48, 0)).toBeCloseTo(0, 3);
  });
});
