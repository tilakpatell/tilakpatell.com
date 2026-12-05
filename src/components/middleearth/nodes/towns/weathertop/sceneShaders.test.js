import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';

const water = () => ({
  uniforms: {
    uSky: { value: new THREE.Color(0x2a3e66) },
    uDeep: { value: new THREE.Color(0x060a14) },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(0xa4b8ec) },
    uGlints: { value: 1 },
  },
});

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, its river’s own uniforms’ names (its u…), its clock and flood,
// and its transparent, depthWrite and fog
const GLSL_EXPORTS = ['riverMaterial'];
const GLSL_RIVER_NAMES = ['uDeep', 'uFlood', 'uSky', 'uSun', 'uSunColor', 'uTime'];

describe('nodes/towns/weathertop/sceneShaders, the twin of Weathertop’s river', () => {
  it('exports what the original exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes the river a node material, its uniforms the GLSL’s, the sky’s shared', () => {
    const w = water();
    const n = nodes.riverMaterial(w);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(GLSL_RIVER_NAMES);
    for (const k of ['uSky', 'uDeep', 'uSun', 'uSunColor']) expect(n.uniforms[k]).toBe(w.uniforms[k]);
    for (const k of ['uTime', 'uFlood']) expect(n.uniforms[k].value).toBe(0);
    expect([n.transparent, n.depthWrite, n.fog]).toEqual([true, false, true]);
    expect(n.toneMapped).toBe(false);
  });
});
