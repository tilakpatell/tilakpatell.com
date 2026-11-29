import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DIVE, ENTRY, LANDABLE, airTop, diveFx, divePath, diveSpot, entering, velocityOf } from '../entry';
import { SHIP, headingTo, spawn } from '../ship';
import { LAND_WORDS } from '../words';
import { createSceneLanding } from './sceneLanding';

const MAP = { width: 4, height: 2, rgba: new Uint8Array(32), relief: null };

// the entry show, as reentry.js's is handed: a real group to place, and each update kept
// (copied: the show's vectors are the landing's, reused frame to frame)
const fakeShow = () => {
  const group = new THREE.Group();
  const show = { group, updates: [], start: vi.fn(), stop: vi.fn(), dispose: vi.fn(() => group.removeFromParent()) };
  show.update = vi.fn((dt, o) => show.updates.push({ dt, ship: o.ship.clone(), dir: o.dir.clone(), up: o.up.clone(), size: o.size, cam: { pos: o.cam.pos.clone(), look: o.cam.look.clone(), up: o.cam.up.clone() }, fx: { ...o.fx }, t: o.t }));
  return show;
};

// a build that makes a body as buildBody would hand it back: a group, a radius and a dispose
// (`freed`, its own dispose, kept aside: the landing wraps the one it hands back)
const fakeBuild = () =>
  vi.fn((look, opts) => {
    const freed = vi.fn();
    return { look, opts, group: new THREE.Group(), radius: opts.r, dispose: freed, freed };
  });
