import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSnowSky } from './snowSky';

const viewOf = () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color('#e9f0f7'), 1500, 21000);
  const uniforms = { uLow: { value: new THREE.Color('#e9f0f7') }, uHigh: { value: new THREE.Color('#9fb7d1') }, uSunColours: { value: [new THREE.Color('#fff4e6')] } };
  return { scene, sky: { material: { uniforms } }, sun: { intensity: 2.2 }, air: { low: new THREE.Color('#e9f0f7'), high: new THREE.Color('#9fb7d1') } };
};
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('an authored snow world’s sky under the forecast', () => {
  it('leaves a clear day as it was', () => {
    const v = viewOf();
    const sky = createSnowSky(v);
    sky.set({ cover: 0, visibility: Infinity }, 0.016);
    expect(v.scene.fog.far).toBe(21000);
    expect(v.sun.intensity).toBe(2.2);
    expect(v.sky.material.uniforms.uLow.value.getHexString()).toBe(new THREE.Color('#e9f0f7').getHexString());
  });

  it('lands in a storm already in it: the fog at the forecast’s sight, the sky grey, the sun dim', () => {
    const v = viewOf();
    const clear = lum(v.sky.material.uniforms.uLow.value);
    const sky = createSnowSky(v);
    sky.set({ cover: 1, visibility: 270 }, 0.016);
    expect(v.scene.fog.far).toBeCloseTo(297, 0);
    expect(v.scene.fog.near).toBeLessThan(v.scene.fog.far * 0.1);
    expect(lum(v.sky.material.uniforms.uLow.value)).toBeLessThan(clear * 0.8);
    expect(v.sun.intensity).toBeCloseTo(2.2 * 0.25, 5);
    expect(v.scene.fog.color.equals(v.sky.material.uniforms.uLow.value)).toBe(true);
  });

  it('then eases toward a change over seconds, never in a frame', () => {
    const v = viewOf();
    const sky = createSnowSky(v);
    sky.set({ cover: 0, visibility: Infinity }, 0.016);
    sky.set({ cover: 1, visibility: 270 }, 0.016);
    expect(sky.state.cover).toBeLessThan(0.01);
    for (let i = 0; i < 1800; i++) sky.set({ cover: 1, visibility: 270 }, 1 / 60);
    expect(sky.state.cover).toBeGreaterThan(0.99);
    expect(v.scene.fog.far).toBeLessThan(310);
  });

  it('draws nothing over a sky without the dome’s colours', () => {
    expect(createSnowSky({ ...viewOf(), sky: null })).toBeNull();
  });
});
