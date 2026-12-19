import { GROUND_AO } from './lightRules';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import flight, { AXES, KEYS, inputOf, modelSources, placeLandmark, settle, spawnOf, tierAt, tinted } from './module';
import { SHARED_KEYS } from './shared';
import { seeded } from '../../../lib/seeded';
import { WORLD_MB } from '../../worlds/worlds';
import { flightRoute, planetSpecOf } from './planets';
import { FRAME_METER } from './lightRules';
import { netKeyOf } from './flightProtocol';
import { ARRIVE } from '../../../lib/land/flight/arrival';
import { planetField } from '../../../lib/land/flight/field';
import { makeLeaf } from '../../../lib/land/flight/leafMesh';
import { MAX_DEPTH, leavesFor, sizeAt } from '../../../lib/land/flight/quadtree';
import { LAND } from '../../../lib/land/flight/touchdown';
import { SHIP } from './flightRules';
import { HULLS } from '../../../data/hulls';
import { local } from '../../../lib/hooks';
import { DOWN_KEYS, WALK_AXES, WALK_KEYS, flyKeys } from './landing';

// the room, as online.js's link answers, with what it was asked to join kept
const joined = vi.hoisted(() => []);
vi.mock('./online', async (importOriginal) => ({
  ...(await importOriginal()),
  createFlightOnline: (opts) => {
    joined.push(opts);
    const noop = () => {};
    return { status: 'off', update: noop, peers: () => [], shot: noop, built: noop, gone: noop, event: noop, cell: () => null, selfId: () => null, on: () => noop, stats: () => ({}), leave: noop };
  },
}));
// the shared world as it is, its options kept: the respawn it was handed is the turret's way to one
const sharedOpts = vi.hoisted(() => []);
vi.mock('./shared', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    createSharedWorld: (opts) => {
      sharedOpts.push(opts);
      return real.createSharedWorld(opts);
    },
  };
});
// the walk's footing as it is, each one made kept: a test counts what it's asked
const footings = vi.hoisted(() => []);
vi.mock('./footing', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    createFooting: (...a) => {
      const f = real.createFooting(...a);
      footings.push(f);
      return f;
    },
  };
});
// the arrival's run as it is, unless a test asks for one whose readying fails
const arrivalFails = vi.hoisted(() => ({ on: false, given: null }));
vi.mock('./arrive/run', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    createArrivalRun: (opts) => {
      const run = real.createArrivalRun(opts);
      if (!run) return run;
      if (arrivalFails.given) return { ...run, ready: async () => arrivalFails.given, focus: (ship) => ship, step: () => ({ dt: 1 / 30, look: null, snap: false }) };
      if (!arrivalFails.on) return run;
      return { ...run, ready: () => Promise.reject(new Error('a failing run')) };
    },
  };
});
import { createQuality } from '../../../runtime/quality';
import { createOrigin } from '../../../runtime/origin';
import { createEvents } from '../../../runtime/runtime';

// Astra on a hosted planet, as a stand-in: Node has no WebGL (./hosted/astra.js is shot in a browser).
// It is made, comes up after `loadIn` frames asked, and draws by calling the host's hook with the renderer
const astraFake = vi.hoisted(() => ({ made: [], loadIn: 3 }));
vi.mock('./hosted/astra', () => ({
  createHostedAstra: (opts) => {
    let asked = 0, frames = 0, done;
    const ready = new Promise((r) => (done = r));
    const fake = {
      opts, draws: [], disposed: false, ready,
      progress: () => Math.min(1, asked / astraFake.loadIn),
      stage: () => 'Preparing the ground',
      failed: () => null,
      loaded: () => ++asked > astraFake.loadIn,
      drawn: () => frames > 0,
      light: [0, 0.6, -0.8],
      draw(frame, hook) {
        if (asked <= astraFake.loadIn) return null;
        fake.draws.push(frame);
        hook(opts.renderer, {});
        if (!frames++) done();
        return { frame: frames };
      },
      dispose: () => (fake.disposed = true),
    };
    astraFake.made.push(fake);
    return fake;
  },
}));

// `answer`: the pool answers a leaf in process, as the terrain worker makes it
// (lib/land/flight/leafMesh.js's, one field a planet), so the ground comes in
// and the crash rule has ground to read; a raster stays asked. Without it,
// nothing is ever answered and no leaf is ever shown. (A leaf made once is
// handed out again, a copy, to the tests after: the same planet's same leaf.)
const made = new Map();
const fields = new Map();
function fakeRt({ answer = false } = {}) {
  const renderer = { toneMapping: 0, toneMappingExposure: 1, shadowMap: { enabled: true }, drawn: 0, autoClear: true, depthCleared: 0, render() {
    this.drawn++;
  }, clearDepth() {
    this.depthCleared++;
  }, getDrawingBufferSize: (v) => v.set(640, 360) };
  const bound = { keys: null };
  const asked = [];
  const reply = (msg) => {
    if (!answer || msg.type === 'raster') return new Promise(() => {});
    const id = `${msg.spec.id}@${msg.spec.round?.at}|${msg.key}|${msg.n}|${msg.tier}`;
    if (!made.has(id)) {
      if (!fields.has(msg.spec)) fields.set(msg.spec, planetField(msg.spec));
      made.set(id, makeLeaf(msg.spec, msg.leaf, { n: msg.n, field: fields.get(msg.spec), tier: msg.tier }));
    }
    return Promise.resolve({ ...structuredClone(made.get(id)), key: msg.key });
  };
  return {
    renderer,
    bound,
    asked,
    gfx: { renderer },
    quality: { tier: 'mid' },
    input: { bind: (k, o) => Object.assign(bound, { keys: k, axes: o.axes }), unbind: () => (bound.keys = null), setStick() {} },
    workers: { define() {}, request: (name, msg) => (asked.push(msg), reply(msg)), cancel() {}, close() {} },
    origin: createOrigin(),
    events: createEvents(),
  };
}
const snap = (axes = {}) => ({ axis: (n) => axes[n] ?? 0, stick: { x: 0, y: 0 } });

