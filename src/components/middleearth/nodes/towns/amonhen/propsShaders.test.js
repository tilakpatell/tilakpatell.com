import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './propsShaders';

const valueOf = (v) => (v?.toArray ? v.toArray() : v);
// `values`, the GLSL’s uniforms whose names start with u, sorted
const sameUniforms = (n, values) => {
  expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(values));
  for (const k of Object.keys(n.uniforms)) expect(valueOf(n.uniforms[k].value)).toEqual(values[k]);
};
const sameState = (n, state) => expect([n.transparent, n.depthWrite, n.blending, n.side, n.fog]).toEqual(state);
// the kit’s `fall`: the fog’s uniforms and one clock
const clock = () => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  uTime: { value: 0 },
});

// the values the GLSL original had when it was deleted (2026-12-05)
describe('nodes/towns/amonhen/propsShaders, the twin of Amon Hen’s props’ shaders', () => {
  it('exports what the original exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['eyeMaterial', 'fallsMaterial', 'foamMaterial', 'mistMaterial', 'urukMaterial']);
  });

  it('makes the falls, the foam, the mist and the Eye node materials with the GLSL’s uniforms', () => {
    const puff = new THREE.Texture();
    const veil = [true, false, THREE.NormalBlending, THREE.FrontSide];
    const cases = [
      [nodes.fallsMaterial(clock()), { uTime: 0 }, [false, true, THREE.NormalBlending, THREE.FrontSide, true]],
      [nodes.foamMaterial(clock()), { uTime: 0 }, [...veil, true]],
      [nodes.mistMaterial({ ...clock(), uPuff: { value: puff } }), { uPuff: puff, uTime: 0 }, [...veil, true]],
      [nodes.eyeMaterial({ uTime: { value: 2 }, uK: { value: 0.5 } }), { uK: 0.5, uTime: 2 }, [...veil, false]],
    ];
    for (const [n, values, state] of cases) {
      expect(n.isNodeMaterial).toBe(true);
      sameUniforms(n, values);
      sameState(n, state);
    }
    expect(cases[3][0].toneMapped).toBe(false);
  });

  it('keeps the kit’s one clock for the falls, the foam and the mist', () => {
    const fall = clock();
    const falls = nodes.fallsMaterial(fall);
    const foam = nodes.foamMaterial(fall);
    const mist = nodes.mistMaterial({
      ...fall,
      uPuff: { value: new THREE.Texture() },
    });
    falls.uniforms.uTime.value = 3.5;
    expect(foam.uniforms.uTime.value).toBe(3.5);
    expect(mist.uniforms.uTime.value).toBe(3.5);
  });

  it('makes the Uruk-hai’s material a standard node material on the same terms', () => {
    const paint = new THREE.Texture();
    const env = new THREE.Texture();
    const n = nodes.urukMaterial(paint, env);
    expect(n.isNodeMaterial).toBe(true);
    expect(n.isMeshStandardMaterial).toBe(true);
    expect([n.vertexColors, n.roughness, n.metalness, n.envMap, n.envMapIntensity]).toEqual([true, 0.8, 0, env, 0.6]);
    expect(n.customProgramCacheKey()).toContain('amonhen-uruk');
  });
});
