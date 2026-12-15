// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { describe, expect, it, vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import flight, { AXES } from './module';
import { flightRoute, planetSpecOf } from './planets';
import { netKeyOf } from './flightProtocol';
import { ARRIVE } from '../../../lib/land/flight/arrival';
import { worldOf } from '../../../lib/space/world';
import { planetField } from '../../../lib/land/flight/field';
import { chartOf, dirOfLatLon } from '../../../lib/land/flight/sphere';
import { makeLeaf } from '../../../lib/land/flight/leafMesh';
import { MAX_DEPTH, leavesFor, sizeAt } from '../../../lib/land/flight/quadtree';
import { LAND } from '../../../lib/land/flight/touchdown';
import { SHIP } from './flightRules';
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
    const id = `${msg.spec.id}|${msg.key}|${msg.n}|${msg.tier}`;
    if (!made.has(id)) {
      if (!fields.has(msg.spec.id)) fields.set(msg.spec.id, planetField(msg.spec));
      made.set(id, makeLeaf(msg.spec, msg.leaf, { n: msg.n, field: fields.get(msg.spec.id), tier: msg.tier }));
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

// (an old id whose Astra world has a ground, a desert planet: hosted, so it is flown with the stand-in for Astra above.
// e:9,4:120:0, the off state's planet, is a greenhouse giant by Astra: a deck of cloud, with no spot to land at)
const ID = 'e:2,1:3:0';

describe('the flight module', () => {
  it('readies the walker as the world is made: in the look, then compiled behind the frames', async () => {
    const rt = fakeRt();
    const asked = [];
    rt.gfx.compile = vi.fn((root, camera, scene) => {
      asked.push({ root, camera, scene, look: Boolean(root.getObjectByName('flight-walker-stand-in')?.material.userData.house) });
      return Promise.resolve();
    });
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    const world = await flight.create(rt, { spec, landing });
    const holder = world.scene.getObjectByName('flight-walker');
    expect(holder.visible).toBe(false);
    const ready = asked.filter((a) => a.root === holder);
    expect(ready).toHaveLength(1);
    expect(ready[0]).toMatchObject({ scene: world.scene, look: true });
    expect(ready[0].camera.isCamera).toBe(true);
    world.dispose();
  });
});

describe('a flight sent to a spot', () => {
  it('starts over the spot it lands at', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    expect(landing.chart).toMatch(/^\d+,\d+$/);
    // (the saved place is the same place on Astra's world: the chart's start is the spot's own latitude and longitude
    // on its sphere, the world's real size)
    expect(spec.hosted).toBeTruthy();
    expect(spec.round.radius).toBe(spec.astra.radiusKm * 1000);
    const there = chartOf(spec.round.at, spec.round.radius).toDir(...landing.start);
    dirOfLatLon(12, -40).forEach((v, i) => expect(there[i]).toBeCloseTo(v, 9));
    // (and the same link read again is the same start, to the metre)
    expect(flightRoute(ID, { search: '?at=12,-40,90' }).landing).toEqual(landing);
    const world = await flight.create(fakeRt(), { spec, landing });
    expect(world.ship).toMatchObject({ x: landing.start[0], z: landing.start[1], yaw: landing.yaw, speed: ARRIVE.speed });
    expect(world.ship.pitch).toBeLessThan(0);
    // (low over the ground there: the field's, while the ground drawn isn't in)
    expect(world.ship.y).toBeCloseTo(planetField(spec).heightAt(...landing.start) + ARRIVE.up, 6);
    world.dispose();
  });

  it('falls back to the old start when the arrival’s readying fails, its loader never stuck', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    const rt = fakeRt();
    arrivalFails.on = true;
    const world = await flight.create(rt, { spec, landing, arrival: 'crash', from: 'universe' });
    const first = { ...world.ship };
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const said = [];
      await world.prepare((value, step) => said.push(step), { alive: () => true });
      expect(said.at(-1)).toBe('first draw');
      expect(rt.renderer.drawn).toBe(1);
      expect(world.landing.phase).toBe('fly');
      expect(world.ship).toEqual(first);
      expect(world.landing.arrival()).toMatchObject({ want: 'crash' });
      expect(log).toHaveBeenCalledWith(expect.stringContaining('a failing run'));
    } finally {
      arrivalFails.on = false;
      log.mockRestore();
      world.dispose();
    }
  }, 30_000);

  it('shows the arrival’s climb on the HUD as it dives', async () => {
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    const rt = fakeRt();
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

  it('joins the room of the chart it flies', async () => {
    const route = flightRoute(ID, { search: '?at=12,-40,90' });
    const landing = { ...route.landing, chart: '4,7' };
    joined.length = 0;
    const world = await flight.create(fakeRt(), { spec: route.spec, landing });
    world.shared.join('Alpha');
    // (the room of the world itself, by Astra's address, and of the chart)
    expect(route.spec.address).toBe(worldOf(ID).id);
    expect(joined.map((o) => o.planetId)).toEqual([netKeyOf(route.spec.address, '4,7')]);
    world.dispose();
    // (two pilots over one world are in one room, whichever id opened it: the map's old id, or Astra's own address)
    joined.length = 0;
    const direct = flightRoute(route.spec.address, { search: '?at=12,-40,90' });
    expect(direct.landing.start).toEqual(route.landing.start);
    expect(direct.landing.chart).toBe(route.landing.chart);
    const other = await flight.create(fakeRt(), { spec: direct.spec, landing: { ...direct.landing, chart: '4,7' } });
    other.shared.join('Beta');
    expect(joined.map((o) => o.planetId)).toEqual([netKeyOf(route.spec.address, '4,7')]);
    other.dispose();
    // (and never the room of the site's own ground at that id: a pose there is in another ground's metres)
    expect(netKeyOf(route.spec.address, '4,7')).not.toBe(netKeyOf(ID, '4,7'));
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
// (gentle dry ground on Astra's own height within the landing's reach of this spot, asserted where a test parks)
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
  const { spec, landing } = flightRoute(ID, { search: SEARCH });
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

describe('landing, walking and taking off', () => {
  it('rebinds the keys as the phases change, and unbinds on dispose', { timeout: 30_000 }, async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const rt = fakeRt({ answer: true });
      const { spec, landing } = flightRoute(ID, { search: SEARCH });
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
  it('is Astra’s drawing while Astra’s worlds are on, with Astra made and nothing asked of the link', async () => {
    // (the mirror of the off state's: no ?astra=1, and the generated planet is Astra's all the same)
    const { spec, landing } = flightRoute(ID, { search: '?at=12,-40,90' });
    expect(spec.hosted).toBeTruthy();
    expect(spec.address).toBe(worldOf(ID).id);
    expect(flightRoute(ID, { search: '?at=12,-40,90&astra=1' }).spec).toEqual(spec);
    const rt = fakeRt();
    astraFake.made.length = 0;
    const world = await flight.create(rt, { spec, landing });
    expect(astraFake.made).toHaveLength(1);
    expect(astraFake.made[0].opts).toMatchObject({ renderer: rt.renderer, spec, tier: 'mid' });
    expect(world.hosted).not.toBeNull();
    expect(typeof world.hosted.drawn).toBe('function');
    world.dispose();
    expect(astraFake.made[0].disposed).toBe(true);
    // (an authored world is the site's own drawing still: no Astra is made for Hoth)
    astraFake.made.length = 0;
    const hoth = await flight.create(fakeRt(), { spec: planetSpecOf('hoth') });
    expect(astraFake.made).toHaveLength(0);
    expect(hoth.hosted).toBeNull();
    hoth.dispose();
  });
});