describe('the flight module', () => {
  it('is whole: glsl, its download as WORLD_MB says', () => {
    expect(flight).toMatchObject({ id: 'flight', shading: 'glsl', mb: WORLD_MB['/fly'] });
    expect(WORLD_MB['/fly']).toBe(24);
  });

  it('binds its keys, and flies the ship from them', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    // (the flight's own, and the shared world's: build, take down, fire)
    expect(rt.bound.keys).toEqual({ ...KEYS, ...SHARED_KEYS });
    // (the planet map's markers: no one heard, nothing built, offline and with no durable layer)
    expect([world.pilots(), world.built()]).toEqual([[], []]);
    expect(rt.bound.axes).toEqual(AXES);
    const z0 = world.ship.z;
    for (let i = 0; i < 30; i++) world.step(1 / 30, snap({ throttle: 1 }));
    expect(world.ship.z).toBeLessThan(z0 - 100);
    expect(world.ship.speed).toBeGreaterThan(200);
    world.draw({});
    expect(rt.renderer.drawn).toBe(1);
    // the ground was asked for: the ship's own first, at the finest depth (./groundCore.js), the rest of the
    // wanted leaves coarse first behind it
    expect(rt.asked.length).toBe(6);
    expect(rt.asked[0].leaf.d).toBe(MAX_DEPTH);
    expect(rt.asked[0].priority).toBe(-2);
    expect(rt.asked.every((m) => m.priority === -2)).toBe(true);
    world.dispose();
  });

  it('starts the selected Destroyer at cruise and flies it at its own pace before its mesh arrives', async () => {
    const get = vi.spyOn(local, 'get').mockImplementation((key) => key === 'tp-universe-ship' ? 'destroyer' : null);
    const world = await flight.create(fakeRt(), { spec: planetSpecOf('hoth') });
    try {
      const hull = HULLS.destroyer;
      expect(world.ship.speed).toBe(hull.cruise);
      world.throttle(1);
      world.step(1 / 30, snap({ yaw: 1 }));
      expect(world.ship.speed).toBeCloseTo(hull.cruise + hull.accel / 30);
      expect(world.ship.yaw).toBeCloseTo(hull.turn / 30);
    } finally {
      get.mockRestore();
      world.dispose();
    }
  });

  it('starts south of Echo Base, heading for it, well over the ground', () => {
    const s = spawnOf(planetSpecOf('hoth'), () => 12);
    expect(s).toMatchObject({ x: 1200, z: -800 + 3400, yaw: 0, y: 312 });
  });

  it('reads the stick into the axes', () => {
    expect(inputOf({ axis: (n) => (n === 'pitch' ? -1 : 0), stick: { x: 0.5, y: -0.5 } })).toEqual({ pitch: -1, roll: 0.5, yaw: 0, throttle: 0 });
  });

  it('uses Ultra for Astra land on desktop and tablet when selected', async () => {
    const rt = fakeRt();
    rt.quality = createQuality({ detail: 'ultra' });
    expect(rt.quality.tier).toBe('high');
    const spec = planetSpecOf('e:1,0:0:1');
    const firstLeaf = async () => {
      rt.asked.length = 0;
      const world = await flight.create(rt, { spec });
      try {
        world.step(1 / 30, snap());
        return rt.asked.find(m => m.leaf)?.tier;
      } finally {
        world.dispose();
      }
    };
    expect(flight.ultra4k).toBe(true);
    expect(await firstLeaf()).toBe('ultra');
    vi.stubGlobal('navigator', { maxTouchPoints: 5 });
    vi.stubGlobal('matchMedia', q => ({ matches: q === '(any-pointer: coarse)' }));
    try {
      expect(await firstLeaf()).toBe('ultra');
      rt.quality = createQuality({ detail: 'mid' });
      expect(await firstLeaf()).toBe('mid');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sheds a tier as the pace steps down', () => {
    expect(tierAt('ultra', 0)).toBe('ultra');
    expect(tierAt('ultra', 2)).toBe('high');
    expect(tierAt('high', 0)).toBe('high');
    expect(tierAt('high', 2)).toBe('mid');
    expect(tierAt('high', 4)).toBe('low');
    expect(tierAt('low', 4)).toBe('low');
  });

  it('readies the walker as the world is made: in the look, then compiled behind the frames', async () => {
    const rt = fakeRt();
    const asked = [];
    rt.gfx.compile = vi.fn((root, camera, scene) => {
      asked.push({ root, camera, scene, look: Boolean(root.getObjectByName('flight-walker-stand-in')?.material.userData.house) });
      return Promise.resolve();
    });
    const { spec, landing } = flightRoute('e:2,1:3:0', { search: '?at=12,-40,90' });
    const world = await flight.create(rt, { spec, landing });
    const holder = world.scene.getObjectByName('flight-walker');
    expect(holder.visible).toBe(false);
    const ready = asked.filter((a) => a.root === holder);
    expect(ready).toHaveLength(1);
    expect(ready[0]).toMatchObject({ scene: world.scene, look: true });
    expect(ready[0].camera.isCamera).toBe(true);
    world.dispose();
  });

  it('flies the ship you fly round the map in the wedge’s place: readied as the walker is, stepped, and freed', async () => {
    const rt = fakeRt();
    const compiled = [];
    rt.gfx.compile = vi.fn((root) => (compiled.push(root), Promise.resolve()));
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.26), new THREE.MeshStandardMaterial()));
    const hero = { kind: 'falcon', group: model, whole: Promise.resolve(false), park: vi.fn(), seated: vi.fn(), setThrottle: vi.fn(), update: vi.fn(), dispose: vi.fn() };
    const asked = [];
    const shipFace = async () => ({ loadHeroShip: async (opts) => (asked.push(opts), hero) });
    const world = await flight.create(rt, { spec: planetSpecOf('hoth'), shipFace });
    const wedge = world.scene.getObjectByName('flight-ship').children[0];
    expect(wedge.visible).toBe(false); // (never the wedge first: the ship's own model, or its built hull where none comes)
    await vi.waitFor(() => expect(world.scene.getObjectByName('flight-ship-worn')).toBeDefined());
    expect(wedge.visible).toBe(false);
    // (its shaders made behind the frames, in the house look, before it shows: the module's warm-up, lent to the loader too)
    expect(compiled).toContain(model);
    expect(model.children[0].material.userData.house).toBeTruthy();
    expect(typeof asked[0].ready).toBe('function');
    expect(model.parent.parent).toBe(world.scene.getObjectByName('flight-ship'));
    world.step(1 / 30, snap({ throttle: 1 }));
    expect(hero.park).toHaveBeenLastCalledWith(false);
    expect(hero.setThrottle).toHaveBeenCalled();
    expect(hero.update).toHaveBeenCalledTimes(1);
    world.dispose();
    expect(hero.dispose).toHaveBeenCalledTimes(1);
    // (out of the scene before the scene frees what is in it)
    expect(model.parent).toBeNull();
  });

  it('makes no walker where nobody gets out: a named world, or a deck of cloud', async () => {
    for (const id of ['hoth', 'bespin']) {
      const rt = fakeRt();
      rt.gfx.compile = vi.fn(() => Promise.resolve());
      const world = await flight.create(rt, { spec: planetSpecOf(id) });
      expect(world.scene.getObjectByName('flight-walker'), id).toBeUndefined();
      expect(rt.gfx.compile, id).not.toHaveBeenCalled();
      // (it answers as one all the same: no ship's name, nothing to show, nothing to free)
      for (let i = 0; i < 3; i++) world.step(1 / 30, snap());
      world.dispose();
    }
  });

  it('puts the renderer back as it found it', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('tatooine') });
    world.dispose();
    expect(rt.renderer).toMatchObject({ toneMapping: 0, toneMappingExposure: 1, shadowMap: { enabled: true } });
    expect(rt.bound.keys).toBeNull();
  });

  it('draws through the runtime’s chain where there is one: a frame of scene light, developed at the tier’s level', async () => {
    const rt = fakeRt();
    const chains = [];
    const post = { state: { samples: 0, smaa: true }, composer: { readBuffer: {} }, render: vi.fn(), setSize: vi.fn(), dispose: vi.fn() };
    rt.gfx.post = (passes) => (chains.push(passes), post);
    rt.gfx.compile = vi.fn(() => Promise.resolve());
    const world = await flight.create(rt, { spec: planetSpecOf('tatooine') });
    expect(chains.length).toBe(1);
    expect(chains[0].map((p) => p.kind)).toEqual(['render', 'ao', 'output']);
    expect(chains[0][1]).toMatchObject({ radius: GROUND_AO.radius, intensity: GROUND_AO.intensity });
    expect(chains[0][2].develop).toEqual({ level: 'mid' });
    // (the dome and the air write light: worked back from this frame's exposure)
    const { scene } = chains[0][0];
    const sky = scene.children.find((o) => o.material?.uniforms?.uShown);
    rt.renderer.toneMappingExposure = 0.8;
    world.draw({ renderer: rt.renderer });
    expect(post.render).toHaveBeenCalledTimes(1);
    expect(rt.renderer.drawn).toBe(0);
    expect(sky.material.uniforms.uShown.value).toBe(0.8);
    expect(world.light().developed).toMatchObject({ level: 'mid', smaa: true });
    // (what is readied behind the frames is readied for the frame it is drawn into)
    expect(rt.gfx.compile.mock.calls.every((c) => c[3] === post.composer.readBuffer)).toBe(true);
    world.resize(800, 600);
    expect(post.setSize).toHaveBeenCalledWith(800, 600);
    world.dispose();
    expect(post.dispose).toHaveBeenCalledTimes(1);
  });

  it('meters the developed frame: asks for a reading every fifth of a second and moves the exposure from the prediction by it', async () => {
    const rt = fakeRt();
    const metering = { meter: vi.fn(), light: null };
    const post = { state: {}, composer: { readBuffer: {}, passes: [{}, { develop: metering }] }, render: vi.fn(), setSize: vi.fn(), dispose: vi.fn() };
    rt.gfx.post = () => post;
    const world = await flight.create(rt, { spec: planetSpecOf('tatooine') });
    const before = rt.renderer.toneMappingExposure;
    // (no reading yet: the prediction's exposure)
    world.step(1 / 30, snap());
    expect(metering.meter).toHaveBeenCalledTimes(1);
    expect(rt.renderer.toneMappingExposure).toBe(before);
    expect(world.light().metered).toBeNull();
    for (let i = 0; i < 4; i++) world.step(1 / 30, snap());
    expect(metering.meter).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 3; i++) world.step(1 / 30, snap());
    expect(metering.meter).toHaveBeenCalledTimes(2);
    // (a frame far darker than predicted, a hull over the eye: the exposure opens toward its bound)
    metering.light = -20;
    for (let i = 0; i < 90; i++) world.step(1 / 30, snap());
    const m = world.light().metered;
    expect(m.stops).toBeCloseTo(FRAME_METER.up, 3);
    expect(rt.renderer.toneMappingExposure).toBeCloseTo(m.base * 2 ** FRAME_METER.up, 4);
    world.dispose();
  });

  it('follows the origin when the ship goes far', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    world.ship = { x: 120000 };
    rt.origin.check(world.anchor());
    expect(rt.origin.at[0]).toBe(100000);
    world.step(1 / 60, snap());
    world.dispose();
  });

  it('takes the site’s high-detail model on a strong machine, the light one otherwise', () => {
    const m = { url: '/models/a.lod1.glb', hq: 'models/a.ultra.glb' };
    expect(modelSources(m, { strong: true })).toEqual(['/models/a.ultra.glb', '/models/a.lod1.glb']);
    expect(modelSources(m, { strong: false })).toEqual(['/models/a.lod1.glb']);
    expect(modelSources({ url: '/models/b.glb' }, { strong: true })).toEqual(['/models/b.glb']);
    // (and on Low a part's lightest cut first where it names one, `lo`)
    expect(modelSources({ url: '/models/c.glb', lo: 'models/c.lo.glb', hq: 'models/c.hq.glb' }, { strong: false, low: true })).toEqual(['/models/c.lo.glb', '/models/c.glb']);
    expect(modelSources({ url: '/models/c.glb', lo: 'models/c.lo.glb' }, { strong: false })).toEqual(['/models/c.glb']);
    // (a part's ultra cut, at the ultra level alone and before everything else; High never asks for it)
    const u = { url: '/models/c.glb', ultra: 'models/c.ultra.glb' };
    expect(modelSources(u, { strong: true, ultra: true })).toEqual(['/models/c.ultra.glb', '/models/c.glb']);
    expect(modelSources(u, { strong: true })).toEqual(['/models/c.glb']);
    expect(modelSources(u, { strong: true, ultra: false })).toEqual(['/models/c.glb']);
    expect(modelSources({ ...m, ultra: 'models/a.4k.glb' }, { strong: true, ultra: true })).toEqual(['/models/a.4k.glb', '/models/a.ultra.glb', '/models/a.lod1.glb']);
  });

  it('scales a landmark to its metres along its axis, its foot where it stood', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4).translate(0, 0.5, 0)));
    placeLandmark(root, { metres: 400, along: 'z', yaw: 1 });
    const size = new THREE.Box3().setFromObject(new THREE.Group().add(root.clone().rotateY(-1))).getSize(new THREE.Vector3());
    expect(root.scale.x).toBeCloseTo(100, 6);
    expect(size.z).toBeCloseTo(400, 3);
    expect(root.rotation.y).toBe(1);
  });

  it('lays a place’s buildings out round it, the centre one in its middle, the same every visit', () => {
    const poi = { at: [900, 600], r: 260 };
    const parts = [{ url: 'a', count: 1, centre: true }, { url: 'b', count: 20 }];
    const a = settle(poi, parts, seeded(4));
    expect(a).toHaveLength(21);
    expect(a[0]).toMatchObject({ x: 900, z: 600 });
    for (const s of a.slice(1)) {
      const d = Math.hypot(s.x - 900, s.z - 600);
      expect(d).toBeGreaterThanOrEqual(0.12 * 260 - 1e-9);
      expect(d).toBeLessThanOrEqual(0.7 * 260 + 1e-9);
    }
    expect(settle(poi, parts, seeded(4))).toEqual(a);
  });

  it('stands a part at each of its own spots, as written, and takes nothing from the seed for it', () => {
    const poi = { at: [900, 600], r: 260 };
    const seeded20 = { url: 'b', count: 20 };
    const placed = { url: 'c', spots: [[10, -20, 1.5], [-40, 5]] };
    const a = settle(poi, [placed, seeded20], seeded(4));
    expect(a.slice(0, 2)).toEqual([{ part: placed, x: 910, z: 580, yaw: 1.5 }, { part: placed, x: 860, z: 605, yaw: 0 }]);
    // (the seeded part's places are what they were with no placed part before it)
    expect(a.slice(2)).toEqual(settle(poi, [seeded20], seeded(4)));
  });

  it('scales a landmark by its longest side, asked to', () => {
    const root = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(2, 8, 4)));
    placeLandmark(root, { metres: 40, along: 'max' });
    expect(root.scale.x).toBeCloseTo(5, 6);
  });

  it('tints a copy of a model, its materials copied once and the original left as it was', () => {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const root = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), m), new THREE.Mesh(new THREE.BoxGeometry(), m));
    const t = tinted(root, '#ff0000');
    const mats = [];
    t.traverse((o) => o.isMesh && mats.push(o.material));
    expect(mats[0]).toBe(mats[1]);
    expect(mats[0]).not.toBe(m);
    expect(mats[0].color.getHexString()).toBe('ff0000');
    expect(m.color.getHexString()).toBe('ffffff');
  });
});

