import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { shIrradiance, shMean } from '../../lib/three/light/spaceSH';
import { FINISH } from '../../lib/three/light/finish';
import { TRACE, TRACED, cover as tracedCover } from '../../lib/three/light/traced';
import { cover } from './eclipse';
import { BLAST, PLAN, aoOf, blastLight, createSpaceLight, shed, tracePlan, worldLight } from './spaceLight';

const close = (a, b, eps = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < eps);

describe('what the space light keeps as the pace steps down', () => {
  it('lets the probe go first, then the shadow’s sharpness, then the lights, and traces a world fewer, never none', () => {
    const high = PLAN.high;
    expect(shed(high, 0)).toEqual({ probe: true, shadow: 2048, lights: 4, trace: 3 });
    expect(shed(high, 1)).toEqual({ probe: false, shadow: 2048, lights: 4, trace: 2 });
    expect(shed(high, 2)).toEqual({ probe: false, shadow: 1024, lights: 4, trace: 1 });
    expect(shed(high, 3)).toEqual({ probe: false, shadow: 1024, lights: 0, trace: 1 });
    expect(shed(PLAN.low, 0)).toEqual({ probe: true, shadow: 512, lights: 1, trace: 1 });
    expect(shed(PLAN.low, 2).shadow).toBe(256);
    expect(shed(PLAN.low, 3).trace).toBe(1);
    expect(shed(PLAN.mid, 0).trace).toBe(2);
    // (a strong card's map is twice as fine, and halves as any other does)
    expect(shed(PLAN.ultra, 0).shadow).toBe(4096);
    expect(shed(PLAN.ultra, 2).shadow).toBe(2048);
  });
  it('traces on every level, against fewer worlds on a weaker one and on a touch screen', () => {
    expect(['low', 'mid', 'high', 'ultra'].map((d) => tracePlan(d).trace)).toEqual([1, 2, 3, 3]);
    expect(tracePlan('ultra', true).trace).toBe(TRACE.touch);
    expect(tracePlan('ultra', true).shadow).toBe(PLAN.ultra.shadow);
  });
  it('traces with the eclipse’s own overlap of two discs', () => {
    for (const [a, b, d] of [[0.01, 0.02, 0.015], [0.3, 0.1, 0.25], [0.05, 0.05, 0.07], [0.2, 0.4, 0.1], [0.4, 0.2, 0.1]]) expect(tracedCover(a, b, d)).toBeCloseTo(cover(a, b, d), 12);
  });
});

describe('a model’s baked occlusion', () => {
  const geometry = (mean, ao = true) => {
    const g = new THREE.BufferGeometry();
    if (ao) g.setAttribute('_ao', new THREE.BufferAttribute(new Uint8Array(4), 4, true));
    if (mean != null) g.userData.aoMean = mean;
    return g;
  };
  it('raises the ambient by its mean openness, at most ×1.35', () => {
    expect(aoOf(geometry(0.8))).toEqual({ ao: true, lift: 1.25 });
    expect(aoOf(geometry(0.5)).lift).toBe(1.35);
    expect(aoOf(geometry(null))).toEqual({ ao: true, lift: 1 });
    expect(aoOf(geometry(0.8, false))).toEqual({ ao: false, lift: 1 });
    expect(aoOf(undefined)).toEqual({ ao: false, lift: 1 });
  });
});

describe('the light from the world', () => {
  const level = [0.3, 0.32, 0.4];
  it('is the ambient’s level, evenly, with no sky and no world', () => {
    const sh = worldLight({ sky: null, level });
    expect(close(shMean(sh), level)).toBe(true);
    expect(close(shIrradiance(sh, 0, 1, 0), shIrradiance(sh, 0, -1, 0))).toBe(true);
  });
  it('adds a lit world’s light from where it is, turned with the map', () => {
    // a world 3 radii off along the map's +x, its star behind the ship (its near side lit)
    const world = { toCentre: [3, 0, 0], R: 1, sun: [-1, 0, 0], albedo: [0.1, 0.4, 0.45], E: [2, 2, 2] };
    const plain = worldLight({ sky: null, level, worlds: [world] });
    expect(shIrradiance(plain, 1, 0, 0)[1]).toBeGreaterThan(shIrradiance(plain, -1, 0, 0)[1] + 0.05);
    // (a world blue-green: the face toward it greener than it is red)
    const toward = shIrradiance(plain, 1, 0, 0);
    expect(toward[1] - level[1]).toBeGreaterThan(toward[0] - level[0]);
    // the map turned a quarter: the map's +x is the world's −z
    const turned = worldLight({ sky: null, level, worlds: [world], yaw: Math.PI / 2 });
    expect(close(shIrradiance(turned, 0, 0, -1), shIrradiance(plain, 1, 0, 0), 1e-4)).toBe(true); // (three's basis constants to six figures)
  });
});

