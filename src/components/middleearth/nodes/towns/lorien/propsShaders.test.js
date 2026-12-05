import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';

// the kit’s K.water: the fog’s uniforms, the clock, the night it shares
const kitWater = () => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  uTime: { value: 3 },
  uNight: { value: 0.25 },
});
const mirrorUniforms = (water) => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  uTime: { value: 1.5 },
  uK: { value: 0.4 },
  uKind: { value: 2 },
  uNight: water.uNight,
  uShire: { value: new THREE.Texture() },
});
// the values the GLSL original had when it was deleted (2026-12-05): its
// exports here, and in the test below each material’s own uniforms (its u…)
// and its [transparent, depthWrite, side, fog, toneMapped]
const GLSL_EXPORTS = ['basinWaterMaterial', 'fallSheetMaterial', 'glowByColour', 'mirrorWaterMaterial'];

describe('nodes/towns/lorien/propsShaders, the twin of Lothlórien’s shaders', () => {
  it('exports what the GLSL module exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(GLSL_EXPORTS);
  });

  it('makes node materials whose uniforms carry the GLSL’s names and values', () => {
    const water = kitWater();
    const mirror = mirrorUniforms(water);
    // (the mirror’s map the very one it was handed)
    const pairs = [
      ['basinWaterMaterial', water, { uNight: 0.25, uTime: 3 }, [true, false, THREE.FrontSide, true, true]],
      ['fallSheetMaterial', water, { uNight: 0.25, uTime: 3 }, [true, false, THREE.DoubleSide, true, true]],
      ['mirrorWaterMaterial', mirror, { uK: 0.4, uKind: 2, uNight: 0.25, uShire: mirror.uShire.value, uTime: 1.5 }, [false, true, THREE.FrontSide, true, true]],
    ].map(([k, u, want, flags]) => [k, nodes[k](u), want, flags]);
    for (const [k, n, want, flags] of pairs) {
      expect(n.isNodeMaterial, k).toBe(true);
      expect(Object.keys(n.uniforms).sort(), k).toEqual(Object.keys(want).sort());
      for (const u of Object.keys(n.uniforms)) expect(n.uniforms[u].value, `${k}.${u}`).toBe(want[u]);
      expect([n.transparent, n.depthWrite, n.side, n.fog, n.toneMapped], k).toEqual(flags);
    }
  });

  it('follows the kit’s clock and night, so its tick and setNight still land', () => {
    const water = kitWater();
    const basin = nodes.basinWaterMaterial(water);
    const fall = nodes.fallSheetMaterial(water);
    const mirror = nodes.mirrorWaterMaterial(mirrorUniforms(water));
    water.uTime.value = 9;
    water.uNight.value = 1;
    for (const m of [basin, fall, mirror]) for (const k of ['uTime', 'uNight']) m.uniforms[k].update({});
    expect([basin.uniforms.uTime.value, basin.uniforms.uNight.value]).toEqual([9, 1]);
    // (one node a holder: the basin and the falling sheet share it)
    expect(fall.uniforms.uTime).toBe(basin.uniforms.uTime);
    expect(mirror.uniforms.uNight).toBe(basin.uniforms.uNight);
    expect(mirror.uniforms.uTime).not.toBe(basin.uniforms.uTime);
  });

  it('glows by colour on the node material it returns, as ./props.js uses it', () => {
    const M = (o) =>
      new THREE.MeshStandardMaterial({
        roughness: 0.8,
        emissiveIntensity: 0.4,
        ...o,
      });
    const lit = nodes.glowByColour(M({ vertexColors: true }));
    const plain = nodes.glowByColour(M({ vertexColors: false }));
    expect(lit.isMeshStandardNodeMaterial).toBe(true);
    expect([lit.roughness, lit.emissiveIntensity]).toEqual([0.8, 0.4]);
    expect(lit.emissiveNode).toBeTruthy();
    // (#ifdef USE_COLOR: no vertex colours, nothing changed)
    expect(plain.emissiveNode).toBeFalsy();
    expect(lit.customProgramCacheKey()).toContain('lorien-glow');
  });
});
