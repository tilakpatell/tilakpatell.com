import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { texture, vec4 } from 'three/tsl';
import {
  DEFAULT_MAX_CONTRIBUTION,
  DEFAULT_SHAFT_G,
  SHAFT_TIERS,
  clampShaftContribution,
  createVolumetricShaftsNode,
  henyeyGreenstein,
  projectSunToScreen,
  shaftsTierFor,
} from './volumetricShaftsNode.js';

describe('volumetricShaftsNode phase, projection & AgX bounds', () => {
  it('evaluates Henyey-Greenstein with strong forward scattering at g = 0.72 and isotropic at g = 0', () => {
    expect(DEFAULT_SHAFT_G).toBeCloseTo(0.72, 4);
    expect(henyeyGreenstein(1, 0)).toBeCloseTo(1 / (4 * Math.PI), 6);
    expect(henyeyGreenstein(-1, 0)).toBeCloseTo(1 / (4 * Math.PI), 6);
    expect(henyeyGreenstein(1, 0.72)).toBeGreaterThan(henyeyGreenstein(0, 0.72) * 10);
    expect(henyeyGreenstein(0, 0.72)).toBeGreaterThan(henyeyGreenstein(-1, 0.72));
  });

  it('projects sun directly ahead to (0.5, 0.5) with visibility 1 and behind camera to 0', () => {
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    camera.lookAt(0, 0, -1);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const ahead = projectSunToScreen([0, 0, -1], camera);
    expect(ahead.u).toBeCloseTo(0.5, 4);
    expect(ahead.v).toBeCloseTo(0.5, 4);
    expect(ahead.visibility).toBeCloseTo(1, 4);

    const behind = projectSunToScreen([0, 0, 1], camera);
    expect(behind.visibility).toBe(0);
  });

  it('strictly clamps additive volumetric contribution while preserving hue and never returning negatives', () => {
    expect(clampShaftContribution([-1, -2, -3])).toEqual([0, 0, 0]);
    const capped = clampShaftContribution([2.0, 1.0, 0.5], DEFAULT_MAX_CONTRIBUTION);
    expect(Math.max(...capped)).toBeCloseTo(DEFAULT_MAX_CONTRIBUTION, 6);
    expect(capped[0] / capped[1]).toBeCloseTo(2, 5);
    expect(clampShaftContribution([0.1, 0.05, 0.02], 0.38)).toEqual([0.1, 0.05, 0.02]);
  });

  it('builds pure-TSL shaft pass, updates sun, and disposes cleanly', () => {
    expect(shaftsTierFor('ultra')).toEqual(SHAFT_TIERS.ultra);
    expect(shaftsTierFor('off').enabled).toBe(false);
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const depthNode = texture(new THREE.DataTexture(new Uint8Array(4), 1, 1));
    const shafts = createVolumetricShaftsNode({ depthNode, camera, quality: 'high', reversedZ: true });
    expect(shafts.tier.steps).toBe(24);
    shafts.setSun({ dir: [-1, 0.1, 0], color: [1.4, 0.9, 0.5], intensity: 0.4 });
    expect(shafts.uniforms.intensity.value).toBeCloseTo(0.4, 5);
    expect(shafts.apply(vec4(0.1, 0.1, 0.1, 1))).toBeTruthy();
    expect(() => shafts.dispose()).not.toThrow();
  });
});