describe('the flight under its menu', () => {
  const frame = (world, rt) => {
    world.step(1 / 30, snap({ throttle: 1 }));
    world.draw({});
    return rt.renderer.drawn;
  };

  it('holds still: one more frame drawn, then none asked for and nothing flown', async () => {
    const rt = fakeRt();
    rt.invalidate = vi.fn();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    expect(frame(world, rt)).toBe(1);
    expect(world.wants()).toBe(true);
    world.setStill(true);
    expect(rt.invalidate).toHaveBeenCalledTimes(1);
    const at = { ...world.ship };
    // (the frame it owes: the picture under the sheet is the present one)
    expect(world.wants()).toBe(true);
    expect(frame(world, rt)).toBe(2);
    expect(world.wants()).toBe(false);
    expect(frame(world, rt)).toBe(2);
    expect(world.ship).toEqual(at);
    world.dispose();
  });

  it('lets the shots set and hold the weather’s clock, so a pair meets one sky', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    world.step(1 / 30, snap());
    world.weather.at(1234);
    expect(world.weather.t).toBe(1234);
    world.step(1 / 30, snap());
    expect(world.weather.t).toBeCloseTo(1234 + 1 / 30, 6);
    world.weather.hold(true);
    world.step(1 / 30, snap());
    world.step(1 / 30, snap());
    expect(world.weather.t).toBeCloseTo(1234 + 1 / 30, 6);
    world.weather.at(Number.NaN);
    expect(world.weather.t).toBeCloseTo(1234 + 1 / 30, 6);
    world.weather.hold(false);
    world.step(1 / 30, snap());
    expect(world.weather.t).toBeCloseTo(1234 + 2 / 30, 6);
    world.dispose();
  });

  it('flies on from where it was as the menu shuts, the frame on closing the present one', async () => {
    const rt = fakeRt();
    rt.invalidate = vi.fn();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    frame(world, rt);
    world.setStill(true);
    frame(world, rt);
    const z = world.ship.z;
    world.setStill(false);
    expect(rt.invalidate).toHaveBeenCalledTimes(2);
    expect(world.wants()).toBe(true);
    expect(frame(world, rt)).toBe(3);
    expect(world.ship.z).toBeLessThan(z);
    // (asked for again what it was already: no frame kicked for nothing)
    world.setStill(false);
    expect(rt.invalidate).toHaveBeenCalledTimes(2);
    world.dispose();
  });

  it('draws once more when its box changes size under the menu: a resized canvas is a cleared one', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    frame(world, rt);
    world.setStill(true);
    frame(world, rt);
    expect(world.wants()).toBe(false);
    world.resize(800, 500);
    expect(world.wants()).toBe(true);
    expect(frame(world, rt)).toBe(3);
    expect(world.wants()).toBe(false);
    world.dispose();
  });

  it('still hears a controller: Start and Back reach the page, and its frames go on, drawing nothing', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    const heard = [];
    rt.events.onAny((type) => heard.push(type));
    frame(world, rt);
    world.setStill(true);
    frame(world, rt);
    const at = { ...world.ship };
    world.step(1 / 30, { ...snap({ throttle: 1 }), pad: { lx: 0, ly: -1 }, tapped: { start: true } });
    world.draw({});
    expect(heard).toContain('pad-menu');
    expect(world.wants()).toBe(true);
    expect(rt.renderer.drawn).toBe(2);
    expect(world.ship).toEqual(at);
    world.step(1 / 30, { ...snap(), pad: { lx: 0, ly: 0 }, tapped: { back: true } });
    expect(heard).toContain('pad-map');
    // (the controller gone: no frame asked for again)
    world.step(1 / 30, snap());
    expect(world.wants()).toBe(false);
    world.dispose();
  });
});

