import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BLOOM, falloff, kneeOf, mipTints } from './bloom';
import { BRIGHT, HouseBloomPass } from './bloomPass';

describe('the house bloom on the classic renderer', () => {
  it('is three’s pass with the house’s numbers when given none', () => {
    const pass = new HouseBloomPass();
    expect(pass).toBeInstanceOf(UnrealBloomPass);
    expect([pass.threshold, pass.strength, pass.radius]).toEqual([BLOOM.threshold, BLOOM.strength, BLOOM.radius]);
    expect(pass.knee).toBeCloseTo(kneeOf(BLOOM), 10);
    expect(pass.peak).toBe(4);
  });

  it('draws its bright pass as the house’s: the light over the line, finite, held under the peak', () => {
    const pass = new HouseBloomPass(new THREE.Vector2(256, 256), 0.5, 0.4, 0.9, { knee: 0.2, peak: 6 });
    const m = pass.materialHighPassFilter;
    expect(m.fragmentShader).toBe(BRIGHT);
    expect(BRIGHT).toMatch(/max\(soft, l - luminosityThreshold\)/);
    expect(BRIGHT).toMatch(/finite\(/);
    expect(BRIGHT).toMatch(/uPeak/);
    // (the material's uniforms are the pass's, so three's per-frame writes reach them)
    expect(m.uniforms).toBe(pass.highPassUniforms);
    expect(pass.knee).toBe(0.2);
    expect(pass.peak).toBe(6);
    pass.knee = 0.3;
    pass.peak = Infinity;
    expect(m.uniforms.uKnee.value).toBe(0.3);
    expect(Number.isFinite(m.uniforms.uPeak.value)).toBe(true);
  });

  it('reads four taps a quarter of its bright texel out, kept up as it resizes', () => {
    const pass = new HouseBloomPass(new THREE.Vector2(400, 200));
    expect(pass.highPassUniforms.uStep.value.toArray()).toEqual([0.25 / 200, 0.25 / 100]);
    pass.setSize(1000, 600);
    expect(pass.highPassUniforms.uStep.value.toArray()).toEqual([0.25 / 500, 0.25 / 300]);
  });

  it('tints its mips to fall away by the radius before each frame, or by a look’s own falloff', () => {
    const renderer = { autoClear: true, setRenderTarget: vi.fn(), clear: vi.fn(), render: vi.fn(), getClearColor: (c) => c, getClearAlpha: () => 1, setClearColor: vi.fn() };
    const read = new THREE.WebGLRenderTarget(4, 4);
    const pass = new HouseBloomPass(new THREE.Vector2(64, 64), 0.5, 0.55, 1);
    pass._fsQuad = { render: vi.fn(), material: null, dispose: vi.fn() };
    pass.render(renderer, null, read, 0.016, false);
    pass.bloomTintColors.forEach((t, i) => expect(t.x).toBeCloseTo(mipTints(0.55)[i], 10));
    pass.radius = 0.3;
    pass.render(renderer, null, read, 0.016, false);
    pass.bloomTintColors.forEach((t, i) => expect(t.y).toBeCloseTo(mipTints(0.3)[i], 10));
    pass.falloff = [1, 0.6, 0.3, 0.12, 0.04];
    pass.render(renderer, null, read, 0.016, false);
    pass.bloomTintColors.forEach((t, i) => expect(t.z).toBeCloseTo(mipTints(0.3, [1, 0.6, 0.3, 0.12, 0.04])[i], 10));
    // (the sharpest mip the most, the widest the least: never three's flat row)
    const w = falloff(0.55);
    expect(w[4]).toBeLessThan(w[0] / 8);
  });
});
