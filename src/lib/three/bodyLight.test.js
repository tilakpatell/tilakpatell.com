import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AIR_GLSL, BODY, airMass, bodyLight, chapman, extinctionOf, irradiance, scaleOf, sizeOf, sunWrap, sunWrapExact, through } from './bodyLight';

const middleearth = { colour: '#9fc4ff', density: 1.8, top: 1.05, sunset: '#ffb070' };
const linear = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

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

describe('the light through the air (Chapman, Beer and Lambert)', () => {
  const x = scaleOf(middleearth);
  it('crosses one air straight up and √(πx/2) along the ground', () => {
    expect(chapman(x, 1)).toBeCloseTo(1, 12);
    expect(chapman(x, 0)).toBeCloseTo(Math.sqrt((Math.PI * x) / 2), 12);
    expect(airMass(x, 0, 1)).toBeCloseTo(1, 12);
    expect(airMass(x, 0.02, 1)).toBeCloseTo(Math.exp(-0.02 * x), 12);
  });
  it('crosses more the lower the sun, and past its horizon, more again', () => {
    let last = 0;
    for (let mu = 1; mu >= -0.3; mu -= 0.01) {
      const m = airMass(x, 0.01, mu);
      expect(m).toBeGreaterThanOrEqual(last - 1e-9);
      last = m;
    }
    // (and stays a number with the ground in the way: as good as no light, not 0 × ∞)
    expect(Number.isFinite(airMass(x, 0, -1))).toBe(true);
  });
  it('lights the ground at noon as the maps were painted, and in its sunset colour at dusk', () => {
    expect(through(1, middleearth)).toEqual([1, 1, 1]);
    const dusk = through(BODY.dusk, middleearth);
    linear(middleearth.sunset).forEach((c, i) => expect(dusk[i]).toBeCloseTo(c, 6));
    for (const mu of [0, 0.02, 0.1, 0.5]) for (const v of through(mu, middleearth)) expect(v).toBeGreaterThan(0);
  });
  it('lets the light through whole where a world has no air, or a cartoon’s', () => {
    expect(extinctionOf(null).ext).toEqual([0, 0, 0]);
    expect(extinctionOf({ ...middleearth, flat: true }).ext).toEqual([0, 0, 0]);
    expect(through(0, null)).toEqual([1, 1, 1]);
  });
  it('writes the same numbers in its GLSL', () => {
    expect(AIR_GLSL).toContain(`sqrt(${(Math.PI / 2).toFixed(16)} * x)`);
    expect(AIR_GLSL).toContain(`min(-low * x, ${BODY.deep.toFixed(1)})`);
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
  it('a world with no air is lit by a star its own size, and nothing thins its light', () => {
    const u = bodyLight(new THREE.MeshStandardMaterial(), { key, sun });
    expect(u.uBodySun2.value).toBeCloseTo(BODY.airless ** 2, 12);
    expect(u.uBodyExt.value.toArray()).toEqual([0, 0, 0]);
  });
});
