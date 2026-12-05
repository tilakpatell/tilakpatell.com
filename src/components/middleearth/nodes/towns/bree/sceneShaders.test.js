import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './sceneShaders';
import { NAZGUL } from '../../../towns/bree/story';

const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05): its
// reach and width were NAZGUL’s, its seed i * 3.7
describe('nodes/towns/bree/sceneShaders, the twin of the Nazgûl’s sight', () => {
  it('exports what the GLSL module exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['sightMaterial']);
  });

  it('makes a node material a Rider whose uniforms carry the GLSL’s names and values', () => {
    for (const [i, seed] of [
      [0, 0],
      [1, 3.7],
    ]) {
      const values = {
        uColor: new THREE.Color(0x8aa0d8).toArray(),
        uCone: NAZGUL.cone,
        uOpacity: 0.3,
        uSeed: seed,
        uSight: NAZGUL.sight,
        uTime: 0,
      };
      const n = nodes.sightMaterial(NAZGUL, i);
      expect(n.isNodeMaterial).toBe(true);
      expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(values));
      for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value), k).toEqual(values[k]);
      expect([n.transparent, n.depthWrite, n.side, n.fog, n.toneMapped]).toEqual([true, false, THREE.DoubleSide, false, false]);
    }
  });
});