// a link (the face the scene is handed) whose every map is the one given
const fakeLink = (map = Promise.resolve(MAP)) => ({ orbit: vi.fn(() => ({ map, glow: false })), release: vi.fn(), dispose: vi.fn() });
const later = () => {
  let settle;
  const promise = new Promise((resolve, reject) => (settle = { resolve, reject }));
  return { promise, ...settle };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

const planetOf = { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', type: 'rock' }, system: { id: 'E:1,0:3' } };
const moonOf = { id: 'E:1,0:3:0:m0', row: { id: 'E:1,0:3:0:m0' }, system: planetOf.system, planet: planetOf.row };

const deps = (o = {}) => {
  const state = { ship: { ...spawn(null), x: 0, y: 0, z: 0 } };
  return {
    state,
    map: new THREE.Group(),
    workers: null,
    tier: 'mid',
    small: false,
    reduced: false,
    ship: () => state.ship,
    setShip: (s) => (state.ship = s),
    busy: () => false,
    dropAuto: vi.fn(),
    invalidate: vi.fn(),
    link: fakeLink(),
    makeShow: () => fakeShow(),
    ...o,
  };
};

describe('the scene’s landings: generated planets in their orbit maps', () => {
  it('dresses a generated planet and a moon in their orbit maps, and nothing else', () => {
    const d = deps();
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    expect(build).toHaveBeenCalledTimes(1);
    expect(d.link.orbit).toHaveBeenCalledWith(planetOf);
    expect(build.mock.calls[0][0]).toBe('moon-dust');
    expect(build.mock.calls[0][1]).toEqual({ r: 30, of: planetOf, orbit: d.link.orbit.mock.results[0].value });
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    expect(build.mock.calls[1][1].orbit).toBe(d.link.orbit.mock.results[1].value);
    expect(build.mock.calls[1][1].small).toBe(true);
    // (a body with no context, a fandom planet's or a hand-named look's: no orbit asked for)
    landing.dress('hoth', { r: 4, small: true }, build);
    expect(d.link.orbit).toHaveBeenCalledTimes(2);
    expect(build.mock.calls[2][1]).toEqual({ r: 4, small: true });
    // (a giant, which the link gives no map: built as it was)
    d.link.orbit.mockReturnValueOnce(null);
    landing.dress('yavin', { r: 60, of: { ...planetOf, id: 'E:1,0:3:1' } }, build);
    expect('orbit' in build.mock.calls[3][1]).toBe(false);
    // (and with no flight to lend one, none at all, the body still kept)
    const bare = createSceneLanding(deps({ link: null }));
    const b2 = fakeBuild();
    const body = bare.dress('moon-dust', { r: 30, of: planetOf }, b2);
    expect(b2.mock.calls[0][1]).toEqual({ r: 30, of: planetOf });
    expect(bare.bodies()).toEqual([{ id: planetOf.id, of: planetOf, body }]);
  });

  it('builds with the build it is handed', () => {
    const landing = createSceneLanding(deps());
    const one = fakeBuild();
    const two = fakeBuild();
    const a = landing.dress('moon-dust', { r: 30, of: planetOf }, one);
    const b = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, two);
    expect(one).toHaveBeenCalledTimes(1);
    expect(two).toHaveBeenCalledTimes(1);
    expect(a.opts.r).toBe(30);
    expect(b.opts.r).toBe(6);
    // (it wraps its caller's build, so the universe never imports the galaxy's bodies here)
    const source = readFileSync(new URL('./sceneLanding.js', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from\s+['"][^'"]*galaxy\//);
  });

  it('keeps a registry of what it built, and lets go on dispose', () => {
    const landing = createSceneLanding(deps());
    const build = fakeBuild();
    const p = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    const m = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    landing.dress('hoth', { r: 4 }, build); // (no context: not kept)
    expect(landing.bodies()).toEqual([
      { id: planetOf.id, of: planetOf, body: p },
      { id: moonOf.id, of: moonOf, body: m },
    ]);
    p.dispose();
    expect(p.freed).toHaveBeenCalledTimes(1);
    expect(landing.bodies().map((e) => e.id)).toEqual([moonOf.id]);
    // (a body built again under the same id, the old one let go after: the new one stays)
    const again = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    m.dispose();
    expect(landing.bodies()).toEqual([{ id: moonOf.id, of: moonOf, body: again }]);
  });

  it('lets everything go when the scene does', () => {
    const d = deps();
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    landing.dispose();
    expect(d.link.dispose).toHaveBeenCalledTimes(1);
    expect(landing.bodies()).toEqual([]);
    landing.dispose(); // (twice is harmless)
    expect(d.link.dispose).toHaveBeenCalledTimes(1);
    expect(() => createSceneLanding(deps({ link: null })).dispose()).not.toThrow();
  });

  it('says how many maps are still baking', async () => {
    const one = later();
    const two = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: two.promise, glow: true });
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    expect(landing.pending()).toBe(2);
    expect(landing.debug.pending()).toBe(2);
    one.resolve(MAP);
    await tick();
    expect(landing.pending()).toBe(1);
    two.reject(new Error('the worker went')); // (a bake that fails settles too)
    await tick();
    expect(landing.pending()).toBe(0);
    // (a map already in hand, or none, is never pending)
    d.link.orbit.mockReturnValueOnce({ map: MAP, glow: false }).mockReturnValueOnce({ map: null, glow: false });
    landing.dress('moon-dust', { r: 30, of: { ...planetOf, id: 'E:1,0:3:2' } }, build);
    landing.dress('moon-dust', { r: 30, of: { ...planetOf, id: 'E:1,0:3:3' } }, build);
    expect(landing.pending()).toBe(0);
  });

  it('says when every map in is worn whole, for a measure to wait on', async () => {
    const one = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: Promise.resolve(null), glow: false });
    const landing = createSceneLanding(d);
    let k = 0; // (how far the map is in: the body's orbitIn, buildBody's)
    const build = vi.fn((look, opts) => ({ group: new THREE.Group(), dispose: vi.fn(), orbitIn: () => (opts.of.id === planetOf.id ? k : 0) }));
    const body = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build); // (its map never comes: it stays procedural)
    expect(landing.debug.settled()).toBe(false); // (still baking)
    one.resolve(MAP);
    await tick();
    expect(landing.pending()).toBe(0);
    expect(landing.debug.settled()).toBe(false); // (in, but fading)
    k = 0.5;
    expect(landing.debug.settled()).toBe(false);
    k = 1;
    expect(landing.debug.settled()).toBe(true);
    body.dispose();
    k = 0;
    expect(landing.debug.settled()).toBe(true); // (a body gone is waited on no more)
    expect(createSceneLanding(deps({ link: null })).debug.settled()).toBe(true);
  });

  it('asks for a frame when a map comes in, and says while one is fading in', async () => {
    const one = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: Promise.resolve(null), glow: false });
    const landing = createSceneLanding(d);
    let k = 0; // (how far the planet's map is in: its orbitIn)
    const build = vi.fn((look, opts) => ({ group: new THREE.Group(), dispose: vi.fn(), orbitIn: () => (opts.of.id === planetOf.id ? k : 0) }));
    const body = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build); // (its map never comes: no frame for it)
    expect(landing.fading()).toBe(false); // (still baking: nothing to draw yet)
    await tick();
    expect(d.invalidate).not.toHaveBeenCalled();
    // (at rest the scene draws only when asked: a map that comes in asks, so its fade begins)
    one.resolve(MAP);
    await tick();
    expect(d.invalidate).toHaveBeenCalledTimes(1);
    // (in, its fade not begun: the frame it asked for begins it, and a map that never takes
    // can't keep the scene drawing)
    expect(landing.fading()).toBe(false);
    k = 0.03;
    expect(landing.fading()).toBe(true);
    k = 0.5;
    expect(landing.fading()).toBe(true);
    k = 1;
    expect(landing.fading()).toBe(false);
    k = 0.5;
    body.dispose();
    expect(landing.fading()).toBe(false); // (a body gone is drawn for no more)
    expect(createSceneLanding(deps({ link: null })).fading()).toBe(false);
  });

  it('lets a map still baking go when its body goes, and only then', async () => {
    const one = later();
    const d = deps();
    d.link.orbit.mockReturnValueOnce({ map: one.promise, glow: false }).mockReturnValueOnce({ map: Promise.resolve(MAP), glow: false });
    const landing = createSceneLanding(d);
    const build = fakeBuild();
    const p = landing.dress('moon-dust', { r: 30, of: planetOf }, build);
    const m = landing.dress('moon-grey', { r: 6, small: true, of: moonOf }, build);
    await tick(); // (the moon's map in)
    m.dispose();
    expect(d.link.release).not.toHaveBeenCalled(); // (its map came: nothing to let go)
    p.dispose();
    expect(d.link.release).toHaveBeenCalledTimes(1);
    expect(d.link.release).toHaveBeenCalledWith(planetOf);
    expect(p.freed).toHaveBeenCalledTimes(1);
    p.dispose(); // (twice lets go once)
    expect(d.link.release).toHaveBeenCalledTimes(1);
    one.resolve(null); // (the pool settles a cancelled ask with null)
    await tick();
    expect(landing.pending()).toBe(0);
    // (a body with no context asks for no map, so has none to let go)
    landing.dress('hoth', { r: 4 }, build).dispose();
    expect(d.link.release).toHaveBeenCalledTimes(1);
    // (and once the scene has gone, its link has let everything go already)
    const gone = fakeLink(later().promise);
    const late = createSceneLanding(deps({ link: gone }));
    const b = late.dress('moon-dust', { r: 30, of: planetOf }, build);
    late.dispose();
    b.dispose();
    expect(gone.release).not.toHaveBeenCalled();
  });

  it('still puts the ship outside a fandom planet’s air for a script', () => {
    const p = LANDABLE.find((o) => o.id === 'marvel');
    expect(p).toBeTruthy();
    const d = deps();
    const landing = createSceneLanding(d);
    expect(landing.debug.diveAt('marvel')).toBe(true);
    const s = d.state.ship;
    expect(Math.hypot(s.x - p.at[0], s.z - p.at[2])).toBeCloseTo(airTop(p) + 0.6, 9);
    expect(s.y).toBe(p.at[1]);
    expect(s.heading).toBeCloseTo(headingTo(p.at[0] - s.x, p.at[2] - s.z), 9);
    expect(s.speed).toBe(SHIP.cruise);
    expect([s.pitch, s.bank, s.vy, s.lift]).toEqual([0, 0, 0, 0]);
    expect(d.dropAuto).toHaveBeenCalledTimes(1);
    expect(d.invalidate).toHaveBeenCalledTimes(1);
    // (from the way it's told, at the speed it's told)
    expect(landing.debug.diveAt('marvel', 2, [0, 0, -3])).toBe(true);
    expect(d.state.ship.z).toBeCloseTo(p.at[2] - (airTop(p) + 0.6), 9);
    expect(d.state.ship.speed).toBe(2);
    // (not while it's busy: on foot, or crashing; not a planet with no air; not with no ship)
    const held = d.state.ship;
    const busy = createSceneLanding({ ...d, busy: () => true });
    expect(busy.debug.diveAt('marvel')).toBe(false);
    expect(landing.debug.diveAt('nowhere')).toBe(false);
    expect(d.state.ship).toBe(held);
    d.state.ship = null;
    expect(landing.debug.diveAt('marvel')).toBe(false);
  });
});