describe('the flight, readied before its first frame', () => {
  it('asks for the ground and waits for the first of it, then draws once, before any step', async () => {
    const rt = fakeRt({ answer: true });
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    const said = [];
    expect(rt.asked.length).toBe(0);
    await world.prepare((value, step) => said.push(step), { alive: () => true });
    expect(rt.asked.length).toBeGreaterThan(0);
    expect(world.stats().leaves).toBeGreaterThan(0);
    expect(rt.renderer.drawn).toBe(1);
    expect(said).toEqual(['load', 'first draw', 'first draw']);
    world.dispose();
  });

  it('stops when the world is let go meanwhile, drawing nothing', async () => {
    const rt = fakeRt();
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    let alive = true;
    const ready = world.prepare(null, { alive: () => alive });
    alive = false;
    await ready;
    expect(rt.renderer.drawn).toBe(0);
    world.dispose();
  });
});

describe('a flight sent to a spot', () => {
  const ID = 'e:2,1:3:0';

  it('starts over the spot it lands at', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    expect(landing.chart).toMatch(/^\d+,\d+$/);
    const world = await flight.create(fakeRt(), { spec, landing });
    expect(world.ship).toMatchObject({ x: landing.start[0], z: landing.start[1], yaw: landing.yaw, speed: ARRIVE.speed });
    expect(world.ship.pitch).toBeLessThan(0);
    // (low over the ground there: the field's, while the ground drawn isn't in)
    expect(world.ship.y).toBeCloseTo(planetField(spec).heightAt(...landing.start) + ARRIVE.up, 6);
    world.dispose();
  });

  it('prepares and starts exactly as it always has with no arrival asked for', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    const rt = fakeRt({ answer: true });
    const world = await flight.create(rt, { spec, landing });
    const first = { ...world.ship };
    const said = [];
    // The actual ground at the requested spot must be in before handover.
    await world.prepare((value, step) => said.push([value, step]), { alive: () => true });
    expect(said[0]).toEqual([0, 'load']);
    expect(said.at(-1)).toEqual([1, 'draw']);
    expect(world.ship).toEqual(first);
    expect(world.landing.phase).toBe('fly');
    expect(world.landing.arrival()).toBeNull();
    expect(world.landing.arriving()).toBeNull();
    world.dispose();
  }, 30_000);

  it('falls back to the old start when the arrival’s readying fails, its loader never stuck', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    const rt = fakeRt({ answer: true });
    arrivalFails.on = true;
    const world = await flight.create(rt, { spec, landing, arrival: 'crash', from: 'universe' });
    const first = { ...world.ship };
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const said = [];
      await world.prepare((value, step) => said.push(step), { alive: () => true });
      expect(said.at(-1)).toBe('draw');
      expect(rt.renderer.drawn).toBe(1);
      expect(world.landing.phase).toBe('fly');
      expect(world.ship).toEqual(first);
      expect(world.landing.arrival()).toMatchObject({ want: 'crash' });
      expect(log).toHaveBeenCalledWith(expect.stringContaining('a failing run'));
      // (and the visitor is told, once, on the first frame that runs: a crash asked for is never a quiet start)
      const toasts = [];
      rt.events.on('toast', (e) => toasts.push(e.text));
      world.step(1 / 30, snap());
      world.step(1 / 30, snap());
      expect(toasts.filter((t) => /crash could not be made ready/.test(t))).toHaveLength(1);
    } finally {
      arrivalFails.on = false;
      log.mockRestore();
      world.dispose();
    }
  }, 30_000);

  it('shows the arrival’s climb on the HUD as it dives', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    const rt = fakeRt({ answer: true });
    // (an arrival handed in whole: diving at 60 m/s, the flight's own chase)
    const dive = (t) => ({ ship: { x: landing.start[0], y: 900 - 60 * t, z: landing.start[1] + 100 * t, pitch: -0.5, yaw: 0, roll: 0, speed: 120, vy: -60 }, camera: null, beat: 'dive' });
    arrivalFails.given = { kind: 'smooth', T: 30, still: null, at: dive, end: { phase: 'fly', ship: dive(30).ship } };
    const world = await flight.create(rt, { spec, landing, arrival: 'smooth', from: 'universe' });
    const climbs = [];
    rt.events.on('hud', (e) => climbs.push(e.climb));
    try {
      await world.prepare(null, { alive: () => true });
      expect(world.landing.phase).toBe('arrive');
      for (let i = 0; i < 12; i++) world.step(1 / 30, snap());
      expect(world.landing.phase).toBe('arrive');
      expect(climbs.length).toBeGreaterThan(0);
      expect(climbs.every((c) => c === -60)).toBe(true);
    } finally {
      arrivalFails.given = null;
      world.dispose();
    }
  }, 30_000);

  it('starts where it always has with no spot', async () => {
    const spec = planetSpecOf('hoth');
    const world = await flight.create(fakeRt(), { spec, landing: null });
    expect(world.ship).toMatchObject({ x: 1200, z: -800 + 3400, yaw: 0, pitch: 0 });
    world.dispose();
  });

  it('joins the room of the chart it flies', async () => {
    const route = flightRoute(ID, { search: '?at=12,-40,90' });
    const landing = { ...route.landing, chart: '4,7' };
    joined.length = 0;
    const world = await flight.create(fakeRt(), { spec: route.spec, landing });
    world.shared.join('Alpha');
    expect(joined.map((o) => o.planetId)).toEqual([netKeyOf(route.spec.id, '4,7')]);
    world.dispose();
    joined.length = 0;
    const hoth = await flight.create(fakeRt(), { spec: planetSpecOf('hoth') });
    hoth.shared.join('Alpha');
    expect(joined.map((o) => o.planetId)).toEqual(['hoth']);
    hoth.dispose();
  });
});

