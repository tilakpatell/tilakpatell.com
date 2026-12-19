import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { SKY_LIGHT, createSkyLight, skyLightFor, weatherMoved } from './skyLight';

describe('skyLightFor', () => {
  it('lights by the sky on high and ultra alone, Mid and Low as they were', () => {
    expect(['low', 'mid', 'high', 'ultra', 'x'].map(skyLightFor)).toEqual([false, false, true, true, false]);
  });
});

describe('weatherMoved', () => {
  it('bakes the first time, and again only once the cover or the murk has moved a step', () => {
    expect(weatherMoved(null, { cloud: 0.3 })).toBe(true);
    const last = { cloud: 0.3, murk: 0 };
    expect(weatherMoved(last, { cloud: 0.3 + SKY_LIGHT.weather / 2, murk: 0 })).toBe(false);
    expect(weatherMoved(last, { cloud: 0.3 + SKY_LIGHT.weather * 1.01, murk: 0 })).toBe(true);
    expect(weatherMoved(last, { cloud: 0.3, murk: SKY_LIGHT.weather })).toBe(true);
  });
});

describe('createSkyLight', () => {
  const sky = { plainAt: () => new THREE.Color(0.5, 0.6, 0.8) };
  // (a renderer that cannot draw: the cube camera's update, stood in for below, is all it is asked for)
  const fakeRenderer = () => ({});

  it('makes nothing on mid or low', () => {
    expect(createSkyLight({ renderer: fakeRenderer(), scene: new THREE.Scene(), sky, tier: 'mid' })).toBeNull();
    expect(createSkyLight({ renderer: fakeRenderer(), scene: new THREE.Scene(), sky, tier: 'low' })).toBeNull();
  });

  it('throttles its bakes to a step of the day and a wait, steps aside for a room, and puts the scene back', () => {
    const scene = new THREE.Scene();
    const s = createSkyLight({ renderer: fakeRenderer(), scene, sky, tier: 'high' });
    const baked = [];
    const light = { cloud: 0.3, murk: 0 };
    const update = THREE.CubeCamera.prototype.update;
    THREE.CubeCamera.prototype.update = function () {
      baked.push(1);
    };
    try {
      expect(s.bake(light, { day: 0.5, now: 0 })).toBe(true);
      expect(scene.environment).toBe(s.texture);
      expect(scene.environmentIntensity).toBe(SKY_LIGHT.intensity);
      expect(s.bake(light, { day: 0.5 + SKY_LIGHT.step / 2, now: 5000 })).toBe(false);
      expect(s.bake(light, { day: 0.5 + SKY_LIGHT.step * 1.01, now: 500 })).toBe(false);
      expect(s.bake(light, { day: 0.5 + SKY_LIGHT.step * 1.01, now: 5000 })).toBe(true);
      expect(s.bake(light, { day: 0.5 + SKY_LIGHT.step + 2 * SKY_LIGHT.big, now: 5001 })).toBe(true);
      expect(s.bake({ cloud: 0.9, murk: 0 }, { day: 0.5 + SKY_LIGHT.step + 2 * SKY_LIGHT.big, now: 5002 })).toBe(true);
      expect(baked.length).toBe(4);
      // (a room: the strength to its small indoor share, the texture kept, so no material links again; a bake meanwhile keeps it so)
      s.indoors(true);
      expect(scene.environment).toBe(s.texture);
      expect(scene.environmentIntensity).toBe(SKY_LIGHT.inside);
      s.bake({ cloud: 0.1, murk: 0 }, { day: 0.9, now: 99999 });
      expect(scene.environmentIntensity).toBe(SKY_LIGHT.inside);
      s.indoors(false);
      expect(scene.environmentIntensity).toBe(SKY_LIGHT.intensity);
      // (another's environment is left alone, and its strength)
      const other = new THREE.Texture();
      scene.environment = other;
      scene.environmentIntensity = 0.7;
      s.indoors(true);
      s.bake({ cloud: 0.5, murk: 0 }, { day: 0.1, now: 199999 });
      s.indoors(false);
      expect(scene.environment).toBe(other);
      expect(scene.environmentIntensity).toBe(0.7);
      scene.environment = s.texture;
      s.dispose();
      expect(scene.environment).toBeNull();
      expect(scene.environmentIntensity).toBe(1);
    } finally {
      THREE.CubeCamera.prototype.update = update;
    }
  });
});
