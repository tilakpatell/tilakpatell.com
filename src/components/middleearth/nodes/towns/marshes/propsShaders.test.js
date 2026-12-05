import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';

const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// exports, and the face’s own uniforms (its u…), its map the one it was
// handed (uTint its 0xa4c4b8, in linear)
const GLSL_EXPORTS = ['faceMaterial'];
const GLSL_FACE = (map) => ({ uK: 0, uLift: 0.72, uMap: map, uTime: 0, uTint: [0.3712376804636741, 0.55201140150344, 0.4793201830913402] });

describe('nodes/towns/marshes/propsShaders, the twin of the drowned faces', () => {
  it('exports what the GLSL module exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes a node material whose uniforms carry the GLSL’s names and values', () => {
    const map = new THREE.Texture();
    const want = GLSL_FACE(map);
    const n = nodes.faceMaterial(map);
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(want));
    for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value), k).toEqual(want[k]);
    expect(n.uniforms.uMap.value).toBe(map);
    expect([n.fog, n.toneMapped, n.transparent, n.depthWrite]).toEqual([true, true, true, false]);
    // (its depth lifted: the vertex’s clip position is its own)
    expect(n.vertexNode).toBeTruthy();
  });

  it('makes a fresh material a face, as face() writes each one’s clock', () => {
    const map = new THREE.Texture();
    const one = nodes.faceMaterial(map);
    const two = nodes.faceMaterial(map);
    expect(one).not.toBe(two);
    one.uniforms.uK.value = 0.5;
    expect(two.uniforms.uK.value).toBe(0);
  });
});