// ── Landing, walking and taking off, on real ground ──
// (each makes the ground's leaves in process, a second or two alone, longer on a busy machine)

const flush = () => new Promise((r) => setTimeout(r, 0));
// Dry ground on the desert planet.
const SEARCH = '?at=20,-40,90';
const press = (...codes) => ({ axis: () => 0, action: () => false, stick: { x: 0, y: 0 }, keys: new Set(codes), pressed: new Set(codes) });
// one frame: the landing's clock (performance, faked) moved by the frame's time, the answers let in
async function frame(world, dt = 1 / 10, s = snap()) {
  vi.advanceTimersByTime(dt * 1000);
  world.step(dt, s);
  await flush();
}
// the ground under the ship in and settled, the ship held still over it
async function settled(world, frames = 400) {
  const still = { ...world.ship, pitch: 0, roll: 0 };
  for (let i = 0; i < frames; i++) {
    world.ship = still;
    await frame(world, 1 / 30);
    const s = world.stats();
    if (Number.isFinite(world.groundUnder()) && !s.flying && !s.pending && i > 2) return true;
  }
  return false;
}
async function untilPhase(world, phase, frames = 200, s = snap()) {
  for (let i = 0; i < frames && world.landing.phase !== phase; i++) await frame(world, 1 / 10, s);
  return world.landing.phase;
}
// a generated round planet, sent to a spot with flat ground in reach, its ground in under the ship
async function flyingWorld({ from = 'universe' } = {}) {
  const rt = fakeRt({ answer: true });
  const toasts = [];
  rt.events.on('toast', (e) => toasts.push(e.text));
  const { spec, landing } = flightRoute('e:2,1:3:0', { search: SEARCH });
  sharedOpts.length = 0;
  const world = await flight.create(rt, { spec, landing, from });
  expect(await settled(world)).toBe(true);
  return { rt, world, toasts, spec };
}
// the same, parked there (flat ground in reach, asserted)
async function parkedWorld(opts) {
  const got = await flyingWorld(opts);
  expect(got.world.landing.land()).not.toBeNull();
  expect(await untilPhase(got.world, 'down')).toBe('down');
  return got;
}

