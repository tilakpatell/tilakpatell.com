import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';

const water = () => ({
  uniforms: {
    uSky: { value: new THREE.Color(0.4, 0.5, 0.6) },
    uDeep: { value: new THREE.Color(0.05, 0.1, 0.12) },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 0.9, 0.8) },
    uGlints: { value: 1 },
  },
});
const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, and its river’s own uniforms (its u…) made from water() above
const GLSL_EXPORTS = ['riverMaterial'];
const GLSL_RIVER = { uDeep: [0.05, 0.1, 0.12], uSky: [0.4, 0.5, 0.6], uSun: [0, 1, 0], uSunColor: [1, 0.9, 0.8], uTime: 0 };

describe('nodes/towns/rivendell/sceneShaders, the twin of the river', () => {
  it('exports what the GLSL module exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes a node material whose uniforms carry the GLSL’s names and values', () => {
    const w = water();
    const n = nodes.riverMaterial(w);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(GLSL_RIVER));
    for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value), k).toEqual(GLSL_RIVER[k]);
    expect([n.fog, n.toneMapped, n.transparent]).toEqual([true, false, false]);
  });

  it('follows the town’s water, which the sky writes', () => {
    const w = water();
    const n = nodes.riverMaterial(w);
    w.uniforms.uDeep.value = new THREE.Color(0.5, 0.5, 0.5);
    n.uniforms.uDeep.update({});
    expect(n.uniforms.uDeep.value.toArray()).toEqual([0.5, 0.5, 0.5]);
  });
});
