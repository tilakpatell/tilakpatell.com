import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SURFACE, citadelMaterial } from './citadelModel';

// The Citadel is a thing that is there: a physical surface under the key
// and the sky's light, its drawn colour kept, no glow of its own.
describe('the Citadel’s surface', () => {
  it('is physical, its drawn map its colour and its relief', () => {
    const map = new THREE.Texture();
    const m = citadelMaterial(map);
    expect(m).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(m.map).toBe(map);
    expect(m.bumpMap).toBe(map);
    expect(m.bumpScale).toBe(SURFACE.bump);
    expect(m.bumpScale).toBeGreaterThan(0);
  });

  it('has a roughness and a metal of its own, neither mirror nor chalk', () => {
    const m = citadelMaterial(new THREE.Texture());
    expect(m.roughness).toBe(SURFACE.roughness);
    expect(m.roughness).toBeGreaterThan(0.3);
    expect(m.roughness).toBeLessThan(0.8);
    expect(m.metalness).toBe(SURFACE.metalness);
    expect(m.metalness).toBeLessThan(0.5);
  });

  it('gives no light of its own', () => {
    const m = citadelMaterial(new THREE.Texture());
    expect(m.emissive.getHex()).toBe(0);
    expect(m.emissiveMap).toBeNull();
  });

  it('without a map is plain, with no relief', () => {
    const m = citadelMaterial(null);
    expect(m.map).toBeNull();
    expect(m.bumpScale).toBe(0);
  });
});
