import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './gorgorothShaders';

const plain = (v) => (v?.toArray ? v.toArray() : v);

// the values the GLSL original had when it was deleted (2026-12-05)
const SHINE = [true, false, THREE.AdditiveBlending];
const BEAM = { uColor: [1.5, 0.75, 0.3], uPower: 1, uTime: 0 };

describe('nodes/gorgorothShaders, the twin of the Eye, the beam and the pool', () => {
  it('exports what the original exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['beamMaterial', 'eyeMaterial', 'poolMaterial']);
  });

  it('makes node materials whose uniforms carry the GLSL’s names and values', () => {
    const nb = nodes.beamMaterial();
    const cases = [
      [nodes.eyeMaterial(), { uAnger: 0, uLook: 0, uTime: 0 }, [...SHINE, THREE.FrontSide, false]],
      [nb, BEAM, [...SHINE, THREE.DoubleSide, false]],
      [nodes.poolMaterial(nb.uniforms), BEAM, [...SHINE, THREE.FrontSide, false]],
    ];
    for (const [n, values, state] of cases) {
      expect(n.isNodeMaterial).toBe(true);
      expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(values));
      for (const k of Object.keys(n.uniforms)) expect(plain(n.uniforms[k].value)).toEqual(values[k]);
      expect([n.transparent, n.depthWrite, n.blending, n.side, n.fog]).toEqual(state);
    }
  });

  it('shares the beam’s uniforms with the pool, as the original does', () => {
    const beam = nodes.beamMaterial();
    const pool = nodes.poolMaterial(beam.uniforms);
    expect(pool.uniforms).toBe(beam.uniforms);
    beam.uniforms.uPower.value = 2.5;
    expect(pool.uniforms.uPower.value).toBe(2.5);
  });
});
