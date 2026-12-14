import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EPS, MAX, RAMP, RAMP_GLSL, rampLevel, rampLights, rampOf, rampScale } from './pictureRamp';

describe('a ramp’s levels', () => {
  it('are three bands by default, and as given otherwise, each held to 0 … 1 and at most MAX', () => {
    expect(Array.from(rampOf())).toEqual(RAMP.map(Math.fround));
    expect(Array.from(rampOf(true))).toEqual(RAMP.map(Math.fround));
    expect(Array.from(rampOf([0.1, 2, -1]))).toEqual([Math.fround(0.1), 1, 0]);
    expect(rampOf(Array.from({ length: 20 }, () => 0.5))).toHaveLength(MAX);
  });

  it('read a toon gradient texture as three does, by its red', () => {
    const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 128, 0, 0, 255, 255, 0, 0, 255]), 3, 1);
    expect(Array.from(rampOf(tex)).map((v) => +v.toFixed(3))).toEqual([0, 0.502, 1]);
  });
});

describe('a ramped light', () => {
  it('is stepped: the level of the band n·l is in, nothing at or past the terminator', () => {
    expect(rampLevel(-0.5)).toBe(0);
    expect(rampLevel(0)).toBe(0);
    expect(rampLevel(0.2)).toBe(RAMP[0]);
    expect(rampLevel(0.5)).toBe(RAMP[1]);
    expect(rampLevel(0.9)).toBe(RAMP[2]);
    expect(rampLevel(1)).toBe(RAMP[2]);
    expect(rampLevel(2)).toBe(RAMP[2]);
  });

  it('scales a light’s colour so that n·l times it is the step', () => {
    for (const nl of [0.05, 0.3, 0.5, 0.75, 1]) expect(rampScale(nl) * nl).toBeCloseTo(rampLevel(nl), 12);
    // (grazing: no more than the step over EPS)
    expect(rampScale(1e-6)).toBe(rampLevel(1e-6) / EPS);
  });
});

describe('the lights’ chunk, ramped', () => {
  const chunk = rampLights(THREE.ShaderChunk.lights_pars_begin);

  it('keeps three’s own chunk whole and adds the ramp after it', () => {
    expect(chunk.startsWith(THREE.ShaderChunk.lights_pars_begin)).toBe(true);
    expect(chunk).toContain(RAMP_GLSL.trim());
  });

  it('sends each kind of direct light through a wrapper at the fragment’s normal, behind three’s own guard', () => {
    for (const [fn, guard] of [
      ['getDirectionalLightInfo', 'NUM_DIR_LIGHTS'],
      ['getPointLightInfo', 'NUM_POINT_LIGHTS'],
      ['getSpotLightInfo', 'NUM_SPOT_LIGHTS'],
    ]) {
      const at = chunk.indexOf(`void picture_${fn}(`);
      expect(at, fn).toBeGreaterThan(chunk.indexOf(`void ${fn}(`));
      expect(chunk.lastIndexOf(`#if ${guard} > 0`, at)).toBeGreaterThan(chunk.indexOf(RAMP_GLSL.trim()));
      expect(chunk).toMatch(new RegExp(`#define ${fn}\\(.*\\) picture_${fn}\\(.*geometryNormal.*\\)`));
    }
    // (and the color scaled by the step over n·l, after three's own info)
    expect(chunk).toContain('il.color *= pictureRampScale( dot( n, il.direction ) );');
  });
});
