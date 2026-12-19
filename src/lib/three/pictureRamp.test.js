import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DIFFUSE_LINE, MAX, RAMP, rampDiffuse, rampGlsl, rampIndex, rampLevel, rampOf } from './pictureRamp';

describe('a ramp’s levels', () => {
  it('are RAMP by default, and as given otherwise, each held to 0 … 1 and at most MAX', () => {
    expect(Array.from(rampOf())).toEqual(RAMP.map(Math.fround));
    expect(Array.from(rampOf(true))).toEqual(RAMP.map(Math.fround));
    expect(Array.from(rampOf([]))).toEqual(RAMP.map(Math.fround));
    expect(Array.from(rampOf([0.1, 2, -1]))).toEqual([Math.fround(0.1), 1, 0]);
    expect(rampOf(Array.from({ length: 40 }, () => 0.5))).toHaveLength(MAX);
  });

  it('read a toon gradient texture as three does, by its red', () => {
    const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 128, 0, 0, 255, 255, 0, 0, 255]), 3, 1);
    expect(Array.from(rampOf(tex)).map((v) => +v.toFixed(3))).toEqual([0, 0.502, 1]);
  });
});

describe('a ramped light', () => {
  it('reads the texel three’s toon reads at 0.5 + 0.5·n·l, so a cast’s own map keeps its bands’ angles', () => {
    // (a three-texel map: toon's bands meet at n·l = −1/3 and 1/3; on the lit side, the middle texel then the top)
    const levels = [0.1, 0.5, 1];
    expect(rampLevel(0.2, levels)).toBe(0.5);
    expect(rampLevel(0.32, levels)).toBe(0.5);
    expect(rampLevel(0.34, levels)).toBe(1);
    expect(rampLevel(1, levels)).toBe(1);
    expect(rampLevel(2, levels)).toBe(1);
    for (const nl of [0.05, 0.4, 0.9]) expect(rampIndex(nl, 3)).toBe(Math.min(2, Math.floor((nl * 0.5 + 0.5) * 3)));
  });

  it('gives nothing past the terminator: that side is the sky’s', () => {
    expect(rampLevel(0, [1, 1, 1])).toBe(0);
    expect(rampLevel(-0.5, [1, 1, 1])).toBe(0);
  });

  it('by default is three bands on the lit side: nothing below 1/3, 0.45 to 2/3, then 1', () => {
    expect(rampLevel(0.3)).toBe(0);
    expect(rampLevel(0.5)).toBe(0.45);
    expect(rampLevel(0.7)).toBe(1);
  });
});

describe('the physical lights’ chunk, ramped', () => {
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  const ramped = rampDiffuse(chunk, [0.1, 0.5, 1]);

  it('finds three’s diffuse line once, and steps it alone', () => {
    expect(chunk.split(DIFFUSE_LINE)).toHaveLength(2);
    expect(ramped).not.toContain(DIFFUSE_LINE);
    expect(ramped).toContain('reflectedLight.directDiffuse += pictureRamp( dot( geometryNormal, directLight.direction ) ) * directLight.color * diffuseBRDF * ( 1.0 - F );');
    // (three's diffuse BRDF itself is left as three chose it: Lambert, or EON's under diffuseRoughness)
    expect(ramped).toContain('vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );');
  });

  it('keeps the specular on three’s n·l', () => {
    expect(ramped).toContain('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );');
    expect(ramped).toContain('reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;');
  });

  it('bakes its levels in as constants', () => {
    expect(rampGlsl([0.1, 0.5, 1])).toContain('const float PICTURE_RAMP[3] = float[3]( 0.100000, 0.500000, 1.000000 );');
    expect(ramped.startsWith(rampGlsl([0.1, 0.5, 1]))).toBe(true);
  });

  it('says so when three’s line has moved', () => {
    expect(rampDiffuse('void RE_Direct_Physical() {}')).toBeNull();
  });
});