// a renderer that draws nothing and says how it was asked
function fakeRenderer() {
  const r = {
    coordinateSystem: THREE.WebGLCoordinateSystem,
    autoClear: true,
    shadowMap: { enabled: false, type: THREE.BasicShadowMap, autoUpdate: true, needsUpdate: false },
    target: null,
    renders: 0,
    getRenderTarget: () => r.target,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (t) => (r.target = t),
    render: () => (r.renders += 1),
    getDrawingBufferSize: (v) => v.set(1280, 720),
  };
  return r;
}
// a house look that marks what it takes on, as lib/three/house's does
function fakeHouse() {
  return {
    adopt(root) {
      let n = 0;
      root?.traverse?.((o) => {
        for (const m of o.material ? [o.material].flat() : []) {
          if (!m.userData.house && (m.isMeshStandardMaterial || m.isMeshLambertMaterial)) {
            Object.defineProperty(m.userData, 'house', { value: {}, enumerable: false });
            n += 1;
          }
        }
      });
      return n;
    },
    material: (opts) => new THREE.MeshLambertMaterial(opts),
  };
}
function setUp(detail, { worldKey, world: given, also = null, touch = false, skyLevel = null, noAmbient = false, none = false, envDiffuse = false, skyBase = null, fleet = () => [], capital = () => false } = {}) {
  const renderer = fakeRenderer();
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  scene.add(map);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 1e6);
  scene.add(camera);
  const key = new THREE.DirectionalLight('#fff8f0', 2.35);
  key.position.set(-30, 30, 25);
  const ambient = new THREE.AmbientLight('#a9b6ea', 0.31);
  scene.add(key, ambient);
  const sky = new THREE.Texture();
  scene.environment = sky;
  const house = fakeHouse();
  const ship = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial());
  hull.geometry.setAttribute('_ao', new THREE.BufferAttribute(new Uint8Array(4 * hull.geometry.attributes.position.count), 4, true));
  hull.geometry.userData.aoMean = 0.8;
  ship.add(hull);
  ship.position.set(400, 0, -900);
  map.add(ship);
  house.adopt(scene); // (as houseOn has, before the space light comes)
  const world = given ?? { p: { id: 'caribbean', radius: 30, group: new THREE.Group() } };
  world.p.group.position.set(400, -60, -900);
  const exhaust = { plume: { from: new THREE.Vector3(400, 0, -898), to: new THREE.Vector3(400, 0, -896), heat: 1 }, colour: '#8fd0ff' };
  const blasts = { glows: (into) => ((into.length = 0), into) };
  // (./skyReflect.js's probe as the scene gives it: whole on every sixth face)
  const cube = { seen: [] };
  cube.step = vi.fn((dt, o) => (cube.seen.push(o), cube.seen.length % 6 === 0));
  const reflect = { probe: () => cube, ready: () => true, whole: vi.fn() };
  const light = createSpaceLight({
    renderer,
    scene,
    map,
    camera,
    house,
    key,
    ambient,
    sky: null,
    detail,
    hero: () => ship,
    hide: () => [],
    worlds: { near: () => (none ? [] : also ? [world, also] : [world]), sun: () => [0, 1, 0], lit: () => 1, albedo: () => '#0f6b70', key: worldKey },
    engine: () => exhaust,
    blasts,
    reflect,
    touch,
    skyLevel,
    envDiffuse,
    skyBase,
    fleet,
    capital,
    ...(noAmbient ? { ambient: null } : {}),
  });
  return { renderer, scene, map, camera, key, ambient, sky, house, ship, hull, light, cube, reflect };
}

