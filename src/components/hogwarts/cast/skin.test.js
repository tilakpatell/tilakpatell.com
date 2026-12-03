import { describe, expect, it } from 'vitest';
import { even } from './skin';

// a strip of cloth along x, `n` squares long, two triangles a square
const strip = (n) => {
  const position = [];
  const index = [];
  for (let i = 0; i <= n; i++) position.push(i, 0, 0, i, 1, 0);
  for (let i = 0; i < n; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  return { position, index };
};
// every vertex on one bone: `bone(i)` for the i-th pair along the strip
const bound = (n, bone) => {
  const joints = new Uint8Array((n + 1) * 2 * 4);
  const weights = new Float32Array((n + 1) * 2 * 4);
  for (let i = 0; i <= n; i++)
    for (const v of [i * 2, i * 2 + 1]) {
      joints[v * 4] = bone(i);
      weights[v * 4] = 1;
    }
  return { joints, weights };
};
const on = (joints, weights, v, bone) => [0, 1, 2, 3].reduce((s, k) => s + (joints[v * 4 + k] === bone ? weights[v * 4 + k] : 0), 0);

describe('a figure’s skin with its cliffs worn down', () => {
  it('leaves skin that is already even alone', () => {
    const { position, index } = strip(6);
    const { joints, weights } = bound(6, () => 2);
    const before = [...weights];
    expect(even(position, index, joints, weights, { bones: 4 })).toBe(0);
    expect([...weights]).toEqual(before);
  });
  it('wears a cliff between two bones into a slope no edge of which jumps past the step', () => {
    const n = 12;
    const { position, index } = strip(n);
    const { joints, weights } = bound(n, (i) => (i < 6 ? 0 : 1));
    expect(even(position, index, joints, weights, { bones: 3, step: 0.3 })).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) expect(Math.abs(on(joints, weights, i * 2, 0) - on(joints, weights, (i + 1) * 2, 0))).toBeLessThanOrEqual(0.3 + 1e-6);
    // (the ends are still their own bone’s, and every vertex’s weights still sum to one)
    expect(on(joints, weights, 0, 0)).toBeGreaterThan(0.9);
    expect(on(joints, weights, n * 2, 1)).toBeGreaterThan(0.9);
    for (let v = 0; v < (n + 1) * 2; v++) expect(weights[v * 4] + weights[v * 4 + 1] + weights[v * 4 + 2] + weights[v * 4 + 3]).toBeCloseTo(1, 5);
  });
  it('gives the two vertices of a seam the same four', () => {
    // two squares that meet at x = 1, the meeting pair of vertices doubled as a uv seam doubles them
    const position = [0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 2, 0, 0, 2, 1, 0];
    const index = [0, 2, 1, 1, 2, 3, 4, 6, 5, 5, 6, 7];
    const joints = new Uint8Array(32);
    const weights = new Float32Array(32);
    [0, 0, 0, 0, 0, 0, 1, 1].forEach((b, v) => {
      joints[v * 4] = b;
      weights[v * 4] = 1;
    });
    even(position, index, joints, weights, { bones: 2, step: 0.3 });
    expect(on(joints, weights, 2, 1)).toBeGreaterThan(0);
    expect(on(joints, weights, 2, 1)).toBeCloseTo(on(joints, weights, 4, 1), 6);
    expect(on(joints, weights, 3, 0)).toBeCloseTo(on(joints, weights, 5, 0), 6);
  });
});
