import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';

const water = () => ({
  uniforms: {
    uSky: { value: new THREE.Color(0.5, 0.6, 0.6) },
    uDeep: { value: new THREE.Color(0.1, 0.2, 0.2) },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 0.9, 0.6) },
  },
});
const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, and its water’s own uniforms (its u…) made from water() and 0.9
const GLSL_EXPORTS = ['waterMaterial'];
const GLSL_WATER = { uDeep: [0.1, 0.2, 0.2], uFlow: 0.9, uSky: [0.5, 0.6, 0.6], uSun: [0, 1, 0], uSunColor: [1, 0.9, 0.6], uTime: 0 };

describe('nodes/towns/lorien/sceneShaders, the twin of the streams’ water', () => {
  it('exports what the GLSL module exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes a node material whose uniforms carry the GLSL’s names and values', () => {
    const w = water();
    const n = nodes.waterMaterial(w, 0.9);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(GLSL_WATER));
    for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value), k).toEqual(GLSL_WATER[k]);
    expect([n.fog, n.toneMapped, n.transparent]).toEqual([true, false, false]);
  });

  it('follows the town’s water, which the sky writes', () => {
    const w = water();
    const n = nodes.waterMaterial(w);
    w.uniforms.uDeep.value = new THREE.Color(0.3, 0.3, 0.3);
    n.uniforms.uDeep.update({});
    expect(n.uniforms.uDeep.value.toArray()).toEqual([0.3, 0.3, 0.3]);
    expect(n.uniforms.uFlow.value).toBe(0);
  });
});