describe('the space light on the map', () => {
  it('with the captured sky lighting the shade, the probe carries only what the floor adds over the sky', () => {
    const floored = [0.1, 0.1, 0.1];
    const bare = [0.0073, 0.0071, 0.0068];
    const { light } = setUp('high', { skyLevel: () => floored, skyBase: () => bare, envDiffuse: true, none: true });
    light.frame({ yaw: 0 });
    expect(FINISH.uSlEnvDiffuse.value).toBe(1);
    const mean = shMean(light.probe.sh.coefficients.map((v) => v.toArray()));
    for (let i = 0; i < 3; i++) expect(mean[i]).toBeCloseTo(floored[i] - bare[i], 6);
  });
  it('from scratch, lights the shade by the captured sky and keeps the sky off the probe, so it is counted once', () => {
    const sky = [0.01, 0.01, 0.012];
    const { light } = setUp('high', { skyLevel: () => sky, envDiffuse: true, none: true });
    light.frame({ yaw: 0 });
    expect(FINISH.uSlEnvDiffuse.value).toBe(1);
    const sh = light.probe.sh.coefficients.map((v) => v.toArray());
    expect(Math.max(...shMean(sh).map(Math.abs))).toBeLessThan(1e-9);
    const main = setUp('high', { skyLevel: () => sky, none: true });
    main.light.frame({ yaw: 0 });
    expect(FINISH.uSlEnvDiffuse.value).toBe(0);
  });
  it('takes a near world’s light on its probe on every level, Low too', () => {
    for (const detail of ['low', 'mid', 'high', 'ultra']) {
      const dark = setUp(detail, { none: true });
      dark.light.frame({ yaw: 0 });
      const lit = setUp(detail);
      lit.light.frame({ yaw: 0 });
      const mean = (l) => shMean(l.probe.sh.coefficients.map((v) => v.toArray()))[1];
      expect(mean(lit.light)).toBeGreaterThan(mean(dark.light));
    }
  });
  it('lights by its probe at the ambient’s level, the ambient kept as a value', () => {
    const { scene, ambient, light } = setUp('low', { none: true });
    expect(scene.children).toContain(light.probe);
    light.frame({ yaw: 0 });
    expect(ambient.visible).toBe(false);
    const sh = light.probe.sh.coefficients.map((v) => v.toArray());
    const level = [ambient.color.r * 0.31, ambient.color.g * 0.31, ambient.color.b * 0.31];
    expect(close(shMean(sh), level, 1e-6)).toBe(true);
    expect(close(FINISH.uSlMean.value.toArray(), level, 1e-9)).toBe(true);
    expect(FINISH.uSlShade.value).toBe(1);
    light.dispose();
    expect(ambient.visible).toBe(true);
    expect(scene.children).not.toContain(light.probe);
  });

  it('lights a world’s day side by the key’s whole light, though a world’s shadow dims the key at the ship', () => {
    const whole = setUp('mid');
    whole.light.frame({ yaw: 0 });
    const lit = shMean(whole.light.probe.sh.coefficients.map((v) => v.toArray()));
    const shaded = setUp('mid', { worldKey: { color: whole.key.color.clone(), intensity: whole.key.intensity } });
    shaded.key.intensity *= 0.1; // (another world between the ship and its star)
    shaded.light.frame({ yaw: 0 });
    const still = shMean(shaded.light.probe.sh.coefficients.map((v) => v.toArray()));
    expect(close(still, lit, 1e-9)).toBe(true);
    const dimmed = setUp('mid'); // (no whole key given: the dimmed key lights the world too)
    dimmed.key.intensity *= 0.1;
    dimmed.light.frame({ yaw: 0 });
    expect(shMean(dimmed.light.probe.sh.coefficients.map((v) => v.toArray()))[1]).toBeLessThan(lit[1] - 0.01); // (the world teal: its green)
    for (const o of [whole, shaded, dimmed]) o.light.dispose();
  });

  it('teaches the finish to what the house look takes on, with its model’s occlusion', () => {
    const { scene, house, hull, light } = setUp('low');
    expect(hull.material.userData.spaceLight.uSlLift.value).toBe(1.25);
    expect('SL_AO' in hull.material.defines).toBe(true);
    const late = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshStandardMaterial());
    scene.add(late);
    house.adopt(late);
    expect(late.material.userData.spaceLight.uSlLift.value).toBe(1);
    expect('SL_AO' in late.material.defines).toBe(false);
    expect(house.material().userData.spaceLight).toBeTruthy();
    light.dispose();
  });

  it('turns the ship’s shadow and the probe round it on at low, with one light (its engines’); at mid the shadow, two lights and the probe', () => {
    const low = setUp('low');
    expect(low.renderer.shadowMap.enabled).toBe(true);
    expect(low.key.shadow.mapSize.x).toBe(512);
    expect(low.map.children.filter((o) => o.isPointLight)).toHaveLength(1);
    low.light.frame({ yaw: 0 });
    low.light.draw(() => 'drawn');
    expect(low.cube.step).toHaveBeenCalledTimes(1);
    const mid = setUp('mid');
    expect(mid.renderer.shadowMap.enabled).toBe(true);
    expect(mid.key.shadow.mapSize.x).toBe(1024);
    expect(mid.map.children.filter((o) => o.isPointLight)).toHaveLength(2);
    mid.light.frame({ yaw: 0 });
    mid.light.draw(() => 'drawn');
    expect(mid.hull.castShadow && mid.hull.receiveShadow).toBe(true);
    expect(mid.cube.step).toHaveBeenCalledTimes(1);
    // (the engine's light on, and the world below lighting the ship's belly)
    expect(mid.map.children.find((o) => o.isPointLight).intensity).toBeGreaterThan(0);
    const sh = mid.light.probe.sh.coefficients.map((v) => v.toArray());
    expect(shIrradiance(sh, 0, -1, 0)[1]).toBeGreaterThan(shIrradiance(sh, 0, 1, 0)[1]);
  });

  it('gives a model its shadow in the frame it is mounted, glass taking it and casting none, the glow left out', () => {
    const { light, ship, hull, key } = setUp('high');
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(hull.castShadow && hull.receiveShadow).toBe(true);
    const model = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial());
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.1), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.4 }));
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 8), new THREE.MeshBasicMaterial());
    model.add(body, glass, glow);
    hull.visible = false; // (the stand-in goes as its model comes: shipModelsCore.js's mount)
    ship.add(model);
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect([body.castShadow, body.receiveShadow]).toEqual([true, true]);
    expect([glass.castShadow, glass.receiveShadow]).toEqual([false, true]);
    expect([glow.castShadow, glow.receiveShadow]).toEqual([false, false]);
    expect(key.shadow.radius).toBeGreaterThan(0);
    light.dispose();
  });

  it('frames the shadow as tightly round the ship whichever way it is turned', () => {
    const { light, ship, key } = setUp('high');
    const wide = () => {
      light.frame({ yaw: 0 });
      light.draw(() => null);
      return key.shadow.camera.right - key.shadow.camera.left;
    };
    const straight = wide();
    expect(straight).toBeCloseTo(2 * 1.05 * Math.hypot(1, 0.5, 2), 6); // (the hull's own corner, a twentieth to spare)
    ship.rotation.set(0.3, Math.PI / 4, -0.5, 'YXZ');
    expect(wide()).toBeCloseTo(straight, 6);
    light.dispose();
  });

  it('steps the probe round the ship just after the frame is drawn, the ship and the camera left out, and remakes the environment when it’s whole', () => {
    const { light, cube, reflect, ship, camera, scene, sky } = setUp('high');
    const order = [];
    const step = cube.step.getMockImplementation();
    cube.step.mockImplementation((...a) => (order.push('face'), step(...a)));
    for (let i = 0; i < 6; i++) {
      light.frame({ yaw: 0.3, dt: 0.016 });
      expect(light.draw(() => (order.push('frame'), 'drawn'))).toBe('drawn');
    }
    expect(order.slice(0, 4)).toEqual(['frame', 'face', 'frame', 'face']);
    expect(reflect.whole).toHaveBeenCalledTimes(1);
    expect(cube.step.mock.calls[0][0]).toBe(0.016);
    const o = cube.seen[0];
    expect(o.drawn && o.ready).toBe(true);
    expect(o.hide).toContain(ship);
    expect(o.hide).toContain(camera);
    expect(o.at.distanceTo(new THREE.Vector3(400, 0, -900))).toBeLessThan(1e-6);
    expect(scene.environment).toBe(sky); // (the scene's to set, in whole())
    // (none indoors)
    light.frame({ yaw: 0.3, indoors: true, dt: 0.016 });
    light.draw(() => null);
    expect(cube.step).toHaveBeenCalledTimes(6);
    light.dispose();
  });

  it('lets the probe go at the pace’s first step, and the lights at its third', () => {
    const { light, map, cube } = setUp('high');
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(cube.step).toHaveBeenCalledTimes(1);
    light.setStep(1);
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(cube.step).toHaveBeenCalledTimes(1);
    light.setStep(3);
    light.draw(() => null);
    expect(map.children.filter((o) => o.isPointLight).every((l) => l.intensity === 0)).toBe(true);
  });

  // (halved and made again at each step, the shadow's map was freed and made anew as a lag spike stepped the pace
  // down and back: kept at the plan's size now, and halved only at the floor, the pace's last word)
  it('keeps the shadow’s map at the plan’s size through a step, and halves it only at the floor', () => {
    const { light, key } = setUp('high');
    const size = () => key.shadow.mapSize.x;
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(size()).toBe(2048);
    const kept = key.shadow.map;
    light.setStep(2);
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(size()).toBe(2048);
    expect(key.shadow.map).toBe(kept);
    light.setStep(2, true);
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(size()).toBe(1024);
    light.setStep(0);
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(size()).toBe(2048);
    light.dispose();
  });

  it('sets hero shadow roles before frame(), keeps shadow map size stable near a fleet ship and gates probe captures on map-space movement', () => {
    const mate = new THREE.Group();
    mate.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial()));
    mate.position.set(403, 0, -900);
    const { light, hull, key, cube, ship, map } = setUp('high', { fleet: () => [{ ref: { model: { group: mate } }, kind: 'xwing' }] });
    map.add(mate);
    map.updateMatrixWorld(true);
    expect(hull.castShadow && hull.receiveShadow).toBe(true);
    for (let i = 0; i < 6; i++) {
      light.frame({ yaw: 0, dt: 0.016 });
      light.draw(() => null);
    }
    expect(cube.seen[0].moved).toBe(true);
    // (stationary after capture: moved is false)
    light.frame({ yaw: 0, dt: 0.016 });
    light.draw(() => null);
    expect(cube.seen[6].moved).toBe(false);
    // (moved past 120 map units: moved becomes true)
    ship.position.x += 121;
    ship.updateMatrixWorld(true);
    light.frame({ yaw: 0, dt: 0.016 });
    light.draw(() => null);
    expect(cube.seen[7].moved).toBe(true);
    // (shadow size stays fixed at 2048 even when a nearby fleet ship enters 3 * r)
    expect(key.shadow.mapSize.x).toBe(2048);
    light.dispose();
  });
});

