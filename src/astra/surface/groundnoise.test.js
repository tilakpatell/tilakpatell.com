import { describe, expect, it } from 'vitest';
import { PERIOD, gradient, groundNoiseGLSL } from './groundnoise.js';

describe('the ground’s gradient noise', () => {
  it('is zero on its lattice, about −1..1 between, and the same at the same place', () => {
    expect(gradient([0, 0, 0], 512)).toBe(0);
    expect(gradient([8, 16, 24], 512)).toBe(0);
    for (let i = 0; i < 2000; i += 1) {
      const p = [i * 0.731, i * 0.117, i * 1.913], v = gradient(p, 512);
      expect(Math.abs(v)).toBeLessThan(1.1);
      expect(gradient(p, 512)).toBe(v);
    }
  });
  it('repeats at the period, every lattice being a whole number of cells to it', () => {
    for (const cells of [64, 512, 1600, 5120]) expect(gradient([3.3 + PERIOD, 1.7, 9.1 - PERIOD], cells)).toBeCloseTo(gradient([3.3, 1.7, 9.1], cells), 6);
  });
  it('has its GLSL twin', () => {
    expect(groundNoiseGLSL).toContain('float gnGradient(vec3 p,int cells)');
  });
});
