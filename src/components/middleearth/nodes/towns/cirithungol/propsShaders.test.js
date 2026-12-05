import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';

// the kit’s U and Minas Morgul’s, as morgul() makes them
const morgulU = () => ({
  uTime: { value: 3 },
  uGlow: { value: 1 },
  uBeam: { value: 0.4 },
  uNoise: { value: new THREE.Texture() },
  uGhost: { value: new THREE.Color(0.3, 1.0, 0.46) },
});
const plain = (v) => (v?.toArray ? v.toArray() : v);
// the values the GLSL original had when it was deleted (2026-12-05); uNoise
// was the kit’s own texture
const beamValues = (U, uK, uCore, uEdge) => ({ uBeam: 0.4, uCore, uEdge, uK, uNoise: U.uNoise.value, uTime: 3 });

describe('nodes/towns/cirithungol/propsShaders, the twin of Cirith Ungol’s shaders', () => {
  it('exports what the GLSL module exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['beamMaterial', 'ghostMaterial', 'hide', 'shelobRim', 'splashMaterial']);
  });

  it('makes node materials whose uniforms carry the GLSL’s names and values', () => {
    const U = morgulU();
    const cases = [
      ['beamMaterial', [U, { k: 0.8, core: 1.7, edge: 2.6 }], beamValues(U, 0.8, 1.7, 2.6), THREE.FrontSide],
      ['beamMaterial', [U], beamValues(U, 1, 2.2, 3), THREE.FrontSide],
      ['splashMaterial', [U], { uBeam: 0.4, uNoise: U.uNoise.value, uTime: 3 }, THREE.DoubleSide],
    ];
    for (const [k, args, values, side] of cases) {
      const n = nodes[k](...args);
      expect(n.isNodeMaterial, k).toBe(true);
      expect(Object.keys(n.uniforms).sort(), k).toEqual(Object.keys(values));
      for (const u of Object.keys(n.uniforms)) expect(plain(n.uniforms[u].value), `${k}.${u}`).toEqual(values[u]);
      expect([n.transparent, n.depthWrite, n.blending, n.side, n.fog], k).toEqual([true, false, THREE.AdditiveBlending, side, false]);
      expect(n.toneMapped, k).toBe(false);
    }
  });

  it('follows Minas Morgul’s clock and beam, so its update still lands', () => {
    const U = morgulU();
    const a = nodes.beamMaterial(U);
    const b = nodes.splashMaterial(U);
    U.uTime.value = 8;
    U.uBeam.value = 0.9;
    for (const k of ['uTime', 'uBeam']) a.uniforms[k].update({});
    expect([a.uniforms.uTime.value, a.uniforms.uBeam.value]).toEqual([8, 0.9]);
    // (one node a holder, shared by the beam’s layers and the splash)
    expect(b.uniforms.uBeam).toBe(a.uniforms.uBeam);
  });

  it('makes the city’s stone as the GLSL did, its glow on the emissive', () => {
    const U = morgulU();
    const n = nodes.ghostMaterial(U);
    expect(n.isMeshStandardNodeMaterial).toBe(true);
    expect([n.vertexColors, n.roughness, n.metalness]).toEqual([true, 0.82, 0]);
    expect(n.color.getHex()).toBe(0x5c6862);
    expect(n.emissiveNode).toBeTruthy();
    expect(n.customProgramCacheKey()).toContain('cirith-ghost');
  });

  it('hides return the node material for the classic one, as ./props.js uses them', () => {
    const M = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36 });
    const tex = new THREE.Texture();
    const orc = nodes.hide(M(), { tex, nrm: tex, key: 'cirith-orc' });
    const shelob = nodes.hide(M(), {
      tex,
      nrm: tex,
      key: 'cirith-shelob',
      ...nodes.shelobRim(),
    });
    for (const m of [orc, shelob]) {
      expect(m.isMeshStandardNodeMaterial).toBe(true);
      expect(m.roughness).toBe(0.36);
    }
    expect(orc.emissiveNode).toBeFalsy();
    expect(shelob.emissiveNode).toBeTruthy();
    expect(orc.customProgramCacheKey()).not.toBe(shelob.customProgramCacheKey());
    expect(Object.keys(nodes.shelobRim())).toEqual(['extra']);
  });
});