describe('the flight’s crash rule, with the ground in', () => {
  it('puts a ship under the clearance back up, once the ground is in', { timeout: 30_000 }, async () => {
    const rt = fakeRt({ answer: true });
    const toasts = [];
    rt.events.on('toast', (e) => toasts.push(e.text));
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    let i = 0;
    for (; i < 200 && !Number.isFinite(world.groundUnder()); i++) {
      world.step(1 / 30, snap());
      await flush();
    }
    expect(Number.isFinite(world.groundUnder())).toBe(true);
    const g = world.groundUnder();
    // (half the clearance up: the step carries the ship 4 m on, and the ground first in under it is the
    // finest, its own, which can fall half a metre in that)
    world.ship = { y: g + 1.5, pitch: 0, speed: 120, vy: 0 };
    world.step(1 / 30, snap());
    expect(toasts).toContain('Too low: back up you go.');
    expect(world.ship.y - (g + 1.5)).toBeGreaterThan(150);
    world.dispose();
  });

  it('rests a hovering ship on the sea, not on the floor under it', { timeout: 30_000 }, async () => {
    const rt = fakeRt({ answer: true });
    const hoth = planetSpecOf('hoth');
    const probe = await flight.create(fakeRt({ answer: true }), { spec: hoth });
    for (let i = 0; i < 200 && !Number.isFinite(probe.groundUnder()); i++) {
      probe.step(1 / 30, snap());
      await flush();
    }
    const level = probe.groundUnder() + 40;
    probe.dispose();
    const world = await flight.create(rt, { spec: { ...hoth, water: { kind: 'sea', level } } });
    for (let i = 0; i < 200 && !Number.isFinite(world.groundUnder()); i++) {
      world.step(1 / 30, snap());
      await flush();
    }
    world.ship = { y: level + 1, pitch: 0, roll: 0, speed: 0, vy: -5 };
    world.step(1 / 30, snap());
    expect(world.landing.phase).toBe('fly');
    expect(world.ship.y).toBeCloseTo(level + SHIP.clearance, 3);
    world.dispose();
  });

  it('holds a slow, level ship over the ground rather than crashing it, where nobody lands', { timeout: 30_000 }, async () => {
    const rt = fakeRt({ answer: true });
    const toasts = [];
    rt.events.on('toast', (e) => toasts.push(e.text));
    const world = await flight.create(rt, { spec: planetSpecOf('hoth') });
    for (let i = 0; i < 200 && !Number.isFinite(world.groundUnder()); i++) {
      world.step(1 / 30, snap());
      await flush();
    }
    const g = world.groundUnder();
    expect(Number.isFinite(g)).toBe(true);
    world.ship = { y: g + 1, pitch: 0, roll: 0, speed: 0, vy: 0 };
    world.step(1 / 30, snap());
    expect(toasts).not.toContain('Too low: back up you go.');
    expect(world.landing.phase).toBe('fly');
    expect(world.ship.y - world.groundUnder()).toBeGreaterThanOrEqual(SHIP.clearance - 0.5);
    expect(world.ship.y - world.groundUnder()).toBeLessThan(10);
    world.dispose();
  });
});

