import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { skyMaterial } from './sky';
import { createSkyFog } from './skyfog';
import { SITE as BESPIN } from '../sites/bespin';

// the uniforms the GLSL original (../skyfog.js) had when it was deleted
// (2026-12-05)
const NAMES = ['uSfBelow', 'uSfBelowK', 'uSfHalo', 'uSfHaze', 'uSfHazeK', 'uSfHorizon', 'uSfMix', 'uSfSunColor', 'uSfSunDir', 'uSfSunSize', 'uSfZenith'];

describe('the sky’s fog as nodes', () => {
  it('the same uniforms, the dome’s own shared', () => {
    const sky = skyMaterial(BESPIN);
    const f = createSkyFog(sky);
    expect(Object.keys(f.uniforms).sort()).toEqual(NAMES);
    expect(f.uniforms.uSfZenith).toBe(sky.uniforms.uZenith);
    expect(f.uniforms.uSfSunDir).toBe(sky.uniforms.uSunDir);
    f.look({ halo: '#553311', below: 0.7 });
    expect(f.uniforms.uSfHalo.value.getHex()).toBe(0x553311);
    expect(f.uniforms.uSfBelowK.value).toBe(0.7);
    f.indoors(true);
    expect(f.uniforms.uSfMix.value).toBe(0);
  });

  it('patches what takes fog once, swaps a classic material for its twin, leaves the rest', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    const lit = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const noFog = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ fog: false }));
    scene.add(lit, noFog);
    f.scene(scene);
    expect(lit.material.isNodeMaterial).toBe(true);
    expect(lit.material.userData.skyFog).toBe(true);
    expect(lit.material.customProgramCacheKey()).toContain('skyfog');
    expect(noFog.material.userData.skyFog).toBeFalsy();
    const m = lit.material;
    f.scene(scene);
    expect(lit.material).toBe(m);
  });
});
