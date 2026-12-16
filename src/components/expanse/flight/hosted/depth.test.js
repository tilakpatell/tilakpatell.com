import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FALL, KEPT, hostedDepth, hostedShade, shadeShader } from './depth';
import { dropAt } from './frame';

describe('a hosted planet’s leaves in the depth alone', () => {
  it('writes depth and no colour, at the planet’s radius', () => {
    const m = hostedDepth(3.1e6);
    expect(m.colorWrite).toBe(false);
    expect(m.depthWrite).toBe(true);
    expect(m.depthTest).toBe(true);
    expect(m.isMeshBasicMaterial).toBe(true);
    expect(m.userData.radius).toBe(3.1e6);
    const shader = shadeShader({ uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }, 3.1e6, { kept: false });
    expect(shader.uniforms.uRadius.value).toBe(3.1e6);
    expect(shader.vertexShader).toContain(FALL);
    expect(shader.fragmentShader).toBe(THREE.ShaderLib.basic.fragmentShader);
  });

  it('puts a vertex down by the sphere’s fall at its distance from the eye, as the frame does', () => {
    // (the GLSL's sum, in JS: R (1 − cos(d / R)))
    const fall = (dx, dz, R) => R * (1 - Math.cos(Math.hypot(dx, dz) / R));
    for (const [dx, dz] of [[0, 0], [300, -400], [12000, 9000]]) expect(fall(dx, dz, 3.1e6)).toBeCloseTo(dropAt(dx, dz, 3.1e6), 9);
  });
});

describe('a hosted planet’s leaves with the sun’s shadow on Astra’s ground', () => {
  it('is a lit white face, multiplied into what Astra drew', () => {
    const m = hostedShade(3.1e6);
    expect(m.isMeshLambertMaterial).toBe(true);
    expect(m.color.getHex()).toBe(0xffffff);
    expect(m.blending).toBe(THREE.CustomBlending);
    expect(m.blendSrc).toBe(THREE.ZeroFactor);
    expect(m.blendDst).toBe(THREE.SrcColorFactor);
    expect(m.name).toBe('flight-ground-hosted');
  });
  it('falls with Astra’s sphere and writes the light kept, nothing after it', () => {
    const shader = shadeShader({ uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }, 3.1e6);
    expect(shader.uniforms.uRadius.value).toBe(3.1e6);
    expect(shader.vertexShader).toContain(FALL);
    expect(shader.fragmentShader).toContain(KEPT);
    expect(shader.fragmentShader).not.toContain('#include <opaque_fragment>');
    expect(KEPT).toContain('return;');
  });
});