// ── Down into a generated planet: the air, the dive, the hand-off and the turn-backs ──

const R = 40;
const Y = new THREE.Vector3(0, 1, 0);
const ROCK = { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', name: 'Arden', type: 'rock' }, system: { id: 'E:1,0:3' } };
const GAS = { id: 'E:1,0:3:1', row: { id: 'E:1,0:3:1', name: 'Bellow', type: 'gas' }, system: { id: 'E:1,0:3' } };
const typeOf = (of) => of.type ?? of.row.type;
// the flight's face as the scene is handed it: lands what isn't a giant, routes to a neutral
// path (this test is off the flight's island, so it names none of the flight's routes) and
// hands back the spot it was given, to read
const diveLink = (o = {}) => ({
  orbit: vi.fn(() => null),
  release: vi.fn(),
  landable: vi.fn((of) => !['gas', 'ringed'].includes(typeOf(of))),
  route: vi.fn((of, spot) => ({ to: '/to/' + of.row.id, state: { row: of.row }, spot })),
  cover: vi.fn(() => '#ffffff'),
  dispose: vi.fn(),
  ...o,
});
// a cruising ship just inside a body's air on its −x side, flying at its middle (so sinking)
const inAir = (at, { speed = SHIP.cruise, k = 0.99, r = R } = {}) => ({ ...spawn(null), x: at[0] - k * airTop({ r }), y: at[1], z: at[2], heading: headingTo(1, 0), speed });
const ballOf = (id, at) => ({ id, at, r: R });
const apart = (s, at) => Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]);

// the scene round the landing: a map turned by a drag, a camera in it, the ship's model, a clock
// the test moves, and the landing's every word to the scene kept
const world = (o = {}) => {
  const clock = { now: 0 };
  const events = [];
  const shows = [];
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  map.rotation.y = 0.4;
  scene.add(map);
  const camera = new THREE.PerspectiveCamera(56, 1.6, 0.06, 45000);
  camera.position.set(700, 60, 300);
  camera.lookAt(1000, 0, 0);
  scene.add(camera);
  scene.updateMatrixWorld(true);
  const model = { group: new THREE.Group(), pivot: new THREE.Group(), update: vi.fn() };
  model.group.scale.setScalar(1.5);
  const d = deps({
    map,
    camera,
    link: diveLink(),
    clock: () => clock.now,
    makeShow: vi.fn(() => {
      const s = fakeShow();
      shows.push(s);
      return s;
    }),
    emit: vi.fn((e) => events.push(e)),
    note: vi.fn(),
    pocket: false,
    flyInto: vi.fn(() => true),
    open: vi.fn(() => true),
    placeName: (id) => `Place ${id}`,
    roar: vi.fn(),
    hush: vi.fn(),
    prepare: vi.fn(),
    model: () => model,
    begin: vi.fn(),
    end: vi.fn(),
    ...o,
  });
  const landing = createSceneLanding(d);
  const build = fakeBuild();
  // a body the expanse built, dressed as near.js dresses it, put in the map (turned on its axis)
  const put = (of, at, turn = 0) => {
    const body = landing.dress('look', { r: R, of }, build);
    body.group.position.set(...at);
    body.group.rotation.y = turn;
    map.add(body.group);
    return body;
  };
  return { d, landing, clock, events, shows, map, camera, model, put, said: () => d.note.mock.calls.map((c) => c[0]), of: (what) => events.filter((e) => e.type === 'land' && e.what === what) };
};

