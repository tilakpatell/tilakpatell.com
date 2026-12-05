import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';

const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05)
describe('nodes/rush/sceneShaders, the twin of the rush’s ring', () => {
  it('exports what the original exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['ringMaterial']);
  });

  it('makes a node material whose uniforms carry the GLSL’s names and values', () => {
    const n = nodes.ringMaterial();
    const values = { uCol: [1, 1, 1], uFlash: 0, uK: 0 };
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(values));
    for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value)).toEqual(values[k]);
    expect([n.transparent, n.depthTest, n.depthWrite, n.blending, n.side, n.fog]).toEqual([true, false, false, THREE.NormalBlending, THREE.FrontSide, false]);
    // (no tone-mapping chunk in the GLSL)
    expect(n.toneMapped).toBe(false);
  });

  it('takes the scene’s writes as the GLSL did', () => {
    const n = nodes.ringMaterial();
    n.uniforms.uK.value = 0.4;
    n.uniforms.uCol.value.setRGB(0.2, 0.5, 0.1);
    expect(n.uniforms.uCol.value.toArray()).toEqual([0.2, 0.5, 0.1]);
  });
});
