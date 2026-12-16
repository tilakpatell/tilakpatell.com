import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HEIGHT_GLSL, LEVELS, SUN_SHADOW_READ_GLSL, frameOf, uvOf } from './sunshadow.js';

describe('the field’s frame', () => {
  const f = frameOf({ centre: new THREE.Vector3(10, 6360000, -4), up: new THREE.Vector3(0, 1, 0), north: new THREE.Vector3(0.1, 0.2, -1), spanM: 64000 });

  it('is east, north and up, square to each other, north kept level', () => {
    expect(f.up.dot(f.north)).toBeCloseTo(0, 9);
    expect(f.up.dot(f.east)).toBeCloseTo(0, 9);
    expect(f.east.dot(f.north)).toBeCloseTo(0, 9);
    // east is to the right of north, seen from above
    expect(new THREE.Vector3().crossVectors(f.east, f.north).dot(f.up)).toBeCloseTo(1, 9);
  });

  it('puts the eye’s ground in the middle and a point 16 km east three quarters across', () => {
    expect(uvOf(f, f.centre)).toEqual([0.5, 0.5]);
    const p = f.centre.clone().addScaledVector(f.east, 16000).addScaledVector(f.up, 900);
    const [u, v] = uvOf(f, p);
    expect(u).toBeCloseTo(0.75, 9);
    expect(v).toBeCloseTo(0.5, 9);
  });
});

describe('the levels', () => {
  it('Low draws a coarser field, never none', () => {
    expect(LEVELS.low.size).toBeGreaterThanOrEqual(256);
    expect(LEVELS.low.size).toBeLessThanOrEqual(LEVELS.ultra.size);
  });
});

describe('the GLSL', () => {
  it('a material reads terrainSun, and the ground writes shadowHeight', () => {
    expect(SUN_SHADOW_READ_GLSL).toContain('float terrainSun(vec3 p)');
    expect(HEIGHT_GLSL).toContain('float shadowHeight(vec3 p)');
  });
});
