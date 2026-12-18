import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FALL, FALLS, createPlanetWeather, fallColour, skyOf, weatherOf } from './weather';
import { createFlightScene } from './scene';
import flight from './module';
import { rowSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';
import { PLANETS, planetSpecOf } from './planets';
import { STRIP } from './look';
import { jetOf, profileWorld } from '../../../lib/space/world';
import { createOrigin } from '../../../runtime/origin';
import { createEvents } from '../../../runtime/runtime';
import DOME from './fixtures/skyDome.json';

// Vaeselil, a forest under spores (Xieequu, e:-13,-19:0:1, lane 5a's contact sheet's third, was, till its planets
// formed by their star's light)
const VAESELIL = 'e:1,0:6:0';
const generated = (over = {}) => {
  const spec = rowSpecOf(VAESELIL);
  return { ...spec, ...over, sky: { ...spec.sky, ...over.sky }, weather: over.weather ?? spec.weather };
};

function fakeRt() {
  const renderer = { toneMapping: 0, toneMappingExposure: 1, shadowMap: { enabled: true }, render() {} };
  return {
    gfx: { renderer },
    quality: { tier: 'mid' },
    input: { bind() {}, unbind() {}, setStick() {} },
    workers: { define() {}, request: () => new Promise(() => {}), cancel() {}, close() {} },
    origin: createOrigin(),
    events: createEvents(),
  };
}
const named = (scene, name) => {
  const out = [];
  scene.traverse((o) => o.name === name && out.push(o));
  return out;
};

describe('a planet’s weather and its sky', () => {
  it('keeps authored weather and applies generated skies on the Expanse roster', () => {
    expect(PLANETS.length).toBe(50);
    for (const p of PLANETS) {
      const spec = planetSpecOf(p.id, { handMade: true });
      if (p.id.startsWith('e:')) {
        expect(skyOf(spec).clouds.cover).toBe(spec.sky.clouds);
        expect(spec.weather).toBeTruthy();
        continue;
      }
      expect([p.id, weatherOf(spec), skyOf(spec)]).toEqual([p.id, null, null]);
      expect(createPlanetWeather(new THREE.Group(), spec, { small: false })).toBe(null);
    }
  });

  it('gives a generated planet the weather its description says', () => {
    expect(weatherOf(generated({ weather: { kind: 'snow', amount: 1 } }))).toEqual({ kind: 'snow', box: [220, 110, 220], ...FALL.snow, count: FALL.snow.count });
    expect(weatherOf(generated({ weather: { kind: 'spores', amount: 0 } }))).toEqual({ kind: 'motes', box: [220, 110, 220], ...FALL.motes, count: Math.round(0.4 * FALL.motes.count) });
    expect(weatherOf(generated({ weather: { kind: 'none', amount: 0 } }))).toBe(null);
    // (every kind a description can give falls as one of the galaxy's)
    for (const [kind, fall] of Object.entries(FALLS)) expect([kind, weatherOf(generated({ weather: { kind, amount: 0.5 } })).kind]).toEqual([kind, fall]);
    expect(weatherOf(generated({ weather: { kind: 'rain', amount: 0.5 } })).count).toBe(Math.round(0.7 * FALL.rain.count));
  });

  it('dims what falls by night, but not what glows', () => {
    expect(fallColour('snow', 1)).toBe(null);
    expect(fallColour('snow', 0)).toBe('#333d57');
    expect(fallColour('motes', 0)).toBe(null);
    const dusk = parseInt(fallColour('snow', 0.5).slice(1, 3), 16);
    expect(dusk).toBeGreaterThan(0x33);
    expect(dusk).toBeLessThan(0xff);
  });

  it('lets its weather fall in the scene, one draw, and takes it away', () => {
    const root = new THREE.Group();
    const w = createPlanetWeather(root, generated(), { small: false });
    const [group] = named(root, 'weather');
    expect(group.children.length).toBe(1);
    expect(group.children[0].isPoints).toBe(true);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(5, 300, 7);
    w.update(2, camera, () => 0, 800);
    expect(group.children[0].material.uniforms.uTime.value).toBe(2);
    expect(group.children[0].material.uniforms.uCam.value.toArray()).toEqual([5, 300, 7]);
    w.dispose();
    expect(named(root, 'weather')).toEqual([]);
  });

  it('samples one climate across a floating origin shift and stops the fall above the deck', () => {
    const spec = { ...rowSpecOf('e:1,0:1:1'), weather: { kind: 'none', amount: 0 } };
    const root = new THREE.Group();
    const w = createPlanetWeather(root, spec);
    const other = createPlanetWeather(new THREE.Group(), spec);
    const camera = new THREE.PerspectiveCamera();
    const shifted = camera.clone();
    camera.position.set(5100, 1150, -3800);
    const origin = [5000, 1000, -4000];
    shifted.position.copy(camera.position).sub(new THREE.Vector3(...origin));
    const kinds = new Set();
    for (let t = 0; t < 1200; t += 10) {
      const c = w.update(t, camera, () => 0, 800);
      expect(other.update(t, shifted, () => -1000, 800, origin)).toEqual(c);
      kinds.add(c.kind);
      const active = root.children.filter(g => g.visible);
      expect(active).toHaveLength(c.kind === 'none' ? 0 : 1);
      if (active.length) {
        const { uDrop, uAlpha } = active[0].children[0].material.uniforms;
        expect(uDrop.value.toArray().every(Number.isFinite)).toBe(true);
        expect(uAlpha.value).toBeGreaterThan(0);
      }
    }
    expect(kinds.has('none')).toBe(true);
    expect(kinds.has('snow') || kinds.has('rain')).toBe(true);
    camera.position.y = 6000;
    expect(w.update(1201, camera, () => 0, 800).strength).toBe(0);
    expect(root.children.every(g => !g.visible)).toBe(true);
    w.dispose();
    other.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('blows Astra’s own wind, at the planet’s real size: a breeze near the ground, the jet up high', () => {
    const spec = rowSpecOf('e:1,0:1:1');
    const w = createPlanetWeather(new THREE.Group(), spec);
    const camera = new THREE.PerspectiveCamera();
    const world = profileWorld(spec.astra);
    const { jet, top } = jetOf(world);
    const low = [];
    for (let t = 0; t < 600; t += 10) {
      camera.position.set(40 * t, 30, -25 * t);
      low.push(w.update(t, camera, () => 0, 800).wind);
    }
    // (Astra's surface wind: never the site's own sums, which reached 85 m/s)
    for (const v of low) expect(v).toBeLessThan(25);
    expect(low.reduce((a, b) => a + b) / low.length).toBeGreaterThan(1);
    camera.position.set(0, top + 3000, 0);
    expect(w.update(700, camera, () => 0, 800).wind).toBeCloseTo(jet, 6);
    w.dispose();
  });

  it('puts its clouds, rings and moons in its sky', () => {
    const spec = generated({ sky: { clouds: 0.62, rings: true, moons: 5 } });
    const look = skyOf(spec);
    expect(look.clouds).toEqual({ cover: 0.62, colour: spec.sky.cloudColour, drift: 0.004 });
    expect(look.rings.colour).toBe(spec.palette.high);
    expect(look.rings.tilt).toBeGreaterThanOrEqual(0.25);
    expect(look.rings.tilt).toBeLessThanOrEqual(0.6);
    expect(look.moons.length).toBe(3);
    for (const m of look.moons) {
      expect(Math.hypot(...m.dir)).toBeCloseTo(1, 9);
      expect(m.dir[1]).toBeGreaterThan(Math.sin((15 * Math.PI) / 180));
      expect(m.dir[1]).toBeLessThanOrEqual(Math.sin((60 * Math.PI) / 180) + 1e-9);
      expect(m.size).toBeGreaterThanOrEqual(0.03);
      expect(m.size).toBeLessThanOrEqual(0.07);
      expect(m.colour).toBe(spec.palette.rock);
    }
    // (the same sky every visit: pilots together see one)
    expect(skyOf(spec)).toEqual(look);
    const plain = skyOf(generated({ sky: { rings: false, moons: 0 } }));
    expect([plain.rings, plain.moons]).toEqual([null, []]);
    expect(skyOf(generated({ sky: { moons: 2 } })).moons.length).toBe(2);
  });

  it('draws the dome as it did, with no look', () => {
    const view = createFlightScene({ spec: planetSpecOf('cybertron'), palette: STRIP });
    const m = view.sky.material;
    expect(m.defines).toEqual(DOME.defines);
    expect(Object.keys(m.uniforms).sort()).toEqual(DOME.uniforms);
    expect(m.vertexShader).toBe(DOME.vertexShader);
    expect(m.fragmentShader).toBe(DOME.fragmentShader);
    view.dispose();
  });

  it('draws a galaxy world’s own suns, Tatooine’s two, and lights it from the first', () => {
    for (const [id, n] of [['hoth', 1], ['tatooine', 2]]) {
      const spec = planetSpecOf(id);
      const view = createFlightScene({ spec, palette: STRIP });
      const m = view.sky.material;
      expect(m.defines, id).toEqual({ SKY_SUNS: '' });
      expect(m.uniforms.uSunCount.value, id).toBe(n);
      const [u] = spec.suns;
      expect(view.sunDir.x).toBeCloseTo(Math.sin(u.az) * Math.cos(u.el), 5);
      expect(view.sunDir.y).toBeCloseTo(Math.sin(u.el), 5);
      view.dispose();
    }
  });

  it('gives a generated planet a sky of its own, with what its look asks', () => {
    // (a rock with two moons of its own, its rings asked for: ./moonsSeen.js reads its moons from the generator)
    const rock = planetSpecOf('e:-14,-20:2:1');
    const ringed = createFlightScene({ spec: { ...rock, sky: { ...rock.sky, rings: true } }, palette: STRIP });
    const m = ringed.sky.material;
    expect(ringed.sky.name).toBe('flight-sky');
    expect(Object.keys(m.defines).sort()).toEqual(['AS_AIR', 'AS_CHART', 'SKY_LIT', 'SKY_MOONS', 'SKY_OCTAVES', 'SKY_RINGS']);
    expect(m.uniforms.asRay.value.toArray().slice(0,3)).toEqual(rock.astra.ray);
    expect(m.uniforms.asAir.value.w).toBe(rock.astra.seed);
    expect(m.uniforms.uMoonCount.value).toBe(2);
    expect(m.vertexShader).toBe(DOME.vertexShader);
    expect(m.fragmentShader).not.toBe(DOME.fragmentShader);
    // (the clouds drift with the scene's clock)
    const ship = { x: 0, y: 300, z: 0, pitch: 0, yaw: 0, roll: 0, speed: 100 };
    ringed.place(ship, [0, 0, 0], 0.5);
    ringed.place(ship, [0, 0, 0], 0.25);
    expect(m.uniforms.uNight.value.w).toBe(0.75);
    ringed.dispose();
    const clear = createFlightScene({ spec: generated({ sky: { rings: false, moons: 0 } }), palette: STRIP, tier: 'low' });
    expect(clear.sky.material.defines).toEqual({ SKY_OCTAVES: 3 });
    clear.dispose();
  });

  it('falls in a generated planet’s flight and leaves Hoth alone', async () => {
    const world = await flight.create(fakeRt(), { spec: generated() });
    const [group] = named(world.scene, 'weather');
    expect(group.children.length).toBe(1);
    const points = group.children[0];
    const t0 = points.material.uniforms.uTime.value;
    world.step(1 / 30, { axis: () => 0, stick: { x: 0, y: 0 } });
    expect(points.material.uniforms.uTime.value).toBeGreaterThan(t0);
    world.dispose();
    expect(named(world.scene, 'weather')).toEqual([]);
    const hoth = await flight.create(fakeRt(), { spec: planetSpecOf('hoth') });
    expect(named(hoth.scene, 'weather')).toEqual([]);
    hoth.dispose();
  });
});
