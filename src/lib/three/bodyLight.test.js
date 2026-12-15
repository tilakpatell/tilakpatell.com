import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BODY, bodyLight, irradiance, sizeOf, sunWrap, sunWrapExact } from './bodyLight';

const middleearth = { colour: '#9fc4ff', density: 1.8, top: 1.05, sunset: '#ffb070' };

describe('the star as a sphere of light (sunWrap)', () => {
  const sizes = [sizeOf(null), sizeOf(middleearth), sizeOf({ top: 1.12 }), 0.2];
  it('holds to the exact light of a sphere, within a fortieth of the sun overhead (Frostbite’s fit)', () => {
    for (const s2 of sizes) for (let c = -1; c <= 1; c += 0.01) expect(Math.abs(sunWrap(c, s2) - sunWrapExact(c, s2))).toBeLessThan(0.025);
  });
  it('is the plain cosine once the whole star is up, and nothing once it is all set', () => {
    for (const s2 of sizes) {
      const r = Math.sqrt(s2);
      for (const c of [r + 0.01, 0.5, 0.9, 1]) expect(sunWrapExact(c, s2)).toBeCloseTo(c, 6);
      expect(sunWrap(1, s2)).toBeCloseTo(1, 6);
      expect(sunWrapExact(-r - 0.01, s2)).toBe(0);
    }
  });
  it('is never under the cosine, never over 1, and grows as the star comes up', () => {
    for (const s2 of sizes) {
      let last = -1;
      for (let c = -1; c <= 1.0001; c += 0.005) {
        const w = sunWrap(c, s2);
        expect(w).toBeGreaterThanOrEqual(Math.max(0, c) - 1e-12);
        expect(w).toBeLessThanOrEqual(1 + 1e-12);
        expect(w).toBeGreaterThanOrEqual(last - 1e-9);
        last = w;
      }
    }
  });
  it('is wider under air: its twilight reaches past where the sun sets on the ground', () => {
    expect(sizeOf(middleearth)).toBeGreaterThan(sizeOf(null));
    expect(sizeOf({ ...middleearth, flat: true })).toBe(sizeOf(null));
    expect(sunWrap(-0.1, sizeOf(middleearth))).toBeGreaterThan(sunWrap(-0.1, sizeOf(null)));
  });
});

describe('the ground’s light (irradiance)', () => {
  const s2 = sizeOf(middleearth);
  it('takes its relief where its sun is up, and none of it on its night side', () => {
    expect(irradiance(0.8, 0.5, s2)).toBeCloseTo(0.5, 6); // (the relief's own, in full sun)
    expect(irradiance(-0.3, 0.9, s2)).toBe(0); // (a slope toward the sun past the terminator: no lit ridge)
    expect(irradiance(0, 0.9, s2)).toBeCloseTo(sunWrap(0, s2), 6);
  });
  it('is between 0 and 1', () => {
    for (let g = -1; g <= 1; g += 0.05) for (let d = -1; d <= 1; d += 0.05) {
      const e = irradiance(g, d, s2);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(1);
    }
  });
});

describe('bodyLight, the hook', () => {
  const compile = (mat) => {
    const lib = THREE.ShaderLib.standard;
    const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
    mat.onBeforeCompile(shader);
    return shader;
  };
  const key = { value: new THREE.Vector3(0, 1, 0) };
  const sun = new THREE.Vector3(1, 0, 0);

  it('turns the key to its own star, in its colour, and drops every other light', () => {
    const mat = new THREE.MeshStandardMaterial();
    const u = bodyLight(mat, { key, sun, hue: [1.2, 1, 0.6], air: middleearth, night: [0.1, 0.1, 0.12] });
    const { fragmentShader, uniforms } = compile(mat);
    expect(uniforms.uKeyW).toBe(key);
    expect(uniforms.uKeySunW.value).toBe(sun);
    expect(u.uBodyHue.value.toArray()).toEqual([1.2, 1, 0.6]);
    expect(fragmentShader).toMatch(/directLight\.direction = normalize\( \( viewMatrix \* vec4\( uKeySunW/);
    expect(fragmentShader).toContain('directLight.color = vec3( 0.0 );'); // (the fill)
    expect(fragmentShader).not.toContain('getLightProbeIrradiance( lightProbe, geometryNormal )');
    expect(fragmentShader).not.toContain('#include <lights_fragment_maps>'); // (no environment)
    expect(fragmentShader).toContain('#define RE_Direct RE_Direct_Body');
    expect(fragmentShader).toContain('#define BODY_HUE');
    expect(fragmentShader).toContain('uBodyNight * nightOf(');
    expect(mat.customProgramCacheKey()).toBe('sun-body-hue');
    // (its shade its own, not the house look's)
    expect(mat.userData.noHouse).toBe(true);
  });
  it('takes the sun’s vector a hook before it gave, and composes with its key', () => {
    const mat = new THREE.MeshStandardMaterial();
    const own = { value: new THREE.Vector3(0, 0, 1) };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uKeySunW = own;
    };
    mat.customProgramCacheKey = () => 'air';
    bodyLight(mat, { key, sun });
    const { uniforms, fragmentShader } = compile(mat);
    expect(uniforms.uKeySunW).toBe(own);
    expect(fragmentShader).not.toContain('#define BODY_HUE');
    expect(fragmentShader).toContain('vec3 irradiance = vec3( 0.0 );');
    expect(mat.customProgramCacheKey()).toBe('sun-body-dark-air');
  });
  it('a world with no air is lit by a star its own size', () => {
    const u = bodyLight(new THREE.MeshStandardMaterial(), { key, sun });
    expect(u.uBodySun2.value).toBeCloseTo(BODY.airless ** 2, 12);
  });
  it('leaves its dusk to its air’s (planetShading.js’s duskLight): the key is not thinned here', () => {
    const mat = new THREE.MeshStandardMaterial();
    bodyLight(mat, { key, sun, air: middleearth });
    const { fragmentShader } = compile(mat);
    expect(fragmentShader).not.toMatch(/directLight\.color \*= .*[Tt]hrough/);
  });
});

describe('bodyLight’s BODY_SHADE, what stands between a world and its star', () => {
  const compile = (mat) => {
    const lib = THREE.ShaderLib.standard;
    const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
    mat.onBeforeCompile(shader);
    return shader;
  };
  it('times the star’s light by bodyShade where a hook before it defines one, and only the star’s', () => {
    const mat = new THREE.MeshStandardMaterial();
    bodyLight(mat, { key: { value: new THREE.Vector3(0, 1, 0) }, sun: new THREE.Vector3(1, 0, 0) });
    const { fragmentShader } = compile(mat);
    const keyed = fragmentShader.indexOf('directLight.color *= uKeyShare');
    const shade = fragmentShader.indexOf('directLight.color *= bodyShade( uKeySunW );');
    const fill = fragmentShader.indexOf('directLight.color = vec3( 0.0 );');
    expect(keyed).toBeGreaterThan(0);
    expect(shade).toBeGreaterThan(keyed);
    expect(fill).toBeGreaterThan(shade);
    expect(fragmentShader.slice(keyed, fill)).toContain('#ifdef BODY_SHADE');
  });
});
