import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';

const water = () => ({
  uniforms: {
    uSky: { value: new THREE.Color(0x5a6a8a) },
    uDeep: { value: new THREE.Color(0x14182a) },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(0xffa070) },
    uGlints: { value: 1 },
  },
});

// the values the GLSL original had when it was deleted (2026-12-05)
describe('nodes/towns/amonhen/sceneShaders, the twin of Amon Hen’s lake', () => {
  it('exports what the original exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['lakeMaterial']);
  });

  it('makes the lake a node material, its uniforms the GLSL’s, the sky’s shared', () => {
    const w = water();
    const n = nodes.lakeMaterial(w);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(['uDeep', 'uSky', 'uSun', 'uSunColor', 'uTime']);
    for (const k of ['uSky', 'uDeep', 'uSun', 'uSunColor']) expect(n.uniforms[k]).toBe(w.uniforms[k]);
    expect(n.uniforms.uTime.value).toBe(0);
    expect([n.transparent, n.depthWrite, n.fog]).toEqual([false, true, true]);
    expect(n.toneMapped).toBe(false);
  });
});