describe('the light traced against the worlds', () => {
  // (a world drawn as a ball, 60 below the ship, its star the home sun's)
  const ball = () => {
    const w = { p: { id: 'caribbean', radius: 30, group: new THREE.Group(), body: { material: { visible: true } } } };
    w.p.group.position.set(400, -60, -900);
    return w;
  };
  it('hands the shader the star and the world in the view’s axes as the frame is drawn, and turns off after', () => {
    const { light, camera } = setUp('high', { world: ball() });
    camera.position.set(400, 0, -880);
    light.frame({ yaw: 0 });
    let during = null;
    light.draw(() => (during = { on: TRACED.uSlTrace.value.toArray(), world: TRACED.uSlWorld.value[0].toArray(), star: TRACED.uSlStar.value.toArray() }));
    expect(during.on).toEqual([1, 1]);
    // (the world 60 below and 20 ahead of the camera, in its view)
    expect(during.world[0]).toBeCloseTo(0, 6);
    expect(during.world[1]).toBeCloseTo(-60, 6);
    expect(during.world[2]).toBeCloseTo(-20, 6);
    expect(during.world[3]).toBe(30);
    expect(during.star[3]).toBeGreaterThan(0);
    expect(TRACED.uSlTrace.value.toArray()).toEqual([0, 0]);
    expect(TRACED.uSlWorld.value[1].w).toBe(0);
    light.dispose();
  });
  it('traces on low, mid, by touch and past the pace’s steps, a world fewer each time; nothing with the part off', () => {
    // (two worlds near, so a count of one is seen as the second slot left empty)
    const two = () => {
      const a = ball();
      const b = ball();
      b.p.id = 'office';
      b.p.group.position.set(400, 80, -900);
      return [a, b];
    };
    const seen = (o, step = 0, part = true) => {
      const [a, b] = two();
      const { light } = setUp(o.detail, { world: a, also: b, touch: o.touch });
      light.setStep(step);
      light.parts({ trace: part });
      light.frame({ yaw: 0 });
      let got = null;
      light.draw(() => (got = { on: TRACED.uSlTrace.value.toArray(), n: TRACED.uSlWorld.value.filter((w) => w.w > 0).length }));
      light.dispose();
      return got;
    };
    expect(seen({ detail: 'low' })).toEqual({ on: [1, 1], n: 1 });
    expect(seen({ detail: 'mid' })).toEqual({ on: [1, 1], n: 2 });
    expect(seen({ detail: 'ultra' })).toEqual({ on: [1, 1], n: 2 });
    expect(seen({ detail: 'ultra', touch: true })).toEqual({ on: [1, 1], n: 1 });
    expect(seen({ detail: 'ultra' }, 2)).toEqual({ on: [1, 1], n: 1 });
    expect(seen({ detail: 'low' }, 3)).toEqual({ on: [1, 1], n: 1 });
    expect(seen({ detail: 'ultra' }, 0, false).on).toEqual([0, 0]);
  });
  it('leaves the low level’s light from the sky as it was: no world’s glow on it', () => {
    const plain = setUp('low');
    plain.light.frame({ yaw: 0 });
    const was = shMean(plain.light.probe.sh.coefficients.map((v) => v.toArray()));
    const traced = setUp('low', { world: ball() });
    traced.light.frame({ yaw: 0 });
    expect(close(shMean(traced.light.probe.sh.coefficients.map((v) => v.toArray())), was, 1e-12)).toBe(true);
    for (const o of [plain, traced]) o.light.dispose();
  });
  it('leaves a station’s sign and a hidden ball out of the casters', () => {
    const w = ball();
    w.p.sign = {};
    const { light } = setUp('high', { world: w });
    light.frame({ yaw: 0 });
    let r = null;
    light.draw(() => (r = TRACED.uSlWorld.value[0].w));
    expect(r).toBe(0);
    light.dispose();
  });
});

