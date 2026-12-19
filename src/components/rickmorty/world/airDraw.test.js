import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CEL, ambientOf, celLayers, createLandingAir, fogFor } from './airDraw';
import { WORLDS, layersOf, secondsOf, weatherOf, whenOf } from '../air';
import { KINDS } from '../../galaxy/shared/weather';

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
    const airNow = air.step(1 / 60, 1, camera, 720);
    const [near, far] = fogFor([0, 60, 300], 1.978 / airNow.haze);
    expect(sun.intensity).toBeLessThan(2);
    expect(fog.near).toBeGreaterThan(near);
    expect(fog.near).toBeLessThan(far);
    expect(fog.far).toBe(far);
    expect(far).toBeLessThan(300);
    // (leave and come back on a fair second: the place's own light, then that second's weather on it)
    air.show('street', {}, lights());
    sun.intensity = 2;
    fog.near = 60;
    fog.far = 300;
    air.show('gazorpazorp', {}, { sun, fog });
    expect(sun.intensity).toBe(2);
  });

  it('darkens the whole picture by what the deck leaves of the day, the sun’s beam by its share of that, and gives it back', () => {
    expect([ambientOf(1), ambientOf(0), ambientOf(-3), ambientOf(9)]).toEqual([1, 0.45, 0.45, 1]);
    const scene = new THREE.Scene();
    const from = secondsOf(T0);
    const storm = whenOf('squanch', (w) => w.dim < 0.6, from);
    expect(storm).not.toBe(null);
    const air = createLandingAir(scene, { now: () => (storm + 946728000) * 1000 });
    const { sun, fog } = lights();
    const said = [];
    air.show('squanch', {}, { sun, fog, expose: (k) => said.push(k) });
    const now = air.step(1 / 60, 1, new THREE.PerspectiveCamera(), 720);
    const left = ambientOf(now.dim);
    expect(said).toEqual([left]);
    expect(left).toBeLessThan(0.8);
    expect(left).toBeGreaterThan(now.dim);
    // (exposure × the sun as set = the beam at `dim` of itself)
    expect(sun.intensity * left).toBeCloseTo(2 * now.dim, 9);
    // (leaving for a place with no weather, and taking the stage down, hand the exposure back)
    air.show('street', {}, lights());
    expect(said.at(-1)).toBe(1);
    air.show('squanch', {}, { sun, fog, expose: (k) => said.push(k) });
    air.step(1 / 60, 1, new THREE.PerspectiveCamera(), 720);
    air.dispose();
    expect(said.at(-1)).toBe(1);
  });

  it('inks what falls bolder than the photoreal ground does: the same layers and counts, the rain longer and near opaque', () => {
    for (const id of WORLDS) {
      const plain = layersOf(id);
      const cel = celLayers(id);
      expect(cel.map((l) => [l.kind, l.color, l.count]), id).toEqual(plain.map((l) => [l.kind, l.color, l.count]));
      for (const l of cel) expect(l, `${id} ${l.kind}`).toMatchObject(CEL[l.kind] ?? {});
    }
    expect(celLayers('squanch').find((l) => l.kind === 'rain')).toMatchObject({ alpha: 0.8, len: 0.075 });
    expect(CEL.rain.alpha).toBeGreaterThan(KINDS.rain.alpha);
    expect(CEL.rain.len).toBeGreaterThan(KINDS.rain.len);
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
