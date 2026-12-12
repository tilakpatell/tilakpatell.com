import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { houseShader } from '../house';
import { BURLEY_FROM, FINISH, SHADE_FROM, finishShader, teachFinish } from './finish';

const physical = () => ({ vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });

describe('finishShader', () => {
  it('finds every line it hangs on in this three, under the house look', () => {
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain(BURLEY_FROM);
    const housed = houseShader(physical(), { fog: false });
    expect(housed.fragmentShader).toContain(SHADE_FROM);
    const out = finishShader(housed);
    expect(out.swapped).toEqual({ burley: true, f90: true, ao: true, shade: true });
    expect(out.fragmentShader).not.toContain(BURLEY_FROM);
    expect(out.fragmentShader).toContain('slBurley( slNV, dotNL, slLH, material.roughness )');
    expect(out.fragmentShader).toContain('slShadeTint( normal )');
    expect(out.vertexShader).toContain('vSlOpen = 1.0 - _ao.x;');
  });
  it('declares everything it uses before it is used', () => {
    const { fragmentShader: fs } = finishShader(houseShader(physical(), { fog: false }));
    for (const name of ['slBurley(', 'slMultiBounce(', 'slOpen(', 'slLift(', 'slShadeTint(']) expect(fs.indexOf(name)).toBeLessThan(fs.lastIndexOf(name));
    expect(fs.indexOf('vec3 slShadeTint')).toBeGreaterThan(fs.indexOf('#include <lights_pars_begin>'));
  });
  it('leaves a shader without the material lines as it was', () => {
    const plain = { vertexShader: 'void main() {}', fragmentShader: 'void main() {}' };
    const out = finishShader(plain);
    expect(out.vertexShader).toBe(plain.vertexShader);
    expect(Object.values(out.swapped).some(Boolean)).toBe(false);
  });
  it('without the house look, keeps all but the shade', () => {
    expect(finishShader(physical()).swapped).toEqual({ burley: true, f90: true, ao: true, shade: false });
  });
});

describe('teachFinish', () => {
  it('teaches a lit material once, with its own lift and the baked occlusion where asked', () => {
    const m = new THREE.MeshStandardMaterial();
    expect(teachFinish(m, { ao: true, lift: 1.25 })).toBe(true);
    expect(teachFinish(m, { ao: true, lift: 1.25 })).toBe(false);
    expect(m.defines.SL_AO).toBe('');
    expect(m.customProgramCacheKey()).toContain('|spaceLight');
    const sh = { uniforms: {}, ...physical() };
    m.onBeforeCompile(sh, null);
    expect(sh.uniforms.uSlLift.value).toBe(1.25);
    expect(sh.uniforms.uSlBurley).toBe(FINISH.uSlBurley);
  });
  it('leaves an unlit material, and a model with no bake, as they are', () => {
    expect(teachFinish(new THREE.MeshBasicMaterial())).toBe(false);
    const m = new THREE.MeshStandardMaterial();
    teachFinish(m);
    expect(m.defines?.SL_AO).toBeUndefined();
  });
  it('keeps what it was taught before, run first', () => {
    const m = new THREE.MeshStandardMaterial();
    let ran = 0;
    m.onBeforeCompile = () => (ran += 1);
    m.customProgramCacheKey = () => 'livery';
    teachFinish(m);
    m.onBeforeCompile({ uniforms: {}, ...physical() }, null);
    expect(ran).toBe(1);
    expect(m.customProgramCacheKey()).toBe('livery|spaceLight');
  });
  it('leaves a material the depth cover could take still to be taken, and one it could not as it was', () => {
    const plain = new THREE.MeshStandardMaterial();
    teachFinish(plain);
    expect(plain.userData.maskSafe).toBe(true);
    const said = new THREE.MeshStandardMaterial();
    said.onBeforeCompile = () => {};
    said.userData.maskSafe = true;
    teachFinish(said);
    expect(said.userData.maskSafe).toBe(true);
    const moved = new THREE.MeshStandardMaterial();
    moved.onBeforeCompile = () => {}; // (someone's hook that may move its vertices)
    teachFinish(moved);
    expect(moved.userData.maskSafe).toBeUndefined();
  });
  it('is not carried to a copy', () => {
    const m = new THREE.MeshStandardMaterial();
    teachFinish(m);
    expect(m.clone().userData.spaceLight).toBeUndefined();
  });
});
