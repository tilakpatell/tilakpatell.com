import { describe, expect, it } from 'vitest';
import { BAR, label, sheetSize } from './model-compare.mjs';

describe('a comparison sheet', () => {
  it('labels a row with its triangles, its size and its weight', () => {
    expect(label('old: a.glb', { tris: 3150, size: [0.5, 1.09, 0.4] }, 83820)).toBe('old: a.glb · 3,150 triangles · 0.50 × 1.09 × 0.40 m · 82 KB');
  });
  it('leaves out what it was not given', () => {
    expect(label('new: b.glb')).toBe('new: b.glb');
  });
  it('is two rows of views, a bar under each', () => {
    expect(sheetSize(5, 480, 480)).toEqual({ width: 2400, height: 2 * (480 + BAR) });
  });
});
