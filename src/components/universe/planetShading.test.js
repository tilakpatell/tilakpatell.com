import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CLOUD_SHADE, DETAIL_BUMP, GLOSS_FLOOR, GLOSS_POW, NIGHT_LIGHT, airGlow, cloudShade, ditherShade, duskLight, duskOf, groundHooks, halo, takesDusk } from './planetShading';
import { KEY, WORLD_LIGHT } from './lighting';
import { NIGHT, nightLight } from '../../lib/three/nightSide';

// what three's physical shader becomes with a material's hooks run on it
const compiled = (mat) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  mat.onBeforeCompile(shader, null);
  return shader;
};
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe('a planet’s night side', () => {
  it('takes the sky’s light on its ground, and its rim a ring of light with its sun behind it', () => {
    const mat = airGlow(new THREE.MeshStandardMaterial(), '#88aaff');
    const s = compiled(mat);
    expect(s.fragmentShader).toContain('float nightOf(float ndl)');
    expect(s.fragmentShader).toContain('totalEmissiveRadiance += diffuseColor.rgb * uNightLight * nightOf(day);');
    expect(s.fragmentShader).toContain('backlitOf(dot(-normalize(vViewPosition), sunV))');
    expect(s.uniforms.uNightLight.value.toArray()).toEqual(NIGHT_LIGHT);
    expect(mat.customProgramCacheKey()).toContain('dusk');
    // (the halo, the air on low, rings too)
    expect(halo(1, '#88aaff', [16, 8]).material.fragmentShader).toContain(`${NIGHT.rim.toFixed(2)} * backlitOf(dot(-normalize(vV), vL))`);
  });

  it('is a fiftieth of the full sun three’s Lambert gives, dimmer than the dimmest day side a world far from its star gets', () => {
    expect(NIGHT_LIGHT).toEqual(nightLight(KEY / Math.PI));
    expect(luma(NIGHT_LIGHT)).toBeCloseTo((NIGHT.share * KEY) / Math.PI, 6);
    expect(NIGHT.share).toBeLessThan(WORLD_LIGHT.least);
  });

  it('stays the darkest green under Dot Matrix’s dither, a program of its own', () => {
    const plain = airGlow(new THREE.MeshStandardMaterial(), '#9bbc0f');
    const mat = new THREE.MeshStandardMaterial();
    ditherShade(mat, { palette: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] });
    airGlow(mat, '#9bbc0f');
    const s = compiled(mat);
    expect(s.fragmentShader).not.toContain('uNightLight * nightOf');
    expect(s.fragmentShader).toContain('backlitOf(');
    expect(mat.customProgramCacheKey()).not.toContain('dusk');
    expect(mat.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
  });
});

describe('the dusk on a world’s ground', () => {
  const air = { colour: '#9fc4ff', density: 1.8, top: 1.05, sunset: '#ffb070' };
  it('leaves noon as it was, warms the terminator and leaves the night to the fill', () => {
    expect(duskOf(air, 1).every((v) => Math.abs(v - 1) < 1e-9)).toBe(true);
    const edge = duskOf(air, 0.03);
    expect(edge[0]).toBeGreaterThan(edge[1]);
    expect(edge[1]).toBeGreaterThan(edge[2]);
    expect(edge.every((v) => v > 0 && v <= 1)).toBe(true);
    expect(duskOf(air, -0.5)).toEqual([1, 1, 1]);
  });

  it('is a world with real air, never one drawn in flat colour', () => {
    expect(takesDusk({ id: 'middleearth', air })).toBe(true);
    expect(takesDusk({ id: 'marvel', air })).toBe(false);
    expect(takesDusk({ id: 'rickmorty', air: { ...air, flat: true } })).toBe(false);
    expect(takesDusk({ id: 'gaming', air: null })).toBe(false);
  });

  it('hooks the ground’s direct light, with a key of its own', () => {
    const mat = new THREE.MeshStandardMaterial();
    const u = duskLight(mat, air);
    expect(mat.customProgramCacheKey()).toBe('dusk');
    expect(u.uDuskNoon.value.x).toBeGreaterThan(0.8);
    const shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <aomap_fragment>' };
    mat.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('reflectedLight.directDiffuse *= dusk');
    expect(shader.uniforms.uDuskExt).toBe(u.uDuskExt);
  });
});

describe('the faces answer the light', () => {
  it('a cloud layer darkens toward the terminator by its own thickness', () => {
    const mat = new THREE.MeshStandardMaterial();
    const u = cloudShade(mat);
    expect(mat.customProgramCacheKey()).toBe('cloud-shade');
    const shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <aomap_fragment>' };
    mat.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain(`1.0 - ${CLOUD_SHADE.toFixed(2)} * diffuseColor.a`);
    expect(shader.uniforms.uCloudSun).toBe(u.uCloudSun);
  });

  it('the ground’s detail is relief too, near, and a sea’s gloss has a floor', () => {
    const mat = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    groundHooks(mat, { clouds: null, alpha: false, detail: true, rough: new THREE.Texture() });
    const shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
    mat.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain(`max(pow(roughnessFactor, ${GLOSS_POW.toFixed(2)}), ${GLOSS_FLOOR.toFixed(2)})`);
    expect(shader.fragmentShader).toContain(`* ${DETAIL_BUMP.toFixed(2)} * k`);
    // (a broad sheen: rough enough that the sun on a sea is no point, smooth enough to shine)
    expect(GLOSS_FLOOR).toBeGreaterThan(0.25);
    expect(GLOSS_FLOOR).toBeLessThan(0.45);
    // (none without the detail)
    const flat = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    groundHooks(flat, { clouds: null, alpha: false, detail: false, rough: new THREE.Texture() });
    const s2 = { uniforms: {}, fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
    flat.onBeforeCompile(s2);
    expect(s2.fragmentShader).not.toContain('DETAIL');
    expect(s2.fragmentShader).not.toContain('dFdx(hd)');
  });
});