describe('the scene’s landings: down into a generated planet', () => {
  it('flies into a rocky planet’s air and dives, once', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    expect(w.landing.diving()).toBe(null);
    expect(w.landing.air(inAir(at))).toBe(true);
    expect(w.d.begin).toHaveBeenCalledTimes(1);
    expect(w.d.begin).toHaveBeenCalledWith(ROCK.id);
    expect(w.landing.diving()).toBe(ROCK.id);
    // (the entry show in the cloud the planet wears, its shaders readied once, from the first air)
    expect(w.shows).toHaveLength(1);
    expect(w.shows[0].start).toHaveBeenCalledWith({ cloud: '#ffffff' });
    expect(w.d.prepare).toHaveBeenCalledTimes(1);
    expect(w.d.prepare).toHaveBeenCalledWith(w.shows[0].group.parent);
    // (while it dives, the air takes it still, and no second dive begins)
    expect(w.landing.air(inAir(at))).toBe(true);
    expect(w.d.begin).toHaveBeenCalledTimes(1);
    expect(w.d.prepare).toHaveBeenCalledTimes(1);
    expect(w.landing.debug.state()).toMatchObject({ diving: true, id: ROCK.id, handed: false, turned: null, to: null });
  });

  it('rides down toward the spot, never nearer than its hover, and hands off once behind the cloud', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at, 0.7);
    const s0 = inAir(at);
    w.landing.air(s0);
    // (the way down it was given: where it went in, the spot ahead along its track)
    const e = entering(s0, [ballOf(ROCK.id, at)]);
    const track = velocityOf(s0);
    const spot = diveSpot({ n: e.n, track, speed: e.speed, R });
    const path = divePath({ nE: e.n, hE: e.h, nS: spot.n, R, track });
    let handAt = null;
    for (let i = 1; i <= 50; i++) {
      w.clock.now = i * 0.1;
      expect(w.landing.ride(0.05, i)).toBe(true);
      const s = w.d.state.ship;
      expect(apart(s, at)).toBeGreaterThanOrEqual(R * (1 + DIVE.hover) - 1e-6);
      // (on the path, from the planet's middle, its nose along the way it's going)
      const p = path.at(w.clock.now);
      expect(apart(s, [at[0] + p.p[0], at[1] + p.p[1], at[2] + p.p[2]])).toBeLessThan(1e-9);
      if (w.clock.now < DIVE.T - 0.1) {
        const ahead = new THREE.Vector3(...path.at(w.clock.now + 0.08).p).sub(new THREE.Vector3(...p.p)).normalize();
        expect(new THREE.Vector3(...velocityOf(s)).normalize().dot(ahead)).toBeGreaterThan(0.999);
      }
      if (handAt === null && w.of('hand').length) handAt = w.clock.now;
    }
    const hands = w.of('hand');
    expect(hands).toHaveLength(1);
    let first = 1;
    while (first * 0.1 < DIVE.hand) first++;
    expect(handAt).toBe(first * 0.1);
    expect(hands[0]).toMatchObject({ type: 'land', what: 'hand', id: ROCK.id, colour: '#ffffff', to: '/to/' + ROCK.row.id, state: { row: ROCK.row } });
    // (the spot and the way it was going there, in the body's own frame: it's turned 0.7 on its axis)
    const dir = new THREE.Vector3(...spot.n).applyAxisAngle(Y, -0.7);
    const f = new THREE.Vector3(...spot.f).applyAxisAngle(Y, -0.7);
    hands[0].spot.dir.forEach((v, k) => expect(v).toBeCloseTo(dir.getComponent(k), 9));
    hands[0].spot.track.forEach((v, k) => expect(v).toBeCloseTo(f.getComponent(k), 9));
    expect(w.landing.debug.state()).toMatchObject({ diving: true, id: ROCK.id, handed: true, to: '/to/' + ROCK.row.id });
  });

  it('rides on the wall clock, whatever the frame rate', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    const hands = [];
    for (const c of [1, 2, 3]) {
      w.clock.now = c;
      w.landing.ride(0.05, c);
      hands.push(w.of('hand').length);
    }
    expect(hands).toEqual([0, 0, 1]);
  });

  it('plays the entry round the planet’s middle', () => {
    const w = world();
    const start = [1000, 0, 0];
    const body = w.put(ROCK, start);
    const s0 = inAir(start);
    w.landing.air(s0);
    const e = entering(s0, [ballOf(ROCK.id, start)]);
    const track = velocityOf(s0);
    const spot = diveSpot({ n: e.n, track, speed: e.speed, R });
    const path = divePath({ nE: e.n, hE: e.h, nS: spot.n, R, track });
    const show = w.shows[0];
    const holder = show.group.parent;
    expect(holder.parent).toBe(w.map);
    const local = (v) => w.map.worldToLocal(v);
    for (let i = 1; i <= 20; i++) {
      // (the planet goes on round its star: read again each frame)
      const at = [1000 + i * 0.3, 0.1 * i, -0.2 * i];
      body.group.position.set(...at);
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
      expect(holder.position.distanceTo(new THREE.Vector3(...at))).toBeLessThan(1e-9);
      expect(apart(w.d.state.ship, [at[0] + path.at(w.clock.now).p[0], at[1] + path.at(w.clock.now).p[1], at[2] + path.at(w.clock.now).p[2]])).toBeLessThan(1e-9);
      const u = show.updates.at(-1);
      expect(show.updates).toHaveLength(i);
      // (the ship from the planet's middle: |ship| is the radius and the height, never ~1,000)
      expect(Math.abs(u.ship.length() - (R + path.at(w.clock.now).h))).toBeLessThan(1e-6);
      expect(u.up.toArray().map((v, k) => v - path.at(w.clock.now).n[k]).every((v) => Math.abs(v) < 1e-9)).toBe(true);
      // (the camera in the map's frame, which a drag has turned, less the planet's middle)
      w.map.updateMatrixWorld(true);
      const cam = local(w.camera.getWorldPosition(new THREE.Vector3())).sub(new THREE.Vector3(...at));
      expect(u.cam.pos.distanceTo(cam)).toBeLessThan(1e-9);
      const ahead = local(w.camera.getWorldPosition(new THREE.Vector3()).add(w.camera.getWorldDirection(new THREE.Vector3()))).sub(new THREE.Vector3(...at));
      expect(u.cam.look.distanceTo(ahead)).toBeLessThan(1e-9);
      expect(u.size).toBeCloseTo(0.26 * 1.5, 12);
      expect(u.fx).toEqual(diveFx(w.clock.now));
      expect(u.t).toBe(w.clock.now);
      const fx = diveFx(w.clock.now);
      expect(w.d.roar).toHaveBeenLastCalledWith(fx.burn + 0.45 * fx.cloud);
    }
    // (the ship's model placed there and turned along the way, its own motion run)
    const s = w.d.state.ship;
    expect(w.model.group.position.toArray()).toEqual([s.x, s.y, s.z]);
    expect(w.model.group.rotation.y).toBeCloseTo(s.heading, 12);
    expect(w.model.group.rotation.x).toBeCloseTo(s.pitch, 12);
    expect(w.model.update).toHaveBeenCalledTimes(20);
  });

  it('gives up and flies on if the page never goes', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    let i = 0;
    while ((i + 1) * 0.1 < DIVE.hand + DIVE.giveUp) {
      i++;
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
    }
    expect(w.d.end).not.toHaveBeenCalled();
    expect(w.of('cancel')).toHaveLength(0);
    w.clock.now = (i + 1) * 0.1;
    w.landing.ride(0.05, i + 1);
    expect(w.d.end).toHaveBeenCalledTimes(1);
    // (put back over the air where it went in, still, flying)
    const s = w.d.state.ship;
    expect(apart(s, at)).toBeGreaterThanOrEqual(airTop({ r: R }));
    expect(apart(s, at)).toBeCloseTo(airTop({ r: R }) + ENTRY.clear, 9);
    expect(s.speed).toBe(0);
    expect(entering(s, [ballOf(ROCK.id, at)])).toBeNull();
    expect(w.landing.diving()).toBe(null);
    expect(w.shows[0].stop).toHaveBeenCalled();
    expect(w.d.hush).toHaveBeenCalled();
    const said = w.events.filter((e) => e.type === 'land').map((e) => e.what);
    expect(said).toEqual(['hand', 'cancel']);
    expect(w.of('cancel')[0]).toEqual({ type: 'land', what: 'cancel', id: ROCK.id });
  });

  it('gives the page its turn before giving up, at a frame every few seconds', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    // (the hand-off's frame, then frames four seconds apart: the page's wait before it asks for
    // the route runs between frames, so the dive waits three of them past the hand-off)
    const cancels = [];
    for (const c of [2.2, 6.4, 10.6, 14.8]) {
      w.clock.now = c;
      w.landing.ride(0.05, c);
      cancels.push(w.of('cancel').length);
    }
    expect(w.of('hand')).toHaveLength(1);
    expect(cancels).toEqual([0, 0, 0, 1]);
    expect(w.d.end).toHaveBeenCalledTimes(1);
    // (and with reduced motion, handed off from the air, the same three frames)
    const r = world({ reduced: true });
    r.put(ROCK, at);
    r.landing.air(inAir(at));
    const still = [];
    for (const c of [5, 10, 15]) {
      r.clock.now = c;
      r.landing.ride(0.05, c);
      still.push(r.of('cancel').length);
    }
    expect(still).toEqual([0, 0, 1]);
  });

  it('lets the show go with the scene', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at)); // (mid-dive)
    const holder = w.shows[0].group.parent;
    w.landing.dispose();
    expect(w.d.link.dispose).toHaveBeenCalledTimes(1);
    expect(w.shows[0].dispose).toHaveBeenCalledTimes(1);
    expect(holder.parent).toBe(null);
    expect(w.map.children).not.toContain(holder);
    expect(w.landing.bodies()).toEqual([]);
    expect(w.landing.diving()).toBe(null);
    w.landing.dispose(); // (twice is harmless)
    expect(w.shows[0].dispose).toHaveBeenCalledTimes(1);
  });

  it('turns back from a gas giant with its line, and never dives', () => {
    const w = world();
    const at = [-1000, 0, 0];
    w.put(GAS, at);
    for (let i = 0; i < 3; i++) expect(w.landing.air(inAir(at))).toBe(false);
    expect(w.d.begin).not.toHaveBeenCalled();
    expect(w.said()).toEqual([LAND_WORDS.gas('Bellow')]);
    expect(entering(w.d.state.ship, [ballOf(GAS.id, at)])).toBeNull();
    expect(w.d.state.ship.speed).toBe(SHIP.cruise);
    expect(w.of('turned')).toEqual([{ type: 'land', what: 'turned', id: GAS.id, why: 'gas' }]);
    expect(w.landing.debug.state()).toMatchObject({ diving: false, turned: GAS.id });
    // (out and back in again is a new entry: said again)
    expect(w.landing.air(w.d.state.ship)).toBe(false);
    w.landing.air(inAir(at));
    expect(w.said()).toEqual([LAND_WORDS.gas('Bellow'), LAND_WORDS.gas('Bellow')]);
  });

  it('turns back from a body by the type its of gives', () => {
    const rogue = { id: 'E:1,0:r7', row: { name: 'Drift' }, rogue: true, type: 'gas' };
    for (const link of [diveLink(), null]) {
      const w = world({ link });
      const at = [0, 0, 1000];
      w.put(rogue, at);
      expect(w.landing.air(inAir(at))).toBe(false);
      expect(w.d.begin).not.toHaveBeenCalled();
      expect(w.said()).toEqual([LAND_WORDS.gas('Drift')]);
      expect(entering(w.d.state.ship, [ballOf(rogue.id, at)])).toBeNull();
      expect(w.of('turned')).toEqual([{ type: 'land', what: 'turned', id: rogue.id, why: 'gas' }]);
    }
  });

  it('turns back from what the link won’t land', () => {
    const w = world({ link: diveLink({ landable: vi.fn(() => false) }) });
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    expect(w.landing.air(inAir(at))).toBe(false);
    expect(w.d.begin).not.toHaveBeenCalled();
    expect(w.said()).toEqual([LAND_WORDS.gas('Arden')]);
    expect(w.of('turned')).toEqual([{ type: 'land', what: 'turned', id: ROCK.id, why: 'gas' }]);
    expect(entering(w.d.state.ship, [ballOf(ROCK.id, at)])).toBeNull();
  });

  it('turns back in a pocket universe', () => {
    const w = world({ pocket: true });
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    expect(w.landing.air(inAir(at))).toBe(false);
    expect(w.d.begin).not.toHaveBeenCalled();
    expect(w.said()).toEqual([LAND_WORDS.pocket]);
    expect(w.of('turned')).toEqual([{ type: 'land', what: 'turned', id: ROCK.id, why: 'pocket' }]);
  });

  it('says when a ship is too fast to fly in', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    const held = w.d.state.ship;
    for (let i = 0; i < 3; i++) expect(w.landing.air(inAir(at, { speed: 12 }))).toBe(false);
    expect(w.d.begin).not.toHaveBeenCalled();
    expect(w.said()).toEqual([LAND_WORDS.hot('Arden')]);
    // (nothing turns it back: on it goes, into the solid)
    expect(w.d.state.ship).toBe(held);
    expect(w.of('turned')).toEqual([]);
    expect(w.d.note).toHaveBeenCalledWith(LAND_WORDS.hot('Arden'), 2.5);
  });

  it('without the flight, a rocky planet’s air takes nothing; a giant still turns you back', () => {
    const w = world({ link: null });
    const rock = [1000, 0, 0];
    const gas = [-1000, 0, 0];
    w.put(ROCK, rock);
    w.put(GAS, gas);
    const held = w.d.state.ship;
    expect(w.landing.air(inAir(rock))).toBe(false);
    expect(w.d.state.ship).toBe(held);
    expect(w.d.begin).not.toHaveBeenCalled();
    expect(w.said()).toEqual([]);
    expect(w.events).toEqual([]);
    expect(w.landing.air(inAir(gas))).toBe(false);
    expect(w.said()).toEqual([LAND_WORDS.gas('Bellow')]);
    expect(w.of('turned')).toHaveLength(1);
    expect(w.landing.debug.nearest('rock')).toBe(null);
    expect(w.landing.debug.nearest('gas')).toBe(GAS.id);
  });

  it('hands off at once with reduced motion', () => {
    const w = world({ reduced: true });
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    expect(w.landing.air(inAir(at))).toBe(true);
    expect(w.of('hand')).toHaveLength(1);
    expect(w.of('hand')[0]).toMatchObject({ id: ROCK.id, to: '/to/' + ROCK.row.id });
    expect(w.landing.diving()).toBe(ROCK.id);
    // (no show, no roar, and the ship left where it was)
    const held = w.d.state.ship;
    w.clock.now = 1;
    w.landing.ride(0.05, 1);
    expect(w.shows[0]?.start ?? vi.fn()).not.toHaveBeenCalled();
    expect(w.d.roar).not.toHaveBeenCalled();
    expect(w.d.state.ship).toBe(held);
    expect(w.of('hand')).toHaveLength(1);
  });

  it('flies into a fandom planet as it did', () => {
    const p = LANDABLE[0];
    const at = p.at;
    const into = (speed = SHIP.cruise) => inAir(at, { speed, r: p.r });
    const w = world();
    expect(w.landing.air(into())).toBe(true);
    expect(w.d.flyInto).toHaveBeenCalledWith(p.id);
    expect(w.d.begin).not.toHaveBeenCalled();
    // (its answer, whatever it is)
    w.d.flyInto.mockReturnValueOnce(false);
    expect(w.landing.air(into())).toBe(false);
    // (removed by the NX-5: said once an entry, never flown into)
    const gone = world({ open: vi.fn(() => false) });
    expect(gone.landing.air(into())).toBe(false);
    expect(gone.landing.air(into())).toBe(false);
    expect(gone.d.flyInto).not.toHaveBeenCalled();
    expect(gone.d.note.mock.calls).toEqual([[`Place ${p.id} has been removed. Give it a minute.`, 3]]);
    expect(gone.d.open).toHaveBeenCalledWith(p.id);
    // (boosting: said once an entry, and again once forgotten, as the scene's way in forgets it)
    const hot = world();
    expect(hot.landing.air(into(12))).toBe(false);
    expect(hot.landing.air(into(12))).toBe(false);
    expect(hot.d.note.mock.calls).toEqual([[LAND_WORDS.hot(`Place ${p.id}`), 2.5]]);
    hot.landing.forget();
    hot.landing.air(into(12));
    expect(hot.d.note).toHaveBeenCalledTimes(2);
    expect(hot.d.flyInto).not.toHaveBeenCalled();
  });

  it('puts the ship outside a generated body’s air for a script, and names the nearest of each kind', () => {
    const w = world();
    const rock = [1000, 0, 0];
    const gas = [-1500, 0, 0];
    w.put(ROCK, rock);
    w.put(GAS, gas);
    expect(w.landing.debug.nearest('rock')).toBe(ROCK.id);
    expect(w.landing.debug.nearest('gas')).toBe(GAS.id);
    expect(w.landing.debug.state()).toEqual({ diving: false, id: null, tau: 0, handed: false, turned: null, to: null });
    expect(w.landing.debug.diveAt(ROCK.id)).toBe(true);
    const s = w.d.state.ship;
    expect(apart(s, rock)).toBeCloseTo(airTop({ r: R }) + 0.6, 9);
    expect(s.heading).toBeCloseTo(headingTo(rock[0] - s.x, rock[2] - s.z), 9);
    expect(s.speed).toBe(SHIP.cruise);
    // (where a body's air is, as entry.js reads it, for a script to watch the ship stay out of it)
    const ball = w.landing.debug.ball(GAS.id);
    expect(ball.id).toBe(GAS.id);
    expect(ball.r).toBe(R);
    expect(Math.hypot(ball.at[0] - gas[0], ball.at[1] - gas[1], ball.at[2] - gas[2])).toBeLessThan(1e-9);
    // (a body that isn't in the map, or isn't there at all, can't be dived at)
    expect(w.landing.debug.ball('E:9,9:9:9')).toBe(null);
    expect(w.landing.debug.diveAt('E:9,9:9:9')).toBe(false);
    // (and a moon is landable rock as a planet is)
    const moon = { id: 'E:1,0:3:1:0', row: { id: 'E:1,0:3:1:0', name: 'Pip', type: 'icy' }, system: GAS.system, planet: GAS.row };
    w.put(moon, [-1450, 0, 0]);
    w.d.state.ship = { ...w.d.state.ship, x: -1400, y: 0, z: 0 };
    expect(w.landing.debug.nearest('rock')).toBe(moon.id);
  });

  it('puts the ship to one side for a script, so it dives in at a slant and its spot has a way along the ground', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    const top = airTop({ r: R });
    // (from the way `from` points, heading as it would straight in, but passing the middle half
    // the air's top off to its right; as near the air along its line as a ship sent straight in
    // is, 0.6 short of it, so a body going round its star or planet meanwhile can't draw away)
    expect(w.landing.debug.diveAt(ROCK.id, SHIP.cruise, [3, 0, 4], 0.5)).toBe(true);
    const [ux, uz] = [0.6, 0.8];
    let s = w.d.state.ship;
    const back = Math.sqrt(top * top - (0.5 * top) ** 2) + 0.6;
    expect(s.x).toBeCloseTo(at[0] + ux * back + uz * 0.5 * top, 9);
    expect(s.z).toBeCloseTo(at[2] + uz * back - ux * 0.5 * top, 9);
    expect(s.y).toBe(at[1]);
    expect(s.heading).toBeCloseTo(headingTo(-ux, -uz), 9);
    expect(s.speed).toBe(SHIP.cruise);
    expect(apart(s, at)).toBeGreaterThan(top);
    // flown on as it heads, it comes into the air 0.6 on, sinking, but not at the middle
    const v = velocityOf(s);
    const ball = [ballOf(ROCK.id, at)];
    let flown = 0;
    for (let i = 0; i < 4000 && !entering(s, ball); i++) {
      s = { ...s, x: s.x + v[0] * 0.01, y: s.y + v[1] * 0.01, z: s.z + v[2] * 0.01 };
      flown += Math.hypot(...v) * 0.01;
    }
    expect(flown).toBeCloseTo(0.6, 1);
    const e = entering(s, ball);
    expect(e).toMatchObject({ id: ROCK.id, kind: 'enter' });
    const track = velocityOf(s);
    const straight = -(track[0] * e.n[0] + track[1] * e.n[1] + track[2] * e.n[2]) / Math.hypot(...track);
    expect(straight).toBeLessThan(0.9);
    expect(w.landing.air(s)).toBe(true);
    for (let i = 1; i <= 30 && !w.of('hand').length; i++) {
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
    }
    const [hand] = w.of('hand');
    // (the spot ahead along the track, and the way it was going there along the ground: round
    // the body's middle, level, never the pole a straight dive leans to)
    const spot = diveSpot({ n: e.n, track, speed: e.speed, R });
    hand.spot.dir.forEach((x, k) => expect(x).toBeCloseTo(spot.n[k], 9));
    hand.spot.track.forEach((x, k) => expect(x).toBeCloseTo(spot.f[k], 9));
    expect(Math.abs(hand.spot.dir[1])).toBeLessThan(1e-6);
    expect(Math.abs(hand.spot.track[1])).toBeLessThan(1e-6);
    expect(Math.hypot(hand.spot.track[0], hand.spot.track[2])).toBeCloseTo(1, 6);
  });
});