describe('landing, walking and taking off', () => {
  it('lands only where it may: a generated planet with ground', async () => {
    const hoth = await flight.create(fakeRt(), { spec: planetSpecOf('hoth') });
    expect(hoth.landing.land()).toBeNull();
    expect(hoth.landing.takeoff()).toBe(false);
    expect(hoth.landing.phase).toBe('fly');
    // (and draws nothing it didn't: there is no walker to get out)
    for (let i = 0; i < 5; i++) hoth.step(1 / 30, press('KeyL', 'KeyG', 'KeyT'));
    expect(hoth.landing.phase).toBe('fly');
    expect(hoth.scene.getObjectByName('flight-walker')).toBeUndefined();
    hoth.dispose();
    // (Bespin's deck is cloud: nothing to set down on, nor any orbit to go back to)
    const bespin = await flight.create(fakeRt(), { spec: planetSpecOf('bespin') });
    expect(bespin.landing.land()).toBeNull();
    bespin.dispose();
  });

  it('rebinds the keys as the phases change, and unbinds on dispose', { timeout: 30_000 }, async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const rt = fakeRt({ answer: true });
      const { spec, landing } = flightRoute('e:2,1:3:0', { search: SEARCH });
      const world = await flight.create(rt, { spec, landing, from: 'universe' });
      expect(rt.bound.keys).toEqual(flyKeys({ walkable: true, canLeave: true }));
      expect(rt.bound.axes).toEqual(AXES);
      expect(await settled(world)).toBe(true);
      expect(world.landing.land()).not.toBeNull();
      expect(rt.bound).toMatchObject({ keys: {}, axes: {} });
      expect(await untilPhase(world, 'down')).toBe('down');
      expect(rt.bound).toMatchObject({ keys: DOWN_KEYS, axes: {} });
      expect(world.landing.out()).toBe(true);
      expect(rt.bound).toMatchObject({ keys: WALK_KEYS, axes: WALK_AXES });
      await frame(world);
      expect(world.landing.board()).toBe(true);
      expect(rt.bound).toMatchObject({ keys: DOWN_KEYS, axes: {} });
      world.dispose();
      expect(rt.bound.keys).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('never sends a landed ship back up', { timeout: 30_000 }, async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const { world, toasts } = await parkedWorld();
      // the premises: today's rule would fire here
      expect(LAND.rest).toBeLessThan(SHIP.clearance);
      expect(Number.isFinite(world.groundUnder())).toBe(true);
      expect(world.ship.y - world.groundUnder()).toBeLessThan(SHIP.clearance);
      const y = world.ship.y;
      for (let i = 0; i < 60; i++) await frame(world);
      expect(world.ship.y).toBe(y);
      expect(world.landing.out()).toBe(true);
      for (let i = 0; i < 60; i++) await frame(world);
      expect(world.landing.phase).toBe('walk');
      expect(world.ship.y).toBe(y);
      expect(toasts).not.toContain('Too low: back up you go.');
      // both ways to a respawn, walking and parked: the turret's (the shared world's) and the checks'.
      // Every frame: a respawn kept would put the ship 200 m up for a frame, the parked ship's
      // place putting it back the next, so a look at the last frame alone would miss it
      expect(sharedOpts).toHaveLength(1);
      for (const ask of [() => sharedOpts[0].respawn(), () => world.respawn()]) {
        ask();
        for (let i = 0; i < 10; i++) {
          await frame(world);
          expect(world.ship.y, `walking, frame ${i}`).toBe(y);
        }
      }
      world.landing.walker.teleport(world.ship.x + 6, world.ship.z);
      expect(world.landing.board()).toBe(true);
      for (const ask of [() => sharedOpts[0].respawn(), () => world.respawn()]) {
        ask();
        for (let i = 0; i < 10; i++) {
          await frame(world);
          expect(world.ship.y, `parked, frame ${i}`).toBe(y);
        }
      }
      // then lifted off and flown on: no step jumps (a respawn kept from the ground would, by about 200 m)
      let last = world.ship.y;
      let worst = 0;
      await frame(world, 1 / 10, press('ShiftLeft'));
      expect(world.landing.phase).toBe('lift');
      for (let i = 0; i < 160; i++) {
        await frame(world);
        worst = Math.max(worst, Math.abs(world.ship.y - last));
        last = world.ship.y;
      }
      expect(world.landing.phase).toBe('fly');
      expect(worst).toBeLessThan(50);
      expect(toasts).not.toContain('Too low: back up you go.');
      world.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets a respawn asked for in flight go when the HUD sets the ship down before the next frame', { timeout: 30_000 }, async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const { world, toasts } = await flyingWorld();
      // (a turret's hit, then L pressed on the HUD, both between two frames: the landing's path owns the ship)
      world.respawn();
      expect(world.landing.land()).not.toBeNull();
      expect(world.landing.phase).toBe('land');
      let last = world.ship.y;
      let worst = 0;
      for (let i = 0; i < 200 && world.landing.phase !== 'down'; i++) {
        await frame(world);
        worst = Math.max(worst, Math.abs(world.ship.y - last));
        last = world.ship.y;
      }
      expect(world.landing.phase).toBe('down');
      // (a respawn kept into the landing would jump the ship by about 120 m, to 200 m over the ground)
      expect(worst).toBeLessThan(50);
      expect(toasts).not.toContain('Too low: back up you go.');
      world.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('never sends a ship taking off back up either', { timeout: 30_000 }, async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const { world } = await parkedWorld();
      world.respawn();
      expect(world.landing.takeoff()).toBe(true);
      let last = world.ship.y;
      let worst = 0;
      for (let i = 0; i < 80 && world.landing.phase === 'lift'; i++) {
        await frame(world);
        worst = Math.max(worst, Math.abs(world.ship.y - last));
        last = world.ship.y;
      }
      expect(world.landing.phase).toBe('leave');
      expect(worst).toBeLessThan(50);
      world.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('anchors the origin and streams the ground round the walker, working out where it is once a frame', { timeout: 30_000 }, async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const { rt, world } = await parkedWorld();
      // (before it steps out, the checks read the ground under the parked ship)
      expect(world.landing.walker.at()).toBeNull();
      expect(world.landing.walker.under()).toBe(world.groundUnder());
      expect(world.landing.walker.depth()).toBe(MAX_DEPTH);
      world.landing.out();
      await frame(world);
      const here = world.landing.walker.at();
      expect(world.anchor()).toEqual(here);
      // 300 m off along its heading
      const ship = world.ship;
      const d = [here[0] - ship.x, here[2] - ship.z];
      const k = 300 / Math.hypot(...d);
      world.landing.walker.teleport(here[0] + d[0] * k, here[2] + d[1] * k);
      const from = rt.asked.length;
      await frame(world);
      const there = world.landing.walker.at();
      expect(Math.hypot(there[0] - here[0], there[2] - here[2])).toBeGreaterThan(290);
      expect(world.anchor()).toEqual(there);
      for (let i = 0; i < 10; i++) await frame(world);
      const CELL = sizeAt(MAX_DEPTH);
      const round = (x, z) => leavesFor((Math.floor(x / CELL) + 0.5) * CELL, (Math.floor(z / CELL) + 0.5) * CELL);
      const byWalker = round(there[0], there[2]);
      const byShip = round(ship.x, ship.z);
      const asked = rt.asked.slice(from).map((m) => m.key);
      expect(asked.length).toBeGreaterThan(0);
      for (const key of asked) expect(byWalker.has(key), key).toBe(true);
      expect(asked.some((key) => !byShip.has(key))).toBe(true);
      // (and the feet on the ground drawn there)
      expect(there[1]).toBeCloseTo(world.landing.walker.under(), 6);
      // and every frame, a long way off, as the leaves come in under them one finer than the last:
      // each frame's place is worked out on the ground that frame draws
      world.landing.walker.teleport(there[0] + 4000, there[2]);
      const depths = new Set();
      let off = 0;
      for (let i = 0; i < 80 && !(depths.has(MAX_DEPTH) && !world.stats().pending); i++) {
        await frame(world);
        const under = world.landing.walker.under();
        depths.add(world.landing.walker.depth());
        if (Number.isFinite(under)) off = Math.max(off, Math.abs(world.landing.walker.at()[1] - under));
      }
      expect([...depths].filter((d) => d >= 0).length).toBeGreaterThan(1);
      expect(depths.has(MAX_DEPTH)).toBe(true);
      expect(off).toBeLessThan(1e-6);
      // where the walker is, worked out once a frame for all that reads it (the origin, the
      // ground, the figure, the camera and the HUD's way back), and which way it faces, once
      const footing = footings.at(-1);
      const real = { at: footing.at, yaw: footing.yaw };
      const read = { at: 0, yaw: 0 };
      footing.at = (w) => (read.at++, real.at(w));
      footing.yaw = (w) => (read.yaw++, real.yaw(w));
      for (let i = 0; i < 10; i++) {
        rt.origin.check(world.anchor());
        await frame(world, 1 / 10, press('KeyW'));
      }
      Object.assign(footing, real);
      expect(world.landing.phase).toBe('walk');
      // (each of the two out, you and the other one of the crew beside you: lib/pair.js)
      expect(read).toEqual({ at: 20, yaw: 20 });
      world.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a hosted planet', () => {
  // A former sector address with an Astra desert surface.
  const ID = 'e:2,1:3:0';

  it('is Astra’s to draw: the site draws no sky, water or weather, its leaves to depth alone, its things in Astra’s hook', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    expect(spec.hosted).toBeTruthy();
    const rt = fakeRt({ answer: true });
    astraFake.made.length = 0;
    const world = await flight.create(rt, { spec, landing });
    // (made as the world is: the moment the visitor commits to the planet)
    expect(astraFake.made).toHaveLength(1);
    const astra = astraFake.made[0];
    expect(astra.opts).toMatchObject({ renderer: rt.renderer, spec, tier: 'mid' });
    const shown = [];
    world.scene.traverseVisible((o) => shown.push(o.name));
    expect(shown.some((n) => /water|weather|sky/i.test(n))).toBe(false);
    // (the ground's leaves, when they come, wear the depth alone; no cover, scans or tufts are made)
    expect(world.scene.getObjectByName('flight-ground').children.filter((c) => c.material && c.material.name !== 'flight-ground-hosted')).toEqual([]);
    // Flight preparation progresses monotonically through the first draw.
    const said = [];
    await world.prepare((value, step) => said.push([value, step]), { alive: () => true });
    const waits = said.filter(([, step]) => step === 'Preparing the ground');
    expect(waits.length).toBeGreaterThan(0);
    const shares = said.map(([v]) => v);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(said.at(-1)).toEqual([1, 'draw']);
    // drawn: Astra from the camera, the site's scene only inside its hook, over a cleared depth
    const before = rt.renderer.drawn;
    world.draw({ renderer: rt.renderer });
    const frame = astra.draws.at(-1);
    expect(frame.camera.isPerspectiveCamera).toBe(true);
    expect(frame.at).toEqual(rt.origin.at);
    expect(Number.isFinite(frame.ground)).toBe(true);
    expect(frame.aspect).toBeCloseTo(640 / 360, 9);
    expect(rt.renderer.drawn).toBe(before + 1);
    expect(rt.renderer.depthCleared).toBeGreaterThan(0);
    expect(rt.renderer.autoClear).toBe(true);
    await expect(world.hosted.ready).resolves.toBeUndefined();
    expect(world.hosted.drawn()).toBe(true);
    // (a step with Astra's star as its sun flies on)
    world.step(1 / 60, {});
    world.dispose();
    expect(astra.disposed).toBe(true);
  }, 30_000);

  it('keeps the authored drawing for Hoth, with no Astra made', async () => {
    const { spec, landing } = flightRoute('hoth', { search: '?at=12,-40,90' });
    expect(spec.hosted).toBeUndefined();
    astraFake.made.length = 0;
    const world = await flight.create(fakeRt(), { spec, landing });
    expect(astraFake.made).toHaveLength(0);
    expect(world.hosted).toBeNull();
    world.dispose();
  });
});

describe('an addition to a place that was already built', () => {
  it('moves nothing that stood there: every authored part keeps its spot and its turn with the added parts in', () => {
    // (the owner's towns are his: a part marked `added`, lib/land/flight/planetTables.js, goes in among what stood)
    let checked = 0;
    for (const id of ['tatooine']) {
      const spec = planetSpecOf(id);
      for (const l of spec.landmarks) {
        const added = l.parts.filter((p) => p.added);
        if (!added.length) continue;
        const poi = spec.pois.find((p) => p.id === l.at);
        const was = l.parts.filter((p) => !p.added);
        const rng = () => seeded(spec.seed ^ (l.id.length * 7919));
        const key = (s) => `${s.part.url}|${s.x.toFixed(2)}|${s.z.toFixed(2)}|${s.yaw.toFixed(4)}`;
        const before = settle(poi, was, rng()).map(key);
        const after = settle(poi, l.parts, rng());
        expect(after.filter((s) => !s.part.added).map(key)).toEqual(before);
        // (and every added copy found a place)
        expect(after.filter((s) => s.part.added)).toHaveLength(added.reduce((n, p) => n + p.count, 0));
        checked += before.length;
      }
    }
    expect(checked).toBe(98);
  });
});
