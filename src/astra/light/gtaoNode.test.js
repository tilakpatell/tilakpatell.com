import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { sample, texture, vec4 } from 'three/tsl';
import {
  GTAO_TIERS,
  aoMultiBounce,
  aoMultiBounceNode,
  bilateralWeight,
  createGtaoNode,
  gtaoTierFor,
  integrateArc,
  isSkyDepth,
  r2Noise,
  reconstructViewZ,
} from './gtaoNode.js';

describe('gtaoNode CPU math & reversed-Z safety', () => {
  it('reconstructs identical linear viewZ for standard and reversed-Z depths', () => {
    const near = 0.1;
    const far = 500;
    for (const d of [0, 0.1, 0.5, 0.9, 1]) {
      expect(reconstructViewZ(1 - d, near, far, true)).toBeCloseTo(reconstructViewZ(d, near, far, false), 6);
    }
    expect(reconstructViewZ(1, near, far, true)).toBeCloseTo(-near, 5);
    expect(reconstructViewZ(0, near, far, true)).toBeCloseTo(-far, 3);
    expect(isSkyDepth(0, true)).toBe(true);
    expect(isSkyDepth(1, true)).toBe(false);
    expect(isSkyDepth(1, false)).toBe(true);
    expect(isSkyDepth(0, false)).toBe(false);
  });

  it('integrates full hemisphere to 1 and fully occluded horizon to 0', () => {
    expect(integrateArc(-Math.PI / 2, Math.PI / 2, 0)).toBeCloseTo(1, 5);
    expect(integrateArc(0, 0, 0)).toBeCloseTo(0, 5);
    expect(integrateArc(-0.5, 0.5, 0)).toBeGreaterThan(0);
    expect(integrateArc(-0.5, 0.5, 0)).toBeLessThan(1);
  });

  it('applies Jimenez multi-bounce preserving saturated albedo luminance and exact endpoints', () => {
    const sand = [0.58, 0.40, 0.21];
    expect(aoMultiBounce(1, sand)).toEqual([1, 1, 1]);
    expect(aoMultiBounce(0, sand)).toEqual([0, 0, 0]);
    const mid = aoMultiBounce(0.5, sand);
    // Warm red bounces much more than blue inside ochre sand crevices.
    expect(mid[0]).toBeGreaterThan(0.5);
    expect(mid[0]).toBeGreaterThan(mid[1]);
    expect(mid[1]).toBeGreaterThan(mid[2]);
    // Pure black stays un-lifted above scalar AO.
    const black = aoMultiBounce(0.5, [0, 0, 0]);
    expect(black).toEqual([0.5, 0.5, 0.5]);
  });

  it('attenuates bilateral weight strongly across depth discontinuities and returns [0,1) R2 noise', () => {
    const sameDepth = bilateralWeight(1, 0.0, 1.5, 0.08);
    const edgeJump = bilateralWeight(1, 0.5, 1.5, 0.08);
    expect(sameDepth).toBeGreaterThan(0.7);
    expect(edgeJump).toBeLessThan(1e-6);
    for (let i = 0; i < 16; i++) {
      const [u, v] = r2Noise(i * 3, i * 5 + 1);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('scales quality tiers cleanly across WebGPU, nodes-webgl, and classic WebGL', () => {
    expect(gtaoTierFor('ultra', { webgpu: true })).toEqual(GTAO_TIERS.ultra);
    expect(gtaoTierFor('high', { backend: 'nodes-webgl' })).toEqual(GTAO_TIERS.mid);
    expect(gtaoTierFor('low', { backend: 'nodes-webgl' }).enabled).toBe(false);
    expect(gtaoTierFor('ultra', { backend: 'webgl' }).enabled).toBe(false);
    expect(gtaoTierFor('off', { webgpu: true }).enabled).toBe(false);
  });

  it('builds TSL node graph with half-res bilateral passes and disposes cleanly', () => {
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
    camera.updateProjectionMatrix();
    const depthTex = texture(new THREE.DataTexture(new Uint8Array(4), 1, 1));
    const normTex = texture(new THREE.DataTexture(new Uint8Array(4), 1, 1));
    const gtao = createGtaoNode({
      depthNode: depthTex,
      normalNode: sample((c) => normTex.sample(c)),
      camera,
      quality: 'ultra',
      reversedZ: true,
    });
    expect(gtao.tier.slices).toBe(4);
    expect(gtao.tier.steps).toBe(4);
    expect(gtao.rawPass).toBeTruthy();
    expect(gtao.blurH).toBeTruthy();
    expect(gtao.blurV).toBeTruthy();
    const applied = gtao.apply(vec4(0.6, 0.4, 0.2, 1));
    expect(applied).toBeTruthy();
    expect(aoMultiBounceNode(0.5, [0.6, 0.4, 0.2])).toBeTruthy();
    gtao.setResolutionScale(0.35);
    expect(() => gtao.dispose()).not.toThrow();
  });
});
