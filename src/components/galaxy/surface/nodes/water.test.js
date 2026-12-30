import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { noiseTexture } from '../../../../lib/three/noiseTex';
import { seaFor, wavesFor } from '../ocean';
import { planeMaterial, seaMaterial, waterNodes } from './water';

const sun = new THREE.Vector3(0.3, 0.6, 0.2).normalize();
const site = (kind) => ({ sky: { horizon: '#aabbcc', zenith: '#335577' }, water: { level: 0, color: '#3c7f88', deep: '#1f4a58', kind } });

// the values the GLSL original (../water.js) gave its shaders for these sites
// when it was deleted (2026-12-05): a plane of lava or cloud, and the sea
// (its depth map a stand-in of the baked one's shape, 256 square, red and green)
const plane = (kind) => ({
  uColor: new THREE.Color('#3c7f88'),
  uDeep: new THREE.Color('#1f4a58'),
  uSun: sun.clone(),
  uSunColor: new THREE.Color('#ffffff'),
  uSky: new THREE.Color('#aabbcc'),
  uTime: 0,
  uKind: { lava: 2, clouds: 1 }[kind],
  uFoam: 0,
  uGlow: 3,
  uWaves: { lava: 1, clouds: 0.12 }[kind],
  uWaves2: { lava: 2.3, clouds: 0.27599999999999997 }[kind],
  uNoise: noiseTexture(),
});
const sea = () => ({
  uCentre: new THREE.Vector2(0, 0),
  uHalf: 640,
  uMax: 24,
  uReach: 64,
  uLevel: 0,
  uTime: 0,
  uColor: new THREE.Color('#3c7f88'),
  uDeep: new THREE.Color('#1f4a58'),
  uShallow: new THREE.Color('#4f9a9a'),
  uBed: new THREE.Color('#c8b890'),
  uSun: sun.clone(),
  uSunColor: new THREE.Color(2.2, 2.2, 2.2),
  uZenith: new THREE.Color('#335577'),
  uHorizon: new THREE.Color('#aabbcc'),
  uClarity: 5,
  uCaps: 0.2,
  uShore: 0.7,
  uBreakers: 0.6,
  uGlint: 1,
  uRough: 0.7,
  uScum: 0,
  uFar: new THREE.Color('#1f4a58'),
  uFarMix: 0,
  uSkyMix: 1,
  uDepth: new THREE.DataTexture(new Uint8Array(256 * 256 * 2), 256, 256, THREE.RGFormat),
  uNoise: noiseTexture(),
});

describe('the water as nodes', () => {
  it('makes the values uniform nodes under the same names', () => {
    const t = new THREE.Texture();
    const u = waterNodes({ uA: 1, uB: new THREE.Color(1, 0, 0), uT: t });
    expect(u.uA.value).toBe(1);
    expect(u.uB.value.getHex()).toBe(0xff0000);
    expect(u.uT.value).toBe(t);
  });

  for (const kind of ['lava', 'clouds']) {
    it(`a plane of ${kind}: fogged, opaque, the plane's uniforms`, () => {
      const values = plane(kind);
      const { material, uniforms } = planeMaterial(values, { fine: true });
      expect(material.isNodeMaterial).toBe(true);
      expect(material).toMatchObject({ fog: true, transparent: false });
      for (const k of Object.keys(values)) expect(uniforms[k]).toBeDefined();
    });
  }

  it('the sea: its waves on the vertex, the sea’s uniforms', () => {
    const values = sea();
    const { material, uniforms } = seaMaterial(values, wavesFor(seaFor(null, site('sea').water)));
    expect(material.positionNode?.isNode).toBe(true);
    expect(material.fog).toBe(true);
    expect(uniforms.uDepth.value).toBe(values.uDepth);
    uniforms.uCentre.value.set(4, 5);
    expect(uniforms.uCentre.value.x).toBe(4);
  });
});