describe('the star’s edge, and three’s PCF in its place for a look before and after', () => {
  it('draws the map basic for the kernel, PCF with the edge off, and teaches what the house look adopts', () => {
    const { light, renderer, house } = setUp('ultra');
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(renderer.shadowMap.type).toBe(THREE.BasicShadowMap);
    light.parts({ edge: false });
    light.draw(() => null);
    expect(renderer.shadowMap.type).toBe(THREE.PCFShadowMap);
    light.parts({ edge: true });
    light.draw(() => null);
    expect(renderer.shadowMap.type).toBe(THREE.BasicShadowMap);
    const m = new THREE.MeshStandardMaterial();
    const root = new THREE.Mesh(new THREE.BoxGeometry(), m);
    house.adopt(root);
    expect(m.userData.slPcss).toBe('ultra');
  });
});

describe('the space light’s parts, for a look with and without each', () => {
  it('turns each off at once, nothing compiled again, and on again', () => {
    const { ambient, key, light, map, cube } = setUp('high');
    light.frame({ yaw: 0 });
    expect(light.parts({ probe: false, finish: false, shadow: false, lights: false, trace: false })).toEqual({ probe: false, finish: false, shadow: false, lights: false, trace: false, edge: true });
    light.frame({ yaw: 0 });
    light.draw(() => null);
    expect(ambient.visible).toBe(true);
    expect(light.probe.intensity).toBe(0);
    expect(FINISH.uSlBurley.value + FINISH.uSlF90.value + FINISH.uSlAo.value + FINISH.uSlShade.value).toBe(0);
    expect(key.shadow.intensity).toBe(0);
    expect(map.children.filter((o) => o.isPointLight).every((l) => l.intensity === 0)).toBe(true);
    expect(cube.step).not.toHaveBeenCalled();
    light.parts({ probe: true, finish: true, shadow: true, lights: true, trace: true });
    light.frame({ yaw: 0 });
    expect(ambient.visible).toBe(false);
    expect(FINISH.uSlShade.value).toBe(1);
    expect(key.shadow.intensity).toBe(1);
    light.dispose();
  });
});

