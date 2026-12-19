import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import * as tsl from 'three/tsl';
import { MOON_PRESETS, chandrasekharH, craterProfile, createHapkeMoon, createHapkeMoonMaterial, hapkeBrdfNode, hapkePhase, hapkeReflectance, hgPhase } from './hapkeMoonNode.js';

// the mean over the sphere of a function of cos(angle): an even grid in the cosine
const sphereMean = (f, n = 4000) => {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += f(-1 + (2 * (i + 0.5)) / n);
  return sum / n;
};

describe('Hapke photometry', () => {
  it('has five presets, each physically bounded', () => {
    expect(Object.keys(MOON_PRESETS)).toEqual(['lunar', 'mare', 'icy', 'regolith', 'volcanic']);
    for (const p of Object.values(MOON_PRESETS)) {
      expect(p.w).toBeGreaterThan(0);
      expect(p.w).toBeLessThan(1);
      expect(p.c).toBeGreaterThanOrEqual(0);
      expect(p.c).toBeLessThanOrEqual(1);
      expect(Math.abs(p.g1)).toBeLessThan(1);
      expect(Math.abs(p.g2)).toBeLessThan(1);
      for (const rgb of [p.baseColor, p.mareColor]) expect(rgb).toHaveLength(3);
    }
  });

  it('keeps the particle phase functions normalised over the sphere', () => {
    expect(sphereMean((c) => hgPhase(c, 0.4))).toBeCloseTo(1, 4);
    expect(sphereMean((c) => hapkePhase(c, MOON_PRESETS.lunar))).toBeCloseTo(1, 4);
    expect(hgPhase(1, -0.3)).toBeGreaterThan(hgPhase(-1, -0.3));
  });

  it('gives H of 1 for a black particle and more for a bright one', () => {
    expect(chandrasekharH(0.5, 0)).toBe(1);
    expect(chandrasekharH(0.8, 0.9)).toBeGreaterThan(chandrasekharH(0.8, 0.3));
  });

  it('is dark past the terminator and reciprocal in the single-scattering sense', () => {
    expect(hapkeReflectance(0, 0.8, 0.5)).toBe(0);
    expect(hapkeReflectance(-0.3, 0.8, 0.5)).toBe(0);
    expect(hapkeReflectance(1e-6, 0.8, 0.5)).toBeLessThan(1e-4);
    // Helmholtz: r(i, e) / mu0 = r(e, i) / mu
    expect(hapkeReflectance(0.3, 0.9, 0.4) / 0.3).toBeCloseTo(hapkeReflectance(0.9, 0.3, 0.4) / 0.9, 10);
  });

  it('surges at opposition', () => {
    const at = (deg) => hapkeReflectance(0.8, 0.8, Math.cos((deg * Math.PI) / 180));
    expect(at(0)).toBeGreaterThan(at(5));
    expect(at(0) / at(30)).toBeGreaterThan(1.4);
    expect(Number.isFinite(hapkeReflectance(0.5, 0.5, -1))).toBe(true);
  });

  it('shows a full moon with no limb darkening', () => {
    expect(hapkeReflectance(0.2, 0.2, 1)).toBeGreaterThan(0.8 * hapkeReflectance(1, 1, 1));
  });

  it('makes craters with a floor, a rim and flat ground beyond', () => {
    expect(craterProfile(0)).toBeLessThan(-0.3);
    expect(craterProfile(1)).toBeGreaterThan(0.1);
    expect(Math.abs(craterProfile(2))).toBeLessThan(1e-6);
  });
});

describe('Hapke nodes', () => {
  it('builds a graph for one sun or two', () => {
    const args = { normal: tsl.vec3(0, 1, 0), viewDir: tsl.vec3(0, 1, 0), sunDir: tsl.vec3(0, 1, 0), sunColor: tsl.vec3(1) };
    expect(hapkeBrdfNode(args).isNode).toBe(true);
    expect(hapkeBrdfNode({ ...args, secondarySunDir: tsl.vec3(1, 0, 0), secondarySunColor: tsl.vec3(1), preset: 'icy' }).isNode).toBe(true);
  });

  it('makes an unlit node material and updates its uniforms in place', () => {
    const { material, uniforms, update } = createHapkeMoonMaterial();
    expect(material).toBeInstanceOf(THREE.MeshBasicNodeMaterial);
    expect(material.colorNode.isNode).toBe(true);
    const held = uniforms.sunDir.value;
    update({ sunDir: [0, 5, 0], sunColor: 0xff0000, sunIntensity: 7, secondarySunIntensity: 0.5 });
    expect(uniforms.sunDir.value).toBe(held);
    expect(held.toArray()).toEqual([0, 1, 0]);
    expect(uniforms.sunColor.value.g).toBe(0);
    expect(uniforms.sunIntensity.value).toBe(7);
    expect(uniforms.secondarySunIntensity.value).toBe(0.5);
  });

  it('takes baked maps without needing files', () => {
    const map = () => new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    const { material } = createHapkeMoonMaterial({ albedoMap: map(), normalMap: map(), heightMap: map() });
    expect(material.colorNode.isNode).toBe(true);
  });

  it('builds a moon mesh of the asked size', () => {
    const moon = createHapkeMoon({ radius: 3, segments: 32, preset: 'volcanic' });
    moon.mesh.geometry.computeBoundingSphere();
    expect(moon.mesh.geometry.boundingSphere.radius).toBeCloseTo(3, 5);
    expect(moon.material).toBe(moon.mesh.material);
    moon.dispose();
  });
});
