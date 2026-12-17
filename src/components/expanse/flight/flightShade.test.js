import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HORIZON_LINE, LIFT, SHADOW_LINE, SUN_LOOP, shadowFilter, teachShade } from './flightShade';
import { CONTACT, FLOOR, PENUMBRA, SUN_HALF } from './sunShadowRules';

// a material's fragment shader as three hands it to the hook, its includes still to be written out
const compiled = (material) => {
  const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <shadowmap_pars_fragment>\n#include <lights_fragment_begin>\n#include <aomap_fragment>' };
  material.onBeforeCompile(sh, null);
  return sh;
};

describe('what the flight’s light adds to a shader', () => {
  afterEach(() => shadowFilter(null));

  it('finds the lines of three’s light loop it changes', () => {
    const chunk = THREE.ShaderChunk.lights_fragment_begin;
    for (const line of [HORIZON_LINE, SHADOW_LINE, SUN_LOOP]) expect(chunk).toContain(line);
    // (and what the squares' filter reads of three's shadow chunk)
    const pars = THREE.ShaderChunk.shadowmap_pars_fragment;
    for (const name of ['sunShadowMatrix', 'sunShadowCascade', 'vSunShadowWorldPosition', 'vSunShadowWorldNormal', 'vogelDiskSample', 'interleavedGradientNoise', 'SUN_LIGHT_CASCADES']) expect(pars).toContain(name);
  });

  it('lays the sun’s two squares on the sun’s own light, with the level’s samples and one edge in metres, and leaves the black light’s loop out', () => {
    shadowFilter({ taps: 8, penumbra: PENUMBRA, search: 4 });
    const m = new THREE.MeshStandardMaterial();
    expect(teachShade(m)).toBe(true);
    const { fragmentShader: f } = compiled(m);
    expect(f).toContain('float flightSunShadow(');
    expect(f).toContain('UNROLLED_LOOP_INDEX == 0 && directLight.visible && receiveShadow ) directLight.color *= flightSunShadow( sunShadowMap[ 0 ], sunLightShadows[ 0 ], 0 )');
    expect(f).toContain('vogelDiskSample(k, 8, phi)');
    // (the edge by the gap: the search for the casters, and the edge clamped from contact to the widest)
    expect(f).toContain('vogelDiskSample(k, 4, phi + 1.7)');
    expect(f).toContain(`clamp(gap * ${SUN_HALF.toFixed(6)}, ${CONTACT.toFixed(4)}, ${PENUMBRA.toFixed(4)})`);
    expect(f).toContain('half_ < pen');
    expect(f).toContain(`: ${FLOOR.toFixed(2)};`);
    expect(f).toContain(`${LIFT.toFixed(2)} * texel`);
    expect(f).not.toContain(SUN_LOOP);
    // (the squares come after the sun's own line, so its light is there to cut)
    expect(f.indexOf('flightSunShadow( sunShadowMap')).toBeGreaterThan(f.indexOf(HORIZON_LINE));
  });

  it('takes the filter set as the program is made, and keys the program by it', () => {
    const m = new THREE.MeshStandardMaterial();
    teachShade(m);
    const none = m.customProgramCacheKey();
    expect(compiled(m).fragmentShader).not.toContain('flightSunShadow');
    shadowFilter({ taps: 4, penumbra: 0.05 });
    expect(m.customProgramCacheKey()).not.toBe(none);
    expect(compiled(m).fragmentShader).toContain('vogelDiskSample(k, 4, phi)');
    shadowFilter({ taps: 16, penumbra: 0.05 });
    expect(compiled(m).fragmentShader).toContain('vogelDiskSample(k, 16, phi)');
  });

  it('puts the squares on a loop another hook has already written out', () => {
    shadowFilter({ taps: 5, penumbra: 0.05 });
    const m = new THREE.MeshStandardMaterial();
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
    };
    teachShade(m);
    const { fragmentShader: f } = compiled(m);
    expect(f).toContain('directLight.color *= flightSunShadow( sunShadowMap[ 0 ]');
    expect(f).not.toContain(SUN_LOOP);
  });

  it('keeps the ground’s own shade on the sun’s line', () => {
    const m = new THREE.MeshStandardMaterial();
    teachShade(m, { horizon: true });
    const { fragmentShader: f, vertexShader: v } = compiled(m);
    expect(f).toContain('directLight.color *= FLIGHT_SUN;');
    expect(v).toContain('vFlightLight = aLight;');
  });
});

describe('the contact edge, off until its cost is measured', () => {
  it('draws the edge PENUMBRA wide, with no search, where a level searches with no taps', () => {
    shadowFilter({ taps: 8, penumbra: PENUMBRA, search: 0 });
    const m = new THREE.MeshStandardMaterial();
    expect(teachShade(m)).toBe(true);
    const { fragmentShader: f } = compiled(m);
    expect(f).toContain(`float pen = ${PENUMBRA.toFixed(4)};`);
    expect(f).not.toContain('phi + 1.7');
    shadowFilter(null);
  });
});