describe('the sky’s own light in place of the ambient', () => {
  it('levels the probe by skyLevel() in space and takes the cube’s diffuse off, so a shade is lit once', () => {
    const sky = [0.02, 0.025, 0.04];
    const { light } = setUp('high', { skyLevel: () => sky, noAmbient: true });
    light.frame({ yaw: 0 });
    expect(close(FINISH.uSlMean.value.toArray(), sky, 1e-12)).toBe(true);
    expect(FINISH.uSlEnvDiffuse.value).toBe(0);
    light.parts({ probe: false });
    light.frame({ yaw: 0 });
    expect(FINISH.uSlEnvDiffuse.value).toBe(1); // (no probe: the cube's diffuse back)
    light.dispose();
    expect(FINISH.uSlEnvDiffuse.value).toBe(1);
  });
  it('keeps the ambient’s level indoors, and today’s behaviour with no skyLevel given', () => {
    const { light, ambient } = setUp('high', { skyLevel: () => [9, 9, 9] });
    light.frame({ yaw: 0, indoors: true });
    expect(FINISH.uSlMean.value.x).toBeCloseTo(ambient.color.r * ambient.intensity, 12);
    expect(FINISH.uSlEnvDiffuse.value).toBe(1);
    light.dispose();
    const plain = setUp('high');
    plain.light.frame({ yaw: 0 });
    expect(FINISH.uSlEnvDiffuse.value).toBe(1);
    plain.light.dispose();
  });
  it('teaches the finish to a material the picture marks, as to one the house look does', () => {
    const { house, light } = setUp('low');
    // (a phong one: the fake house look takes standard and lambert only)
    const marked = new THREE.MeshPhongMaterial();
    Object.defineProperty(marked.userData, 'picture', { value: {}, enumerable: false });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    root.children[1].material = marked;
    // (the house adopts the plain one; the picture's own mark is enough for the other)
    house.adopt(root);
    expect(Boolean(marked.userData.spaceLight)).toBe(true);
    light.dispose();
  });
});

describe('the destroyer on the space light', () => {
  // The mounted GLB has the tower and the plating in one mesh, centred
  // just forward of the keel. Its parent is in metres, the map is not.
  function mounted(detail) {
    const own = [0.03, 0.04, 0.05];
    const rig = setUp(detail, { skyLevel: () => own, noAmbient: true });
    const { ship, house, hull, light } = rig;
    ship.userData.destroyer = true;
    hull.visible = false;
    const model = new THREE.Group();
    model.scale.setScalar(0.027);
    const mat = new THREE.MeshStandardMaterial({ name: 'Painted alloy' });
    mat.userData.destroyer = true;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(970, 470, 1522), mat);
    plate.position.set(0, 112, -39);
    model.add(plate, new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 10));
    house.adopt(model);
    if (detail !== 'low') expect(plate.receiveShadow).toBe(true);
    ship.add(model);
    light.frame();
    return { ...rig, plate, model, own };
  }

  it.each([['low', 512], ['ultra', 2048]])('keeps the real sky and whole hull under the key with a finer cascade over the deck on %s', (detail, pixels) => {
    const { light, own, sky, scene, key, model, plate, renderer, cube } = mounted(detail);
    const draw = vi.spyOn(renderer, 'render');
    const target = {};
    renderer.setRenderTarget(target);
    light.draw(() => expect(renderer.target).toBe(target));
    expect(plate.castShadow && plate.receiveShadow && key.castShadow && renderer.shadowMap.enabled).toBe(true);
    expect(key.shadow.camera.right - key.shadow.camera.left).toBeGreaterThan(1600 * model.scale.x);
    expect(scene.environment).toBe(sky);
    expect(scene.environmentIntensity).toBeGreaterThan(0);
    expect(light.probe.intensity).toBe(1);
    expect(FINISH.uSlMean.value.toArray()).toEqual(own);
    expect(FINISH.uSlEnvDiffuse.value).toBe(0);
    expect(cube.step).toHaveBeenCalledOnce();
    const [pass, camera] = draw.mock.calls[0];
    expect(pass.children).toHaveLength(1);
    expect(pass.children[0].geometry).toBe(plate.geometry);
    expect(pass.children[0].material.colorWrite).toBe(false);
    expect(camera.isOrthographicCamera).toBe(true);
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    plate.material.onBeforeCompile(shader, renderer);
    expect(shader.fragmentShader).toContain('min( getShadow( directionalShadowMap[ i ]');
    expect(shader.fragmentShader).toContain('return slDetailShadow(uDetailDepth');
    expect(shader.fragmentShader.match(/float getShadow\(/g)).toHaveLength(4);
    expect(shader.fragmentShader).toContain('slEclipse( geometryPosition )');
    expect(shader.vertexShader).toContain('vDetailCoord = uDetailMatrix *');
    const { uDetailMatrix, uDetailDepth } = shader.uniforms;
    expect(uDetailDepth.value.isDepthTexture).toBe(true);
    expect(uDetailDepth.value.image.width).toBe(pixels);
    expect(uDetailDepth.value.compareFunction).toBe(THREE.LessEqualCompare);
    // The command windows, top of the tower and deck below. The bow
    // stays in the main map. No second key enters the scene.
    for (const point of [[0, 288, 500], [0, 347, 530], [0, 100, 225]]) {
      const uv = new THREE.Vector3(...point).applyMatrix4(model.matrixWorld).applyMatrix4(uDetailMatrix.value);
      for (const v of uv.toArray()) expect(v > 0 && v < 1).toBe(true);
    }
    expect(scene.children.filter((o) => o.isDirectionalLight)).toEqual([key]);
    const texel = (camera.right - camera.left) * model.scale.x / pixels;
    expect(texel).toBeLessThan(key.shadow.normalBias);
    light.dispose();
  });

  it('reuses static depth in the ship’s frame, recasts on turning, restores the target on failure and spends nothing on another ship', () => {
    const { light, ship, renderer, key } = mounted('low');
    const paint = () => light.draw(() => {});
    paint();
    ship.position.x += 200;
    paint();
    expect(renderer.renders).toBe(1);
    ship.rotation.y = 0.01;
    paint();
    expect(renderer.renders).toBe(1);
    ship.rotation.y = 1;
    paint();
    expect(renderer.renders).toBe(2);
    // (inside the 2-frame cooldown: turning waits one frame before recasting)
    key.position.z *= -1;
    paint();
    expect(renderer.renders).toBe(2);
    vi.spyOn(renderer, 'render').mockImplementationOnce(() => { throw new Error('lost'); });
    expect(paint).toThrow('lost');
    expect(renderer.target).toBe(null);
    paint();
    expect(renderer.renders).toBe(3);
    light.parts({ shadow: false });
    ship.rotation.z = 1;
    paint();
    expect(renderer.renders).toBe(3);
    light.dispose();
    const other = setUp('ultra');
    other.light.frame();
    other.light.draw(() => {});
    expect(other.renderer.renders).toBe(0);
    other.light.dispose();
  });
});

