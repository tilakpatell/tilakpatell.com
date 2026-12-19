import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { houseShader } from '../house';
import { BURLEY_FROM, ENV_DIFFUSE_FROM, FILL, FINISH, SHADE_FROM, SPEC_AA, SPECULAR_FROM, discRough, finishShader, shadeLight, teachFinish } from './finish';
import { specularAAValue } from '../surface/compose.js';
import { keyRoughness } from '../../light/realStar.js';

const physical = () => ({ vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });

describe('finishShader', () => {
  it('finds every line it hangs on in this three, under the house look', () => {
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain(BURLEY_FROM);
    const housed = houseShader(physical(), { fog: false });
    expect(housed.fragmentShader).toContain(SHADE_FROM);
    const out = finishShader(housed);
    expect(out.swapped).toEqual({ burley: true, glint: true, f90: true, aa: true, ao: true, shade: true, traced: true, reflected: true, envDiffuse: true });
    expect(THREE.ShaderChunk.lights_fragment_maps).toContain(ENV_DIFFUSE_FROM);
    expect(out.fragmentShader).toContain('getIBLIrradiance( geometryNormal ) * uSlEnvDiffuse');
    expect(out.fragmentShader).toContain('slEclipse( geometryPosition )');
    expect(out.fragmentShader).toContain('slTraced( iblRadiance');
    expect(out.fragmentShader).not.toContain(BURLEY_FROM);
    expect(out.fragmentShader).toContain('slBurley( slNV, dotNL, slLH, material.roughness )');
    expect(out.fragmentShader).toContain('slShade( normal, uLookShadow, uLookRef )');
    expect(out.fragmentShader).toContain('slShadeTint( nView )');
    expect(out.fragmentShader).toContain('slFill( nView )');
    expect(out.vertexShader).toContain('vSlOpen = 1.0 - _ao.x;');
  });
  it('declares everything it uses before it is used', () => {
    const { fragmentShader: fs } = finishShader(houseShader(physical(), { fog: false }));
    for (const name of ['slBurley(', 'slDiscRough(', 'slMultiBounce(', 'slOpen(', 'slLift(', 'slShadeTint(', 'slFill(', 'slShade(', 'slEclipse(', 'slTraced(', 'slCover(']) expect(fs.indexOf(name)).toBeLessThan(fs.lastIndexOf(name));
    expect(fs.indexOf('vec3 slShadeTint')).toBeGreaterThan(fs.indexOf('#include <lights_pars_begin>'));
    expect(fs.indexOf('vec3 slFill')).toBeGreaterThan(fs.indexOf('#include <lights_pars_begin>'));
  });
  it('draws the key’s star as its disc in the direct glint, and no other light', () => {
    expect(THREE.ShaderChunk.lights_physical_pars_fragment).toContain(SPECULAR_FROM);
    const { fragmentShader: fs } = finishShader(physical());
    // (the key alone, told by its way as the traced shadow tells it, takes its star's size at this point)
    expect(fs).toContain('slDisc = ( uSlTrace.x > 0.0 && dot( directLight.direction, uSlKeyDir ) > 0.999 ) ? min( 1.0, uSlStar.w / max( length( uSlStar.xyz - geometryPosition ), 1e-6 ) ) : 0.0;');
    expect(fs).not.toContain(SPECULAR_FROM);
    expect(fs).toContain('slKey.roughness = slDisc > 0.0 ? slDiscRough( material.roughness, slDisc ) : material.roughness;');
    // (set in the directional loop alone: the point and spot loops come before it and see 0)
    const begin = fs.indexOf('slDisc = (');
    expect(fs.indexOf('NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )')).toBeLessThan(begin);
    expect(fs.indexOf('NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )')).toBeLessThan(begin);
    expect(fs.indexOf('NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )')).toBeLessThan(begin);
  });
  it('widens the key’s lobe by the star light’s rule (lib/light/realStar.js’s keyRoughness)', () => {
    for (const rough of [0.05, 0.1, 0.3, 0.6, 1]) {
      for (const [r, d] of [[1437, 150000], [1437, 4 * 1437], [1437, 1.5 * 1437], [1437, 1000]]) {
        expect(discRough(rough, Math.min(1, r / d)), `${rough} ${r} ${d}`).toBeCloseTo(keyRoughness(rough, r, d), 12);
      }
    }
    // (a star too small to see leaves the glint as it was; a near one widens it)
    expect(discRough(0.1, 0)).toBeCloseTo(0.1, 12);
    expect(discRough(0.05, 0.25)).toBeGreaterThan(0.3);
  });
  it('widens the roughness by the shaded normal’s turn and the normal map’s mip, after three’s own, under a switch', () => {
    const { fragmentShader: fs } = finishShader(physical());
    const at = fs.indexOf('vec3 slDu = dFdx( normal );');
    // (after three's roughness, its floor and its geometry's term, before any light reads it)
    expect(at).toBeGreaterThan(fs.indexOf('material.roughness += geometryRoughness;'));
    expect(at).toBeLessThan(fs.indexOf('#include <lights_fragment_begin>') === -1 ? fs.indexOf('getIBLRadiance( geometryViewDir') : fs.indexOf('#include <lights_fragment_begin>'));
    expect(fs).toContain(`min( ${(2 * SPEC_AA.sigma2).toFixed(8)} * ( dot( slDu, slDu ) + dot( slDv, slDv ) ), ${SPEC_AA.kappa.toFixed(4)} )`);
    expect(fs).toContain('#if defined( USE_NORMALMAP_TANGENTSPACE ) && !defined( USE_PACKED_NORMALMAP )');
    expect(fs).toContain('textureLod( normalMap, vNormalMapUv, 0.0 )');
    expect(fs).toContain('mix( material.roughness, sqrt( sqrt( saturate( slA2 * slA2 + slKernel ) ) ), uSlSpecAA )');
    expect(fs).toContain('uniform float uSlSpecAA;');
    expect(FINISH.uSlSpecAA.value).toBe(1);
    // (a Phong or Lambert material has no roughness to widen)
    expect(finishShader({ vertexShader: THREE.ShaderLib.phong.vertexShader, fragmentShader: THREE.ShaderLib.phong.fragmentShader }).swapped.aa).toBe(false);
  });
  it('is Tokuyoshi and Kaplanyan’s kernel, the sum compose.js’s specularAAValue does as numbers', () => {
    expect(SPEC_AA.sigma2).toBeCloseTo(0.15915494, 8);
    expect(SPEC_AA.kappa).toBe(0.18);
    const aa = (r, g2) => specularAAValue(r, g2, { variance: SPEC_AA.sigma2, threshold: SPEC_AA.kappa, floor: 0 });
    // (a flat face keeps its roughness; a polished one turning by a tenth of a radian a pixel goes satin; the clamp
    // holds a silhouette's turn under κ, so a polished edge is never matt)
    expect(aa(0.3, 0)).toBeCloseTo(0.3, 12);
    expect(aa(0.1, 0.02)).toBeGreaterThan(0.25);
    expect(aa(0.1, 0.02)).toBeLessThan(0.3);
    expect(aa(0.1, 100)).toBeCloseTo(SPEC_AA.kappa ** 0.25, 3);
    expect(aa(0.1, 100)).toBeLessThan(0.66);
    // (a rough face hardly moves)
    expect(aa(0.8, 0.02) - 0.8).toBeLessThan(0.01);
  });
  it('leaves a shader without the material lines as it was', () => {
    const plain = { vertexShader: 'void main() {}', fragmentShader: 'void main() {}' };
    const out = finishShader(plain);
    expect(out.vertexShader).toBe(plain.vertexShader);
    expect(Object.values(out.swapped).some(Boolean)).toBe(false);
  });
  it('without the house look, keeps all but the shade', () => {
    expect(finishShader(physical()).swapped).toEqual({ burley: true, glint: true, f90: true, aa: true, ao: true, shade: false, traced: true, reflected: true, envDiffuse: true });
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
  it('reads its fill in the shade from the material, as it is now (none unless asked)', () => {
    const m = new THREE.MeshStandardMaterial();
    teachFinish(m);
    const sh = { uniforms: {}, ...physical() };
    m.onBeforeCompile(sh, null);
    expect(sh.uniforms.uSlFill.value).toBe(0);
    m.userData.fill = 1.2; // (set after it was taught: a Meshy rock's look, laid on a copy)
    expect(sh.uniforms.uSlFill.value).toBe(1.2);
  });
  it('is not carried to a copy', () => {
    const m = new THREE.MeshStandardMaterial();
    teachFinish(m);
    expect(m.clone().userData.spaceLight).toBeUndefined();
  });
});

// the map's light in a rock's shade, as measured on it (2026-12-12, the home belt at mid): the house
// look's shade colour and the probe's irradiance (its L0, linear); the belt's stone's mean albedo
const MAP = { shadow: [0.0561, 0.0545, 0.1529], irradiance: [0.123, 0.145, 0.255], ref: [0.7872, 0.5492, 0.3741] };
const STONE = [0.226, 0.182, 0.139];
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe('shadeLight', () => {
  it('is the house look’s shade alone where a material asks for no fill, capped or not', () => {
    expect(shadeLight({ ...MAP, ref: null, fill: 0 })).toEqual(MAP.shadow);
    expect(shadeLight({ ...MAP, fill: 0 })).toEqual(MAP.shadow);
  });
  it('holds the shade within the cap of the full light, so the soft terminator never rings', () => {
    // (a face turned to a bright lit world: three times the sky's light)
    const bright = shadeLight({ ...MAP, irradiance: MAP.irradiance.map((c) => c * 3), fill: 1.2 });
    expect(luma(bright)).toBeCloseTo(FILL.cap * luma(MAP.ref), 6);
    // (scaled, never its hue: the fill's share of each channel is the uncapped one's)
    const free = shadeLight({ ...MAP, ref: null, irradiance: MAP.irradiance.map((c) => c * 3), fill: 1.2 });
    const k = (bright[0] - MAP.shadow[0]) / (free[0] - MAP.shadow[0]);
    for (const i of [1, 2]) expect((bright[i] - MAP.shadow[i]) / (free[i] - MAP.shadow[i])).toBeCloseTo(k, 6);
    // (a shade already over it is left as it was: the cap only ever takes from the fill)
    const dark = { ...MAP, ref: MAP.ref.map((c) => c * 0.1) };
    expect(shadeLight({ ...dark, fill: 1.2 })).toEqual(MAP.shadow);
  });
  it('gives exactly the shade under a dark probe, never 0/0, whether or not the shade is over the cap', () => {
    const black = [0, 0, 0];
    for (const ref of [MAP.ref, MAP.ref.map((c) => c * 0.1)]) {
      const got = shadeLight({ ...MAP, irradiance: black, ref, fill: 1.2 });
      expect(got).toEqual(MAP.shadow);
      expect(got.every(Number.isFinite)).toBe(true);
    }
  });
  it('lifts stone’s far side out of black, toward grey more than the sky’s blue, and under its lit side', () => {
    const fill = 1.2;
    const lit = shadeLight({ ...MAP, fill }).map((c, i) => c * STONE[i]);
    const bare = MAP.shadow.map((c, i) => c * STONE[i]);
    // (a linear 0.02 is about sRGB 40 before the tone map: read as a hole beside the sky's glow)
    expect(luma(bare)).toBeLessThan(0.012);
    expect(luma(lit)).toBeGreaterThan(0.03);
    // (and still dark rock: the key at its floor, 0.9, on the same stone face on is lit / π)
    expect(luma(lit)).toBeLessThan((0.9 * luma(STONE)) / Math.PI);
    // (the fill's colour half the probe's: the far side reads as stone, not a lilac lump)
    const tint = (c) => c[2] / c[0];
    expect(tint(shadeLight({ ...MAP, fill }))).toBeLessThan(tint(MAP.irradiance));
    expect(FILL.colour).toBeCloseTo(0.5, 5);
  });
});

describe('the star’s shadow edge, an option of the finish', () => {
  it('leaves a material without it compiling to the shader it did, and puts the kernel in with it', async () => {
    const THREE = await import('three');
    const { teachFinish } = await import('./finish');
    const compile = (m) => {
      const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {}, defines: {} };
      m.onBeforeCompile(sh, null);
      return { sh, key: m.customProgramCacheKey() };
    };
    const plain = new THREE.MeshStandardMaterial();
    teachFinish(plain);
    const off = new THREE.MeshStandardMaterial();
    teachFinish(off, { pcss: null });
    const a = compile(plain);
    const b = compile(off);
    expect(b.sh.fragmentShader).toBe(a.sh.fragmentShader);
    expect(b.key).toBe(a.key);
    expect(a.sh.defines.SL_PCSS).toBeUndefined();
    expect(a.key).not.toContain('|pcss');
    const on = new THREE.MeshStandardMaterial();
    teachFinish(on, { pcss: 'low' });
    const c = compile(on);
    expect(c.sh.defines).toMatchObject({ SL_PCSS: '', SL_PCSS_SEARCH: 4, SL_PCSS_FILTER: 6 });
    expect(c.key).toBe(`${a.key}|pcss4.6`);
    expect(on.userData.maskSafe).toBe(true); // (the maskSafe rule kept: nothing moved or discarded)
  });
});

describe('parts of the finish, for a material that wants only some (the galaxy’s ships)', () => {
  it('makes only the swaps asked for: the traced eclipse alone, nothing of the look', () => {
    const all = finishShader(physical());
    const traced = finishShader(physical(), THREE.ShaderChunk, { parts: ['traced'] });
    expect(traced.swapped).toEqual({ burley: false, glint: false, f90: false, aa: false, ao: false, shade: false, traced: true, reflected: false, envDiffuse: false });
    expect(traced.fragmentShader).toContain('slEclipse( geometryPosition )');
    expect(traced.fragmentShader).not.toContain('slBurley( slNV');
    // (nor the glint's disc: a part of its own, `glint`, asked for or not)
    expect(traced.fragmentShader).not.toContain('slDiscRough( material.roughness, slDisc )');
    const glint = finishShader(physical(), THREE.ShaderChunk, { parts: ['glint'] });
    expect(glint.swapped).toEqual({ burley: false, glint: true, f90: false, aa: false, ao: false, shade: false, traced: false, reflected: false, envDiffuse: false });
    expect(glint.fragmentShader).toContain('slDisc = ( uSlTrace.x > 0.0');
    expect(glint.fragmentShader).not.toContain('slEclipse( geometryPosition )');
    // (no parts given: every swap, the shader as it was)
    expect(finishShader(physical(), THREE.ShaderChunk, {}).fragmentShader).toBe(all.fragmentShader);
  });

  it('is taught by teachFinish, named in the program key, and keeps the star’s edge beside it', () => {
    const compile = (m) => {
      const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {}, defines: {} };
      m.onBeforeCompile(sh, null);
      return { sh, key: m.customProgramCacheKey() };
    };
    const whole = new THREE.MeshStandardMaterial();
    teachFinish(whole);
    const some = new THREE.MeshStandardMaterial();
    teachFinish(some, { parts: ['traced'], pcss: 'ultra' });
    const a = compile(whole);
    const b = compile(some);
    expect(b.key).toBe(`${a.key}|parts:traced|pcss16.32`);
    expect(b.sh.fragmentShader).toContain('slEclipse( geometryPosition )');
    expect(b.sh.fragmentShader).not.toContain('slBurley( slNV');
    expect(b.sh.defines).toMatchObject({ SL_PCSS: '' });
    expect(b.sh.uniforms.uSlTrace).toBeDefined();
  });
});
