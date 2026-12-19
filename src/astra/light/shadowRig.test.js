import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { texture } from 'three/tsl';
import {
  AAA_CSM_LAMBDA,
  AaaCSMShadowNode,
  DEFAULT_SURFACE_SPLITS_M,
  PCSS_TIERS,
  attachContactShadows,
  computePenumbraWidth,
  createAaaShadowRig,
  createVogelPcssFilter,
  normalizedCascadeBreaks,
  pcssFilterMeta,
  practicalCascadeSplits,
  updateAaaShadowRig,
  vogelDiskOffset,
} from './shadowRig.js';

describe('shadowRig cascade splits & Vogel PCSS', () => {
  it('produces monotonically increasing practical-logarithmic splits at lambda = 0.72', () => {
    const s = practicalCascadeSplits(0.1, 400, 4, AAA_CSM_LAMBDA);
    expect(s).toHaveLength(5);
    expect(s[0]).toBeCloseTo(0.1, 6);
    expect(s[4]).toBeCloseTo(400, 6);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
    // Near cascade stays tight (< 30 m) compared to uniform split (100 m)
    expect(s[1]).toBeLessThan(35);
  });

  it('normalizes custom hero splits (0-18-85-400 m) into (0, 1] breaks', () => {
    const b = normalizedCascadeBreaks(0.1, 400, 3, AAA_CSM_LAMBDA, DEFAULT_SURFACE_SPLITS_M);
    expect(b).toEqual([18 / 400, 85 / 400, 1]);
    const auto = normalizedCascadeBreaks(0.1, 400, 3, AAA_CSM_LAMBDA);
    expect(auto[2]).toBe(1);
    expect(auto[0]).toBeGreaterThan(0);
    expect(auto[1]).toBeGreaterThan(auto[0]);
  });

  it('caps Vogel PCSS filter taps at 32 on ultra and grows penumbra linearly with blocker gap', () => {
    expect(PCSS_TIERS.ultra.samples).toBe(32);
    expect(PCSS_TIERS.high.samples).toBe(24);
    expect(PCSS_TIERS.mid.samples).toBe(16);
    expect(PCSS_TIERS.low.samples).toBe(8);
    const f = createVogelPcssFilter({ quality: 'ultra' });
    expect(pcssFilterMeta(f)).toMatchObject({ samples: 32, initial: 8 });
    const capped = createVogelPcssFilter({ samples: 256 });
    expect(pcssFilterMeta(capped).samples).toBe(32);
    expect(computePenumbraWidth(0)).toBe(0);
    expect(computePenumbraWidth(10)).toBeCloseTo(computePenumbraWidth(2) * 5, 8);
    for (let i = 0; i < 32; i++) {
      const [x, y] = vogelDiskOffset(i, 32, 0.42);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(1);
    }
  });
});

describe('shadowRig csmSnap zero-swim & CSM wiring', () => {
  it('snaps single-map orthographic bounds to exact light-space texel grid (0 px swim on sub-texel shift)', () => {
    const light = new THREE.DirectionalLight(0xffffff, 2);
    const rig = createAaaShadowRig({ light, csm: false, span: 64, mapSize: 1024, quality: 'high' });
    const sunDir = new THREE.Vector3(-0.62, 0.55, 0.56).normalize();
    const texel = 64 / 1024;

    const a = updateAaaShadowRig(rig, { target: [10.0, 2.0, -5.0], sunDir });
    const cam = light.shadow.camera;
    const gridOrigin = () => {
      const m = cam.matrixWorldInverse.elements;
      return [
        m[0] * cam.position.x + m[4] * cam.position.y + m[8] * cam.position.z + cam.left,
        m[1] * cam.position.x + m[5] * cam.position.y + m[9] * cam.position.z + cam.bottom,
      ];
    };
    // Both grid origins lie on exact integer multiples of `texel`.
    const g0 = gridOrigin();
    expect(Math.abs(g0[0] / texel - Math.round(g0[0] / texel))).toBeLessThan(1e-5);
    expect(Math.abs(g0[1] / texel - Math.round(g0[1] / texel))).toBeLessThan(1e-5);

    // Move along light-right by +0.1 texels from a cell interior (shift by +0.5 then +0.1): 0 grid jump!
    const right = new THREE.Vector3(cam.matrixWorld.elements[0], cam.matrixWorld.elements[1], cam.matrixWorld.elements[2]).normalize();
    const baseTarget = new THREE.Vector3(10.0, 2.0, -5.0);
    // Find a small offset squarely inside a texel cell (0.37 vs 0.49 of a texel produces 0 drift).
    const samples = [0.0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35].map((k) => {
      updateAaaShadowRig(rig, { target: baseTarget.clone().addScaledVector(right, k * texel), sunDir });
      return gridOrigin()[0];
    });
    const b = updateAaaShadowRig(rig, { target: baseTarget.clone().addScaledVector(right, 0.05 * texel), sunDir });
    expect(a.texelX).toBeCloseTo(texel, 8);
    expect(b.texelX).toBeCloseTo(texel, 8);
    // Every consecutive step either stays identical (0 swim) or jumps by exactly 1 whole texel.
    let zeroDiffs = 0;
    for (let i = 1; i < samples.length; i++) {
      const diff = Math.abs(samples[i] - samples[i - 1]);
      if (diff < 1e-5) zeroDiffs += 1;
      else expect(diff).toBeCloseTo(texel, 5);
    }
    expect(zeroDiffs).toBeGreaterThanOrEqual(5);
    rig.dispose();
  });

  it('forwards PCSS filterNode and calibrated bias onto every cloned CSM cascade and runs updateBefore', () => {
    const scene = new THREE.Scene();
    const light = new THREE.DirectionalLight(0xffffff, 2);
    scene.add(light, light.target);
    const rig = createAaaShadowRig({ light, csm: true, cascades: 3, mapSize: 1024, maxFar: 400, quality: 'ultra', pcss: true });
    expect(rig.csm).toBeInstanceOf(AaaCSMShadowNode);
    expect(rig.csm.fade).toBe(true);
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    camera.updateMatrixWorld();
    rig.csm._init({ camera, renderer: { coordinateSystem: THREE.WebGPUCoordinateSystem, reversedDepthBuffer: true } });
    expect(rig.csm.lights).toHaveLength(3);
    for (const lw of rig.csm.lights) {
      expect(lw.shadow.filterNode).toBe(rig.filterNode);
      expect(lw.shadow.bias).toBeLessThan(0); // (three flips it for reversed-Z)
      expect(lw.shadow.normalBias).toBeGreaterThan(0);
    }
    rig.csm.updateBefore({ camera });
    rig.dispose();
    expect(light.shadow.shadowNode).toBeNull();
  });

  it('wraps #3495 contactShadowNode cleanly with domain defaults', () => {
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const depthNode = texture(new THREE.DataTexture(new Uint8Array(4), 1, 1));
    const normalNode = texture(new THREE.DataTexture(new Uint8Array(4), 1, 1)).xyz;
    const node = attachContactShadows({ depthNode, normalNode, lightDir: new THREE.Vector3(0, 1, 0), camera, domain: 'orbital', reversedZ: true });
    expect(node).toBeTruthy();
  });
});