describe("a capital ship's own probe, at its own centre", () => {
  const nine = (sh) => sh.map((c) => [...c]);
  const twin = (ship) => {
    const g = ship.clone();
    ship.parent.add(g);
    return g;
  };
  it('the same hull at the flown ship’s place takes the probe’s own nine numbers, flown or not', () => {
    for (const detail of ['low', 'ultra']) {
      const { light, ship } = setUp(detail);
      const fleetOne = twin(ship);
      light.frame({ yaw: 0.4 });
      const probe = light.probe.sh.coefficients.map((v) => v.toArray());
      const own = light.lightAt(fleetOne);
      for (let i = 0; i < 9; i++) for (let c = 0; c < 3; c++) expect(own[i][c], `${detail} ${i}:${c}`).toBeCloseTo(probe[i][c], 9);
    }
  });
  it('a hull nearer the world than the flown ship takes more of its light, not the flown ship’s', () => {
    const { light, ship } = setUp('high');
    const fleetOne = twin(ship);
    fleetOne.position.set(400, -25, -900); // (five units over the world's lit pole: the flown ship is thirty)
    light.frame({ yaw: 0 });
    const probe = shMean(light.probe.sh.coefficients.map((v) => v.toArray()));
    const own = shMean(nine(light.lightAt(fleetOne)));
    expect(own[1]).toBeGreaterThan(probe[1]);
  });
  it('works a ship’s light out once a frame, and gives none indoors or with the probe off', () => {
    const { light, ship } = setUp('high');
    const fleetOne = twin(ship);
    light.frame({ yaw: 0 });
    expect(light.lightAt(fleetOne)).toBe(light.lightAt(fleetOne));
    light.parts({ probe: false });
    expect(light.lightAt(fleetOne)).toBeNull();
    light.parts({ probe: true });
    expect(light.lightAt(fleetOne)).not.toBeNull();
    light.frame({ yaw: 0, indoors: true });
    expect(light.lightAt(fleetOne)).toBeNull();
  });
  it('hooks the fleet’s capital ships and no other', () => {
    let big;
    let small;
    const { light, ship } = setUp('high', {
      fleet: () => [
        { ref: { model: { group: big } }, kind: 'stardestroyer' },
        { ref: { model: { group: small } }, kind: 'tie' },
      ],
      capital: (kind) => kind === 'stardestroyer',
    });
    big = twin(ship);
    small = twin(ship);
    big.children[0].material = new THREE.MeshStandardMaterial();
    small.children[0].material = new THREE.MeshStandardMaterial();
    light.frame({ yaw: 0 });
    expect(big.children[0].material.userData.ownProbe).toBeDefined();
    expect(small.children[0].material.userData.ownProbe).toBeUndefined();
  });
});

// three.js's falloff for a point light of decay 2 (lights_pars_begin's getDistanceAttenuation): what arrives `d` off
const arriving = (c, d) => (c.strength / Math.max(d * d, 0.01)) * Math.max(0, 1 - (d / c.reach) ** 4) ** 2;