// The repository's root, for ESLint's own config.
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// The flight's marker, built so this file carries no mark of its own (the
// island's check would take a marked row here for one of the flight's).
const MARK = new RegExp(`//\\s*${['planet', 'flight'].join(' ')}\\b`);

describe('the scene’s landings with the flight gone', () => {
  it(
    'lints clean once the rows the flight’s remover drops are gone',
    async () => {
      const path = fileURLToPath(new URL('./sceneLanding.js', import.meta.url));
      const left = readFileSync(path, 'utf8')
        .split('\n')
        .filter((line) => !MARK.test(line))
        .join('\n');
      // (its import of the face and the one line that makes the link: nothing else names it)
      expect(left).not.toMatch(/createFlightLink/);
      const [result] = await new ESLint({ cwd: ROOT }).lintText(left, { filePath: path });
      expect(result.messages.map((m) => `${m.line}:${m.column} ${m.message}`)).toEqual([]);
    },
    60000,
  );
});

// The scene's wiring, read from its source as other scene wiring is pinned: the landing
// dresses what the expanse builds, keeps the scene drawing while a map fades in, and lets
// its link go once the expanse has let its bodies go.
describe('the scene’s landings in the scene', () => {
  const scene = readFileSync(new URL('../scene.js', import.meta.url), 'utf8');
  const between = (from, to) => {
    const a = scene.indexOf(from);
    expect(a, from).toBeGreaterThanOrEqual(0);
    return scene.slice(a, scene.indexOf(to, a));
  };

  it('hands the expanse its dress', () => {
    expect(between('createExpanse(map, {', '\n  });')).toMatch(/\bdress: \(look, o, build\) => landing\.dress\(look, o, build\)/);
  });

  it('lets the landing go after the expanse, in the scene’s dispose', () => {
    const dispose = between('\n    dispose() {\n      disposed = true;', '\n    },\n');
    expect(dispose.match(/\blanding\.dispose\(\);/g)).toHaveLength(1);
    expect(dispose.match(/\bexpanse\.dispose\(\);/g)).toHaveLength(1);
    expect(dispose.indexOf('landing.dispose();')).toBeGreaterThan(dispose.indexOf('expanse.dispose();'));
  });

  it('hands the landing the air, and forgets what it said where the scene goes in', () => {
    const fly = between('\n  const fly = (dt, t) => {', '\n  };\n');
    expect(fly).toMatch(/\n {4}if \(!state\.jump && !state\.auto && landing\.air\(state\.ship\)\) return true;(?: \/\/[^\n]*)?\n/);
    // (the fandom planets' rule moved whole into the landing, its said-once flags with it)
    expect(scene).not.toMatch(/entering\(state\.ship, LANDABLE\)/);
    expect(scene).not.toMatch(/\bhotSaid\b|\bremovedSaid\b/);
    expect(scene.match(/\blanding\.forget\(\);/g)).toHaveLength(2);
  });

  it('rides a generated dive, the space it dives into drawn under it', () => {
    const render = between('\n  function render(ms, now) {', '\n  }\n');
    expect(render).toMatch(/\n {4}if \(state\.dive\?\.generated\) moving = landing\.ride\(dt, t\);\n {4}else if \(flying\(\) && !state\.dive && !props\.frozen\) moving = /);
    expect(render).toMatch(/if \(flying\(\) && \(!state\.dive \|\| state\.dive\.generated\) && !onFoot\(\)\) follow\(dt\);/);
    expect(render).toMatch(/\n {4}if \(state\.dive && !state\.dive\.generated\) \{/);
    expect(render).toMatch(/hidden: onFoot\(\) \|\| Boolean\(state\.dive && !state\.dive\.generated\) \|\|/);
    expect(render).toMatch(/\n {4}if \(state\.dive\) return state\.dive\.generated \|\| now - state\.dive\.start < DIVE_MS;/);
  });

  it('says whether it’s diving, for a script', () => {
    expect(scene).toMatch(/\n {4}window\.__universe = \(\) => \(\{\n {6}diving: landing\.diving\(\), t: state\.spaceT,/);
  });

  it('draws on while a map fades in', () => {
    const render = between('\n  function render(ms, now) {', '\n  }\n');
    const answer = render.slice(render.lastIndexOf('\n    return '));
    expect(answer).toMatch(/\|\| landing\.fading\(\);$/);
  });
});
