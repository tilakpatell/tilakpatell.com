import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AIRLESS, ROCK_FILL, ROCK_RELIEF, airless, rock, rockHook, rockMaterial, surge } from './rock';

describe('rock', () => {
  it('the rock material has relief on every tier, low too', () => {
    const high = rockMaterial({ tier: 'high' });
    expect(high.customProgramCacheKey()).toBe('rock');
    expect(high.flatShading).toBe(false);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    high.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('rockPits(vRockObj)');
    expect(shader.vertexShader).toContain('vRockObj = position');
    expect(shader.uniforms.uSeed.value.isVector3).toBe(true);
    // (one switch for every rock's relief: the pace's step 3)
    expect(shader.uniforms.uRockRelief).toBe(ROCK_RELIEF);
    expect(shader.fragmentShader).toContain('* uRockRelief');
    // (the pace's step 3 flattens the light on the pits, not their colour: seen in software GL too)
    expect(shader.fragmentShader).toMatch(/float rockShow = smoothstep\(0\.6, 0\.2, rockPx\);/);
    expect(shader.fragmentShader).toMatch(/float h = .*\* uRockRelief;/);
    // (but the cracks and grit, and their two noises a pixel, still go at step 3: a struggling device's saving)
    expect(shader.fragmentShader).toMatch(/float rockFine = smoothstep\(0\.6, 0\.2, rockPx \* 3\.1\) \* uRockRelief;/);
    expect(shader.fragmentShader).toMatch(/float rockGrain = smoothstep\(0\.6, 0\.2, rockPx \* 8\.3\) \* uRockRelief;/);
    expect(rockMaterial({ tier: 'mid' }).customProgramCacheKey()).toBe('rock');
    const low = rockMaterial({ tier: 'low' });
    expect(low.customProgramCacheKey()).toBe('rock');
    expect(low.flatShading).toBe(false);
    expect(low.roughness).toBe(0.92);
    const lowShader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    low.onBeforeCompile(lowShader);
    expect(lowShader.fragmentShader).toBe(shader.fragmentShader);
    expect(lowShader.uniforms.uRockRelief).toBe(ROCK_RELIEF);
  });

  it('gives stone flown up to its layers, ledges and rifts, a program of its own', () => {
    const mat = rockMaterial({ tier: 'mid', stone: true });
    expect(mat.customProgramCacheKey()).toBe('rock-stone');
    const shader = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('#define ROCK_STONE');
    expect(shader.fragmentShader).toContain('rockLedge');
    expect(shader.fragmentShader).toContain('rockRift');
    // (its layers each their own thickness: the axis warped along itself)
    expect(shader.fragmentShader).toMatch(/float layer = along \* 9\.0 \+ .*noise\(vec3\(along/);
    // (a rock not asked for stone compiles none of it)
    const plain = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    rockMaterial({ tier: 'mid' }).onBeforeCompile(plain);
    expect(plain.fragmentShader).not.toContain('#define ROCK_STONE');
    // (and the low tier's stone is the same program)
    expect(rockMaterial({ tier: 'low', stone: true }).customProgramCacheKey()).toBe('rock-stone');
  });

  it('keeps a moving rock’s grain on it when asked to be still (no instance offset, its own program)', () => {
    const mat = rockMaterial({ tier: 'mid', stone: true, still: true });
    expect(mat.customProgramCacheKey()).toBe('rock-stone-still');
    const shader = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader);
    expect(shader.vertexShader).toContain('#define ROCK_STILL');
    expect(shader.vertexShader).toMatch(/#ifndef ROCK_STILL[\s\S]*instanceMatrix\[3\]/);
    // (a rock not asked keeps its offset by where it is)
    const plain = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    rockMaterial({ tier: 'mid', stone: true }).onBeforeCompile(plain);
    expect(plain.vertexShader).not.toContain('#define ROCK_STILL');
  });

  it('pits a rock material of your own, after the hook it has', () => {
    const mat = new THREE.MeshStandardMaterial({ flatShading: true });
    let before = 0;
    mat.onBeforeCompile = (sh) => {
      before++;
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position);');
    };
    mat.customProgramCacheKey = () => 'deep-debris';
    rockHook(mat, { tier: 'mid' });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader);
    expect(before).toBe(1);
    expect(shader.vertexShader).toContain('vRockObj = position');
    expect(mat.customProgramCacheKey()).toBe('rock-deep-debris');
    expect(mat.flatShading).toBe(false);
  });

  it('is stone on every tier: no metal in it, and lit in its shade by what is round it', () => {
    for (const tier of ['low', 'mid', 'high']) {
      const m = rockMaterial({ tier });
      expect(m.metalness).toBe(0);
      expect(m.userData.fill).toBe(ROCK_FILL);
    }
    const own = rockHook(new THREE.MeshStandardMaterial({ metalness: 0.04 }), { tier: 'low' });
    expect(own.metalness).toBe(0);
    expect(own.userData.fill).toBe(ROCK_FILL);
    // (no fill since 2026-12-14: one sun; the airless light's tests are below)
    expect(ROCK_FILL).toBe(0);
  });

  it('a boulder is finer, shared and cratered; a rock is as it was', () => {
    const plain = rock(11);
    expect(plain.index).toBeNull();
    expect(plain.attributes.position.count).toBe(240); // (an icosphere of 80 faces, as the belt always drew)
    const boulder = rock(53, { craters: true });
    expect(boulder.index).not.toBeNull();
    expect(boulder.index.count / 3).toBe(180);
    // pressed in: some of its points well inside the sphere it was
    const p = boulder.attributes.position;
    let inside = 0;
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) < 0.8) inside++;
    expect(inside).toBeGreaterThan(3);
  });
});

