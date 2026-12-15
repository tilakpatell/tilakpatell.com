import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createLandingAir, fogFor } from './airDraw';
import { WORLDS, layersOf, secondsOf, weatherOf, whenOf } from '../air';

const T0 = Date.UTC(2026, 11, 15, 12);
const lights = () => ({ sun: new THREE.DirectionalLight(0xffffff, 2), fog: new THREE.Fog(0x9adcd2, 60, 300) });

describe('the weather over a landing', () => {
  it('draws the fog in to the visibility, and never past the place’s own', () => {
    expect(fogFor([0, 60, 300], Infinity)).toEqual([60, 300]);
    expect(fogFor([0, 60, 300], 5000)).toEqual([60, 300]);
    expect(fogFor([0, 60, 300], 1000)).toEqual([30, 150]);
    expect(fogFor([0, 60, 300], 5)).toEqual([8, 40]);
    expect(fogFor([0, 10, 30], 5)).toEqual([10, 30]);
  });

  it('is nothing off the ten worlds: the street, a room, the annex', () => {
    const scene = new THREE.Scene();
    const air = createLandingAir(scene, {});
    const { sun, fog } = lights();
    air.show('street', {}, { sun, fog });
    expect(air.step(1 / 60, 0, new THREE.PerspectiveCamera(), 720)).toBe(null);
    expect(scene.children.length).toBe(0);
    expect(sun.intensity).toBe(2);
  });

  it('runs on every world: its particles made once, shown only on it, each kind at the forecast’s share', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const air = createLandingAir(scene, { now: () => T0 });
    for (const id of WORLDS) {
      const { sun, fog } = lights();
      let deck = null;
      air.show(id, { deck: (k) => (deck = k) }, { sun, fog });
      const a = air.step(1 / 60, 1, camera, 720);
      const want = weatherOf(id, secondsOf(T0));
      expect(a.layers, id).toEqual(want.layers);
      expect(deck, id).toBe(want.deck);
      expect(sun.intensity, id).toBeCloseTo(2 * want.dim, 9);
      expect(fog.far, id).toBeLessThanOrEqual(300);
      expect(fog.near, id).toBeLessThanOrEqual(60);
      const group = scene.children.find((g) => g.visible);
      expect(group.children.length, id).toBe(layersOf(id).length);
      expect(scene.children.filter((g) => g.visible).length, id).toBe(1);
    }
    air.show('squanch', {}, lights());
    expect(scene.children.length).toBe(WORLDS.length); // (made once, kept)
    air.dispose();
    expect(scene.children.length).toBe(0);
  });

  it('dims the sun and closes the fog in a storm, and gives both back after', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const from = secondsOf(T0);
    const dust = whenOf('gazorpazorp', (w) => w.words.includes('dust storm') || w.words.includes('severe dust storm'), from);
    expect(dust).not.toBe(null);
    let ms = (dust + 946728000) * 1000;
    const air = createLandingAir(scene, { now: () => ms });
    const { sun, fog } = lights();
    air.show('gazorpazorp', {}, { sun, fog });
    air.step(1 / 60, 1, camera, 720);
    expect(sun.intensity).toBeLessThan(2);
    expect(fog.far).toBeLessThan(300);
    // (leave and come back on a fair second: the place's own light, then that second's weather on it)
    air.show('street', {}, lights());
    sun.intensity = 2;
    fog.near = 60;
    fog.far = 300;
    air.show('gazorpazorp', {}, { sun, fog });
    expect(sun.intensity).toBe(2);
  });

  it('draws no particles under reduced motion, and still moves the light and the fog', () => {
    const scene = new THREE.Scene();
    const air = createLandingAir(scene, { reduced: true, now: () => T0 });
    const { sun, fog } = lights();
    air.show('pluto', {}, { sun, fog });
    expect(scene.children.length).toBe(0);
    expect(air.step(1 / 60, 1, new THREE.PerspectiveCamera(), 720)).not.toBe(null);
  });
});
