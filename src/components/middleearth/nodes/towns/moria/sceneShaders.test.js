import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';

const water = () => ({
  uniforms: {
    uSky: { value: new THREE.Color(0.1, 0.2, 0.3) },
    uDeep: { value: new THREE.Color(0.01, 0.02, 0.03) },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 0.9, 0.8) },
    uGlints: { value: 1 },
  },
});
const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, and its lake’s own uniforms (its u…) made from water() above
const GLSL_EXPORTS = ['lakeMaterial'];
const GLSL_LAKE = { uDeep: [0.01, 0.02, 0.03], uSky: [0.1, 0.2, 0.3], uStir: 0, uSun: [0, 1, 0], uSunColor: [1, 0.9, 0.8], uTime: 0 };

describe('nodes/towns/moria/sceneShaders, the twin of the lake', () => {
  it('exports what the GLSL module exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes a node material whose uniforms carry the GLSL’s names and values', () => {
    const w = water();
    const n = nodes.lakeMaterial(w);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(GLSL_LAKE));
    for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value), k).toEqual(GLSL_LAKE[k]);
    expect([n.fog, n.toneMapped, n.transparent]).toEqual([true, false, false]);
  });

  it('follows the town’s water, which the sky writes', () => {
    const w = water();
    const n = nodes.lakeMaterial(w);
    w.uniforms.uSky.value = new THREE.Color(0.5, 0.5, 0.5);
    n.uniforms.uSky.update({});
    expect(n.uniforms.uSky.value.toArray()).toEqual([0.5, 0.5, 0.5]);
  });
});