describe('bare rock in a vacuum', () => {
  it('is lit by the sun alone: no fill in its shade', () => {
    expect(ROCK_FILL).toBe(0);
    expect(rockMaterial({ tier: 'low' }).userData.fill).toBe(0);
  });

  it('has no limb darkening with the sun behind the eye, and Lambert’s fall side on', () => {
    // α = 0, so μ0 = μ: the surface term is 2L / 2μ + 0 = 1 / μ over Lambert's μ, the same light at every μ
    const centre = airless(1, 1, 0) * 1;
    const limb = airless(0.2, 0.2, 0) * 0.2;
    expect(limb).toBeCloseTo(centre, 9);
    // far from opposition the surge is all but gone and the Lambert share has grown
    // (the surge is 1 at AIRLESS.norm, where the rock's colour is its colour; over it nearer opposition, under it past)
    expect(surge((AIRLESS.norm * Math.PI) / 180)).toBeCloseTo(1, 9);
    expect(surge(0)).toBeGreaterThan(1.5);
    expect(surge(Math.PI / 2)).toBeGreaterThan(0.6);
    expect(surge(Math.PI / 2)).toBeLessThan(0.85);
    let last = Infinity;
    for (let a = 0; a < Math.PI; a += 0.05) {
      expect(surge(a)).toBeLessThanOrEqual(last);
      expect(surge(a)).toBeGreaterThan(0.6);
      last = surge(a);
    }
  });

  it('teaches the light to the shader on every level, the direct diffuse alone, and takes the sheen off', () => {
    for (const tier of ['low', 'mid', 'high']) {
      const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <lights_physical_pars_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_physical_fragment>' };
      const m = rockMaterial({ tier });
      m.onBeforeCompile(shader, null);
      const f = shader.fragmentShader;
      expect(f, tier).toContain('float rockAirless(vec3 n, vec3 v, vec3 l)');
      expect(f.split('* rockAirless( geometryNormal, geometryViewDir, directLight.direction )').length, tier).toBe(2);
      expect(f, tier).toContain(`material.specularColor = vec3( ${AIRLESS.specular} );`);
      expect(f, tier).not.toContain('#include <lights_physical_pars_fragment>');
      expect(m.customProgramCacheKey(), tier).toContain('rock');
    }
  });
});

describe('a big body’s surface from its mosaic', () => {
  const compile = (material) => {
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader);
    return shader;
  };

  it('reads the map only where one is given, on a program of its own', () => {
    const plain = rockMaterial({ paint: 0, regolith: true });
    expect(compile(plain).fragmentShader).not.toContain('#define ROCK_ALBEDO');
    const map = new THREE.Texture();
    const body = rockMaterial({ paint: 0, regolith: true, albedo: { map, mean: 0.5126 } });
    const shader = compile(body);
    expect(shader.fragmentShader).toContain('#define ROCK_ALBEDO');
    expect(shader.fragmentShader).toContain('/ uAlbedoMean');
    expect(shader.uniforms.uAlbedoMap.value).toBe(map);
    expect(shader.uniforms.uAlbedoMean.value).toBe(0.5126);
    expect(body.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
  });

  it('puts north at the top whether or not the picture was flipped as it went to the chip', () => {
    const flipped = new THREE.Texture();
    flipped.flipY = true;
    const bitmap = new THREE.Texture();
    bitmap.flipY = false;
    expect(compile(rockMaterial({ albedo: { map: flipped, mean: 1 } })).uniforms.uAlbedoNorthUp.value).toBe(1);
    expect(compile(rockMaterial({ albedo: { map: bitmap, mean: 1 } })).uniforms.uAlbedoNorthUp.value).toBe(0);
  });

  it('starts the map at its own west edge: Ceres’ at longitude 0, Vesta’s at -180', () => {
    const map = new THREE.Texture();
    expect(compile(rockMaterial({ albedo: { map, mean: 1 } })).uniforms.uAlbedoWest.value).toBe(0);
    expect(compile(rockMaterial({ albedo: { map, mean: 1, west: -180 } })).uniforms.uAlbedoWest.value).toBe(-0.5);
  });
});

