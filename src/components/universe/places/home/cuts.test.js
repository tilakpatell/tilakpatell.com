import { describe, expect, it } from 'vitest';
import { cutAt } from './cuts';

describe('a keepsake’s file at each level', () => {
  it('is the model itself on high and ultra', () => {
    expect(cutAt('/models/hogwarts/hall/sorting-hat.glb', 'ultra')).toBe('/models/hogwarts/hall/sorting-hat.glb');
    expect(cutAt('/models/hogwarts/hall/sorting-hat.glb', 'high')).toBe('/models/hogwarts/hall/sorting-hat.glb');
    expect(cutAt('/models/hogwarts/hall/sorting-hat.glb')).toBe('/models/hogwarts/hall/sorting-hat.glb');
  });
  it('is its lighter cut on mid and low', () => {
    expect(cutAt('/models/hogwarts/props/owl.glb', 'mid')).toBe('/models/hogwarts/props/owl.lo.glb');
    expect(cutAt('/models/cybertron/matrix.glb', 'low')).toBe('/models/cybertron/matrix.lo.glb');
  });
  it('leaves a file that is already a cut as it is', () => {
    expect(cutAt('/models/hogwarts/props/owl.lo.glb', 'low')).toBe('/models/hogwarts/props/owl.lo.glb');
    expect(cutAt('/models/universe/home/bayhq.glb', 'ultra')).toBe('/models/universe/home/bayhq.glb');
  });
});
