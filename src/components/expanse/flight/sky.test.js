import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSky, skyDefines } from './sky';
import { noonOf, skyLookOf } from './skyLook';
import { createFlightScene } from './scene';
import { planetSpecOf } from './planets';
import { planetsOf } from '../../../lib/land/flight/planetSpec';
import { STRIP } from './look';
import { skyDome } from './dome';

const XIEEQUU = 'e:-13,-19:0:1';
const STAR = { color: '#fff4ea', size: 160 };
const spec = planetSpecOf(XIEEQUU);
const lookOf = (sky = {}) => skyLookOf({ ...spec, sky: { ...spec.sky, ...sky } }, { star: STAR });
// a '#rrggbb' as the screen's numbers
const shown = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

describe('a generated planet’s sky, drawn', () => {
  it('draws what the tier can: finer noise, lit clouds and a veil as it rises', () => {
    const look = lookOf({ rings: false, moons: 0 });
    expect(skyDefines(look, 'low')).toEqual({ SKY_OCTAVES: 3 });
    expect(skyDefines(look, 'mid')).toEqual({ SKY_OCTAVES: 4, SKY_LIT: '' });
    expect(skyDefines(look, 'high')).toEqual({ SKY_OCTAVES: 5, SKY_LIT: '', SKY_VEIL: '' });
    expect(skyDefines(look, 'ultra')).toEqual(skyDefines(look, 'high'));
    expect(skyDefines(look)).toEqual(skyDefines(look, 'mid'));
    expect(Object.keys(skyDefines(lookOf({ rings: true, moons: 3 }), 'low')).sort()).toEqual(['SKY_MOONS', 'SKY_OCTAVES', 'SKY_RINGS']);
  });

  it('draws a binary’s other stars where the look says, only where it has them', () => {
    const companions = [{ color: '#ffd2a1', angle: 0.3, side: 1, k: 0.25 }];
    const look = skyLookOf({ ...spec, sky: { ...spec.sky, rings: false, moons: 0 } }, { star: { ...STAR, companions } });
    expect(skyDefines(look, 'low')).toEqual({ SKY_OCTAVES: 3, SKY_COMPANIONS: '' });
    const sky = createSky(look);
    const u = sky.mesh.material.uniforms;
    expect(u.uCompCount.value).toBe(1);
    expect(u.uComps.value[0].toArray()).toEqual([...look.companions[0].dir, look.companions[0].size]);
    expect(u.uCompCols.value[0].w).toBe(look.companions[0].glow);
    expect(sky.mesh.material.fragmentShader).toContain('uComps[i]');
    expect(createSky(lookOf()).mesh.material.uniforms.uComps).toBeUndefined();
    sky.mesh.geometry.dispose();
    sky.mesh.material.dispose();
  });

  it('hands the house’s fog the dome’s own horizon, in the screen’s numbers', () => {
    const look = lookOf();
    const sky = createSky(look, { tier: 'high' });
    const u = sky.mesh.material.uniforms;
    // (the fog mixes after the tone map, in what the screen shows: the numbers go unconverted)
    for (const [got, hex] of [[sky.air.low, look.low], [sky.air.high, look.high], [sky.air.halo, look.halo]]) {
      const want = shown(hex);
      expect(got.r).toBeCloseTo(want[0], 5);
      expect(got.g).toBeCloseTo(want[1], 5);
      expect(got.b).toBeCloseTo(want[2], 5);
    }
    // the dome's own two colours are the scene's (an occurrence tints them), shown by the shader
    expect(u.uLow.value.getHexString()).toBe(look.low.slice(1));
    expect(u.uHigh.value.getHexString()).toBe(look.high.slice(1));
    expect(u.uHalo.value).toBe(sky.air.halo);
    expect(sky.air.below).toBe(look.below);
    expect(u.uBelow.value).toBe(look.below);
    // the fog's sky, word for word, before anything else is drawn
    const frag = sky.mesh.material.fragmentShader;
    expect(frag).toContain('vec3 c = y < 0.0 ? low * uBelow : mix(low, high, sqrt(y));');
    expect(frag).toContain('c += uHalo * pow(max(mu, 0.0), 6.0);');
    expect(sky.mesh.material.fog).toBe(false);
    sky.mesh.geometry.dispose();
    sky.mesh.material.dispose();
  });

  it('puts the sun where the look says, and a rogue’s light in its place', () => {
    const look = lookOf();
    const sky = createSky(look);
    expect(sky.sunDir.toArray()).toEqual(look.sun.dir);
    expect(sky.mesh.material.uniforms.uSun.value.x).toBe(look.sun.size);
    const rogue = createSky(skyLookOf(spec, { star: null }));
    expect(rogue.mesh.material.uniforms.uSun.value.x).toBe(0);
    expect(rogue.mesh.material.uniforms.uNight.value.x).toBeGreaterThan(0.4);
    sky.tick(12);
    expect(sky.mesh.material.uniforms.uNight.value.w).toBe(12);
  });

  it('lights the ground a little from a binary’s brightest companion over the horizon, and from none without', () => {
    // (a trinary's planet, come down under its noon: its companions up with its sun)
    const trinary = planetSpecOf('e:-15,-21:9:0');
    const noon = noonOf(trinary);
    const view = createFlightScene({ spec: { ...trinary, round: { ...trinary.round, at: noon, noon } }, palette: STRIP, tier: 'low' });
    const second = view.skyLook.light.second;
    expect(view.skyLook.companions).toHaveLength(2);
    expect(second).not.toBeNull();
    const lights = [];
    view.scene.traverse((o) => o.isDirectionalLight && lights.push(o));
    expect(lights).toHaveLength(2);
    const lit = lights.find((o) => o !== view.sun);
    expect(lit.intensity).toBe(second.strength);
    expect(lit.color.getHexString()).toBe(new THREE.Color(second.colour).getHexString());
    // (a lone star's planet: star.test.js's)
    const plain = createFlightScene({ spec: planetSpecOf('e:-14,-20:0:0'), palette: STRIP, tier: 'low' });
    const none = [];
    plain.scene.traverse((o) => o.isDirectionalLight && none.push(o));
    expect(plain.skyLook.light.second).toBeNull();
    expect(none).toEqual([plain.sun]);
  });

  it('lights the flight and fogs it by the look, on a generated planet only', () => {
    const view = createFlightScene({ spec, palette: STRIP, tier: 'high' });
    const look = view.skyLook;
    expect(view.sun.intensity).toBe(look.light.strength);
    expect(view.hemi.intensity).toBe(look.light.skyStrength);
    expect(view.sun.color.getHexString()).toBe(look.light.colour.slice(1));
    expect(view.scene.fog.color.getHexString()).toBe(look.low.slice(1));
    expect(view.sunDir.toArray()).toEqual(look.light.dir);
    expect(view.air.sunDir.toArray()).toEqual(look.sun.dir);
    expect(view.air.halo.isColor).toBe(true);
    view.dispose();
    // Hoth: the light, the fog and the fog's sky it always had
    const hoth = planetSpecOf('hoth');
    const old = createFlightScene({ spec: hoth, palette: STRIP });
    expect(old.skyLook).toBe(null);
    expect(old.sun.intensity).toBe(2.2);
    expect(old.hemi.intensity).toBe(1.7);
    expect(old.scene.fog.color.equals(new THREE.Color(hoth.palette.skyLow))).toBe(true);
    expect(old.air.sunDir).toBe(old.sunDir);
    expect(Object.keys(old.air).sort()).toEqual(['high', 'low', 'sunDir']);
    old.dispose();
  });

  it('hands the house’s fog the authored horizon in the screen’s numbers too, so no band lies along it', () => {
    // (the fog mixes after the tone map: handed the scene's numbers, the far ground fogged darker
    // than the dome it met. The dome, the light and the scene's fog are the named worlds' own still)
    const roster = planetsOf().map((w) => planetSpecOf(w.id, { handMade: true }));
    expect(roster.length).toBe(37);
    expect(roster.every((world) => skyLookOf(world, {}) === null)).toBe(true);
    for (const world of roster) {
      const { skyLow, skyHigh, low } = world.palette;
      for (const hex of [skyLow ?? low, skyHigh ?? STRIP[3]]) expect(hex, world.id).toMatch(/^#[0-9a-f]{6}$/i);
    }
    for (const id of ['hoth', 'tatooine']) {
      const world = planetSpecOf(id);
      const view = createFlightScene({ spec: world, palette: STRIP });
      const p = world.palette;
      for (const [got, hex] of [[view.air.low, p.skyLow ?? p.low], [view.air.high, p.skyHigh ?? STRIP[3]]]) {
        const want = shown(hex);
        expect(got.r).toBeCloseTo(want[0], 5);
        expect(got.g).toBeCloseTo(want[1], 5);
        expect(got.b).toBeCloseTo(want[2], 5);
      }
      // (and not the scene's: the two differ for any colour that is not black or white)
      expect(view.air.low.equals(new THREE.Color(p.skyLow ?? p.low))).toBe(false);
      expect(view.scene.fog.color.equals(new THREE.Color(p.skyLow ?? p.low))).toBe(true);
      view.dispose();
    }
  });
});

describe('a dome drawn into a frame of scene light', () => {
  it('writes the light that maps to its colours, at the exposure it is handed; the sky baked as the light is left alone', () => {
    const shown = { value: 1 };
    const look = lookOf({ rings: false, moons: 0 });
    const plain = createSky(look);
    const lit = createSky(look, { shown });
    expect(plain.mesh.material.defines.SKY_HDR).toBeUndefined();
    expect(plain.mesh.material.fragmentShader).not.toContain('vec3 shownLight(');
    expect(lit.mesh.material.defines.SKY_HDR).toBe('');
    expect(lit.mesh.material.uniforms.uShown).toBe(shown);
    const fs = lit.mesh.material.fragmentShader;
    expect(fs).toContain('vec3 shownLight(vec3 c, float exposure)');
    expect(fs.indexOf('vec3 shownLight(')).toBeLessThan(fs.indexOf('c = shownLight(max(c, vec3(0.0)), uShown);'));
    expect(lit.envMaterial.defines.SKY_HDR).toBeUndefined();
  });

  it('does the same for an authored world’s gradient and its suns, in the encode’s place', () => {
    const shown = { value: 1 };
    const plain = skyDome('#c9b28a', '#4a78c0', { suns: [{ az: 1, el: 0.4, size: 0.02, color: '#fff0d0' }] });
    const lit = skyDome('#c9b28a', '#4a78c0', { suns: [{ az: 1, el: 0.4, size: 0.02, color: '#fff0d0' }] }, shown);
    expect(plain.material.fragmentShader).toContain('#include <colorspace_fragment>');
    expect(lit.material.fragmentShader).not.toContain('#include <colorspace_fragment>');
    expect(lit.material.fragmentShader).toContain('gl_FragColor.rgb = displayLight(gl_FragColor.rgb, uShown);');
    expect(lit.material.uniforms.uShown).toBe(shown);
  });

  it('is the scene’s when the flight draws through a chain, and not otherwise', () => {
    const direct = createFlightScene({ spec, palette: STRIP, tier: 'low' });
    const chained = createFlightScene({ spec, palette: STRIP, tier: 'low', hdr: true });
    expect(direct.shown).toBe(null);
    expect(chained.shown).toEqual({ value: 1 });
    expect(chained.sky.material.uniforms.uShown).toBe(chained.shown);
    direct.dispose();
    chained.dispose();
  });
});