describe('a blast by the ship', () => {
  const M = 0.027; // (map units a metre, data/hulls.js)
  const hull = { at: { x: 0, y: 0, z: 0 }, r: 0.08 }; // (the cruiser, 6 m)
  const glow = 4; // (a blast at its hottest, explosions.js)

  for (const size of [0.2, 0.5]) {
    it(`lights the hull no more than at its own edge, however close a ${Math.round(size / M)} m blast goes off`, () => {
      const most = BLAST.k * glow; // (its light at its own size off: strength / size²)
      let far = 0;
      for (const m of [20, 5, 1, 0]) {
        const at = { x: hull.r + m * M, y: 0, z: 0 }; // (m metres off the plating)
        const c = blastLight({ at, size, colour: [1, 0.6, 0.3], strength: glow }, hull);
        const d = Math.hypot(c.at.x - hull.at.x, c.at.y - hull.at.y, c.at.z - hull.at.z) - hull.r; // (to the plating)
        const got = arriving(c, d);
        expect(got).toBeLessThanOrEqual(most * 1.0001);
        expect(got).toBeGreaterThanOrEqual(far - 1e-9); // (still never less, closer)
        far = got;
      }
    });
  }

  it('is where it is, as strong, once it is further off than its size', () => {
    const at = { x: 1.2, y: 0.3, z: -0.4 };
    const c = blastLight({ at, size: 0.2, colour: [1, 1, 1], strength: 2 }, hull);
    expect([c.at.x, c.at.y, c.at.z]).toEqual([1.2, 0.3, -0.4]);
    expect(c.strength).toBeCloseTo(BLAST.k * 2 * 0.04, 12);
    expect(c.reach).toBeCloseTo(BLAST.reach * 0.2, 12);
    expect(blastLight({ at, size: 0.2, colour: [1, 1, 1], strength: 2 }, null).at).toBe(at); // (no ship: as it was)
  });

  it('moves out from a blast in the ship’s very middle without a NaN', () => {
    const c = blastLight({ at: { x: 0, y: 0, z: 0 }, size: 0.2, colour: [1, 1, 1], strength: 4 }, hull);
    expect([c.at.x, c.at.y, c.at.z].every(Number.isFinite)).toBe(true);
    expect(Math.hypot(c.at.x, c.at.y, c.at.z)).toBeCloseTo(0.28, 9);
  });

  it('leaves non-finite positions alone so the light pool drops them, and reuses an output slot in place', () => {
    const bad = { x: NaN, y: 0, z: 0 };
    expect(blastLight({ at: bad, size: 0.2, colour: [1, 1, 1], strength: 4 }, hull).at).toBe(bad);
    const slot = { at: { x: 0, y: 0, z: 0 }, colour: null, strength: 0, reach: 0 };
    const got = blastLight({ at: { x: 0.09, y: 0, z: 0 }, size: 0.2, colour: [1, 0.5, 0.2], strength: 4 }, hull, slot);
    expect(got).toBe(slot);
    expect(got.at.x).toBeCloseTo(0.28, 9);
    const far = blastLight({ at: { x: 1.2, y: 0.3, z: -0.4 }, size: 0.2, colour: [1, 1, 1], strength: 2 }, hull, slot);
    expect(far).toBe(slot);
    expect([far.at.x, far.at.y, far.at.z]).toEqual([1.2, 0.3, -0.4]);
  });

  it('clamps a blast beside the ship in the map’s own frame on Low and High', () => {
    for (const detail of ['low', 'high']) {
      const blast = { at: new THREE.Vector3(400.02, 0, -900), size: 0.2, colour: [1, 0.6, 0.3], strength: 4 };
      const glowsSpy = { glows: (into) => ((into.length = 0), into.push(blast), into) };
      const key = new THREE.DirectionalLight('#fff8f0', 2.35);
      const scene = new THREE.Scene();
      const map2 = new THREE.Group();
      map2.position.set(-2 * 400, 0, -2 * -895);
      map2.scale.setScalar(2);
      const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 1e6);
      scene.add(map2, key, camera);
      const hero = new THREE.Group();
      hero.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial()));
      hero.position.set(400, 0, -900);
      map2.add(hero);
      map2.updateMatrixWorld(true);
      const space = createSpaceLight({
        renderer: fakeRenderer(),
        scene,
        map: map2,
        camera,
        house: fakeHouse(),
        key,
        ambient: null,
        sky: null,
        detail,
        hero: () => hero,
        hide: () => [],
        worlds: { near: () => [], sun: () => [0, 1, 0], lit: () => 1, albedo: () => '#0f6b70' },
        engine: () => ({ plume: null, colour: '#8fd0ff' }),
        blasts: glowsSpy,
        reflect: null,
      });
      space.frame({ yaw: 0 });
      space.draw(() => {});
      const pl = map2.children.find((o) => o.isPointLight && o.intensity > 0);
      expect(pl).toBeTruthy();
      const shipR = Math.hypot(1, 0.5, 2); // (half-diagonal of the 2x1x4 box in map2 space)
      expect(pl.position.distanceTo(hero.position)).toBeCloseTo(shipR + blast.size, 6);
      // (a second frame with the blast right at the ship's centre still stays finite and clamped)
      blast.at.copy(hero.position);
      space.draw(() => {});
      expect(pl.position.distanceTo(hero.position)).toBeCloseTo(shipR + blast.size, 6);
      expect(pl.position.toArray().every(Number.isFinite)).toBe(true);
      space.dispose();
    }
  });

  it('never evaluates the deferred hero thunk synchronously during construction', () => {
    const scene = new THREE.Scene();
    const map = new THREE.Group();
    const key = new THREE.DirectionalLight('#fff8f0', 2.35);
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 1e6);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    map.add(prop);
    scene.add(map, key, camera);
    const house = fakeHouse();
    house.adopt(scene);
    let ready = false;
    const heroGroup = new THREE.Group();
    const light = createSpaceLight({
      renderer: fakeRenderer(),
      scene,
      map,
      camera,
      house,
      key,
      ambient: null,
      sky: null,
      detail: 'low',
      hero: () => {
        if (!ready) throw new ReferenceError('Cannot access footOn before initialization');
        return heroGroup;
      },
      hide: () => [],
      worlds: { near: () => [], sun: () => [0, 1, 0], lit: () => 1, albedo: () => '#0f6b70' },
      engine: () => ({ plume: null, colour: '#8fd0ff' }),
      blasts: { glows: (into) => ((into.length = 0), into) },
      reflect: null,
    });
    ready = true;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial());
    heroGroup.add(hull);
    map.add(heroGroup);
    house.adopt(scene);
    expect(hull.castShadow).toBe(true);
    expect(hull.receiveShadow).toBe(true);
    light.dispose();
  });
});
