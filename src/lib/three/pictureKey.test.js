import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BACK, createKey } from './pictureKey';
import { keyOffsets, shadowPlan } from './pictureRules';

const renderer = () => ({ shadowMap: { enabled: false, type: THREE.BasicShadowMap } });

describe('the picture’s key', () => {
  it('casts over its plan’s square, its near at 1, its offsets the plan’s in texels', () => {
    const sun = new THREE.DirectionalLight();
    const plan = shadowPlan('high', 0.34);
    const key = createKey(renderer(), sun, plan);
    const cam = sun.shadow.camera;
    expect([cam.left, cam.right, cam.near]).toEqual([-0.34, 0.34, 1]);
    expect(sun.shadow.mapSize.x).toBe(plan.size);
    expect(sun.shadow).toMatchObject(keyOffsets(plan, cam.near, cam.far));
    key.dispose();
  });

  it('turns its depth offset again as its far moves, so it stays three texels of world', () => {
    const sun = new THREE.DirectionalLight();
    const plan = shadowPlan('high');
    createKey(renderer(), sun, plan);
    const cam = sun.shadow.camera;
    // (a low sun: the map reaches far down the ray to the ground)
    sun.target.position.set(0, 0, 0);
    const low = new THREE.Vector3(1, 0.1, 0).normalize();
    const { follow } = createKey(renderer(), sun, plan);
    follow(new THREE.Vector3(), low, true);
    expect(cam.far).toBeGreaterThan(BACK + 1000);
    expect(-sun.shadow.bias * (cam.far - cam.near)).toBeCloseTo(3 * plan.texel, 9);
    expect(sun.position.distanceTo(sun.target.position)).toBeCloseTo(BACK, 6);
  });

  it('gives the renderer and the light back as they were', () => {
    const r = renderer();
    const sun = new THREE.DirectionalLight();
    const key = createKey(r, sun, shadowPlan('low'));
    expect(r.shadowMap.enabled && sun.castShadow).toBe(true);
    key.dispose();
    expect(r.shadowMap).toEqual({ enabled: false, type: THREE.BasicShadowMap });
    expect(sun.castShadow).toBe(false);
  });
});
