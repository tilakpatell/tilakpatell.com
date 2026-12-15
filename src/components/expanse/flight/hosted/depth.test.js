import { describe, expect, it } from 'vitest';
import { FALL, hostedDepth } from './depth';
import { dropAt } from './frame';

describe('a hosted planet’s leaves in the depth alone', () => {
  it('writes depth and no colour, at the planet’s radius', () => {
    const m = hostedDepth(3.1e6);
    expect(m.colorWrite).toBe(false);
    expect(m.depthWrite).toBe(true);
    expect(m.depthTest).toBe(true);
    expect(m.uniforms.uRadius.value).toBe(3.1e6);
    expect(m.vertexShader).toContain(FALL);
  });

  it('puts a vertex down by the sphere’s fall at its distance from the eye, as the frame does', () => {
    // (the GLSL's sum, in JS: R (1 − cos(d / R)))
    const fall = (dx, dz, R) => R * (1 - Math.cos(Math.hypot(dx, dz) / R));
    for (const [dx, dz] of [[0, 0], [300, -400], [12000, 9000]]) expect(fall(dx, dz, 3.1e6)).toBeCloseTo(dropAt(dx, dz, 3.1e6), 9);
  });
});
