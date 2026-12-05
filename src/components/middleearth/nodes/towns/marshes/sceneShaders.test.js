import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';

const water = () => ({
  uniforms: {
    uSky: { value: new THREE.Color(0.3, 0.35, 0.3) },
    uDeep: { value: new THREE.Color(0.02, 0.03, 0.02) },
  },
});
const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, and its water’s own uniforms (its u…) made from water() above
const GLSL_EXPORTS = ['marshMaterial'];
const GLSL_MARSH = { uDeep: [0.02, 0.03, 0.02], uSky: [0.3, 0.35, 0.3], uTime: 0 };

describe('nodes/towns/marshes/sceneShaders, the twin of the marsh’s water', () => {
  it('exports what the GLSL module exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes a node material whose uniforms carry the GLSL’s names and values', () => {
    const w = water();
    const n = nodes.marshMaterial(w);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(GLSL_MARSH));
    for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value), k).toEqual(GLSL_MARSH[k]);
    expect([n.fog, n.toneMapped, n.transparent]).toEqual([true, false, false]);
  });

  it('follows the town’s water, which the sky writes', () => {
    const w = water();
    const n = nodes.marshMaterial(w);
    w.uniforms.uDeep.value = new THREE.Color(0.5, 0.5, 0.5);
    n.uniforms.uDeep.update({});
    expect(n.uniforms.uDeep.value.toArray()).toEqual([0.5, 0.5, 0.5]);
  });
});
