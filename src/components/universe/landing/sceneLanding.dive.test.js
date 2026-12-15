import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DIVE, ENTRY, airTop, diveFx, diveHeldFx, divePath, diveSpot, entering, velocityOf } from '../entry';
import { SHIP, headingTo, spawn } from '../ship';
import { LAND_WORDS } from '../words';
import { EASE_IN, createSceneLanding } from './sceneLanding';

// The dive into a generated planet, out of ./sceneLanding.test.js (which keeps the orbit maps
// and the scene's wiring) for its size: the air, the dive and the hand-off. The plunge into what
// nothing lands on, and a fandom planet's dive, are ./sceneLanding.crush.test.js.

// the entry show, as reentry.js's is handed: a real group to place, and each update kept
// (copied: the show's vectors are the landing's, reused frame to frame)
const fakeShow = () => {
  const group = new THREE.Group();
  const show = { group, updates: [], start: vi.fn(), stop: vi.fn(), dispose: vi.fn(() => group.removeFromParent()) };
  show.update = vi.fn((dt, o) => show.updates.push({ dt, ship: o.ship.clone(), dir: o.dir.clone(), up: o.up.clone(), size: o.size, cam: { pos: o.cam.pos.clone(), look: o.cam.look.clone(), up: o.cam.up.clone() }, fx: { ...o.fx }, t: o.t, sun: o.sun?.clone() ?? null }));
  return show;
};

// a build that makes a body as buildBody would hand it back: a group, a radius and a dispose
const fakeBuild = () => vi.fn((look, opts) => ({ look, opts, group: new THREE.Group(), radius: opts.r, dispose: vi.fn() }));

// what the scene hands the landing, its ship kept in `state` (the link is the test's to give)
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
    makeShow: () => fakeShow(),
    ...o,
  };
};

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
    rumble: vi.fn(),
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
    expect(w.landing.debug.state()).toMatchObject({ diving: true, id: ROCK.id, how: 'land', handed: false, crushed: null, to: null });
  });

  // (the page keeps its flight menu shut from the beginning, Universe.jsx: flight.js's divingNow)
  it('says the dive began, once, before its hand-off, with reduced motion too', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    // (with its route, known from here: the page may make the flight's world behind the dive, sceneLanding.hold.test.js)
    expect(w.of('begin')).toEqual([{ type: 'land', what: 'begin', id: ROCK.id, to: '/to/' + ROCK.id, state: { row: ROCK.row } }]);
    w.landing.air(inAir(at));
    expect(w.of('begin')).toHaveLength(1);
    const still = world({ reduced: true });
    still.put(ROCK, at);
    still.landing.air(inAir(at));
    expect(still.events.filter((e) => e.type === 'land').map((e) => e.what)).toEqual(['begin', 'hand']);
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
      // (once it's come round onto the way: EASE_IN, below)
      if (w.clock.now >= EASE_IN.T && w.clock.now < DIVE.T - 0.1) {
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

  it('hands off the way to its star too, in the body’s own frame, so the ground’s sun stands where it stood', () => {
    const w = world();
    const at = [1000, 0, 0];
    const lit = { ...ROCK, system: { ...ROCK.system, at: [1000, 3000, 4000] } };
    w.put(lit, at, 0.7);
    w.landing.air(inAir(at));
    for (let i = 1; i <= 50 && !w.of('hand').length; i++) {
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
    }
    const [hand] = w.of('hand');
    // (from the planet's middle to its star, (0, 3000, 4000) in the map, turned back 0.7 on the body's axis)
    const want = new THREE.Vector3(0, 0.6, 0.8).applyAxisAngle(Y, -0.7);
    const sun = new THREE.Vector3(...hand.spot.sun).normalize();
    expect(sun.distanceTo(want)).toBeLessThan(1e-9);
  });

  it('hands off no way to a star where its system has no place', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    for (let i = 1; i <= 50 && !w.of('hand').length; i++) {
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
    }
    expect(w.of('hand')[0].spot.sun).toBeNull();
  });

  it('comes round onto the way down from how it was flying, nothing jumping on the frame it’s taken', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    // banked and leaning into a turn, nose a little up, at the boost's edge
    const s0 = { ...inAir(at), heading: headingTo(1, 0.5), pitch: 0.2, bank: 0.5, lean: 0.3, speed: 6 };
    w.model.group.rotation.set(s0.pitch, s0.heading, -s0.bank, 'YXZ');
    w.model.pivot.rotation.set(0.05, 0, -s0.lean);
    const q0 = w.model.group.quaternion.clone();
    w.model.group.position.set(0, 0, 0); // (where the flight left it a frame ago)
    expect(w.landing.air(s0)).toBe(true);
    // (put with the ship the frame the air takes it, as the flight would have: no frame behind it)
    expect(w.model.group.position.toArray()).toEqual([s0.x, s0.y, s0.z]);
    const turns = [];
    const steps = [];
    let q = q0.clone();
    let speed = s0.speed;
    for (let i = 1; i * (1 / 60) <= EASE_IN.T + 0.3; i++) {
      w.clock.now = i / 60;
      w.landing.ride(1 / 60, i);
      const s = w.d.state.ship;
      turns.push(THREE.MathUtils.radToDeg(w.model.group.quaternion.angleTo(q)));
      steps.push(Math.abs(s.speed - speed));
      q = w.model.group.quaternion.clone();
      speed = s.speed;
      // (the ship's turn as the scene reads it is the model's: the camera comes round after it)
      const turned = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch, s.heading, -s.bank, 'YXZ'));
      expect(turned.angleTo(w.model.group.quaternion)).toBeLessThan(1e-6);
    }
    // (the first frame as it was, near enough; no frame's turn or change of pace a jump)
    expect(turns[0]).toBeLessThan(1);
    expect(Math.max(...turns)).toBeLessThan(4);
    expect(steps[0]).toBeLessThan(1);
    expect(Math.max(...steps)).toBeLessThan(1);
    // (and by EASE_IN.T, its nose along the way, level across it, its lean and the pivot's dip let go)
    const s = w.d.state.ship;
    expect(s.bank).toBeCloseTo(0, 9);
    expect(s.lean).toBeCloseTo(0, 9);
    expect(w.model.pivot.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6);
  });

  it('holds its heading where the way is straight down, never spinning about the vertical', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    // in over the top of it, straight down
    const s0 = { ...spawn(null), x: at[0], y: at[1] + 0.99 * airTop({ r: R }), z: at[2], heading: 0.7, pitch: -Math.PI / 2 + 0.01, speed: SHIP.cruise, vy: -SHIP.cruise };
    expect(w.landing.air(s0)).toBe(true);
    let was = w.d.state.ship.heading;
    for (let i = 1; i <= 40; i++) {
      w.clock.now = i / 60;
      w.landing.ride(1 / 60, i);
      const h = w.d.state.ship.heading;
      expect(Math.abs(Math.atan2(Math.sin(h - was), Math.cos(h - was)))).toBeLessThan(0.1);
      was = h;
    }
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
      // (and the camera shaken a little with it: a rumble, never more than 0.4 of a crash's)
      expect(w.d.rumble).toHaveBeenLastCalledWith(fx.shake * 0.4);
    }
    // (the ship's model placed there and turned along the way, its own motion run)
    const s = w.d.state.ship;
    expect(w.model.group.position.toArray()).toEqual([s.x, s.y, s.z]);
    expect(w.model.group.rotation.y).toBeCloseTo(s.heading, 12);
    expect(w.model.group.rotation.x).toBeCloseTo(s.pitch, 12);
    expect(w.model.update).toHaveBeenCalledTimes(20);
  });

  it('holds the show at its white-out past the hand-off, thickening it whole while the page’s fade comes up', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    let i = 0;
    while (w.of('hand').length === 0) {
      i++;
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
    }
    for (const c of [0.3, 0.6, 1]) {
      w.clock.now = i * 0.1 + c;
      w.landing.ride(0.05, i);
      const u = w.shows[0].updates.at(-1);
      expect(u.fx).toEqual(diveHeldFx(w.clock.now));
      expect(u.fx.white).toBe(1); // (whole by now: nothing of the ground stopped under it shows through the fade)
      expect(u.fx.cloud).toBeGreaterThan(0.9); // (and the cloud all but whole)
    }
  });

  it('lights the show’s cloud by the scene’s key, turned into the planet’s frame however the map is turned', () => {
    const key = new THREE.Vector3(0.6, 0.48, -0.64).normalize();
    const w = world({ keyWay: (into) => into.copy(key) });
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    w.clock.now = 0.5;
    w.landing.ride(0.05, 1);
    const u = w.shows[0].updates.at(-1);
    // (the map is turned 0.4 about the vertical: the key's way in its frame is the world's turned back)
    const inMap = key.clone().applyAxisAngle(Y, -0.4);
    expect(u.sun.distanceTo(inMap)).toBeLessThan(1e-9);
  });

  it('holds the show from the hand-off’s own frame, however late a slow frame reads it', () => {
    // (at five frames a second the hand-off frame can be read at 2.3 s, where the show unheld has the white-out a
    // fifth of its thickest and the ground through it for that frame)
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    for (let i = 1; w.of('hand').length === 0; i++) {
      w.clock.now = Math.min(i * 0.2, DIVE.hand - 0.05) + (i * 0.2 >= DIVE.hand ? 0.25 : 0);
      w.landing.ride(0.05, i);
    }
    const u = w.shows[0].updates.at(-1);
    expect(w.clock.now).toBeGreaterThan(DIVE.hand + 0.1);
    expect(u.fx.white).toBeGreaterThanOrEqual(diveFx(DIVE.hand).white);
    expect(u.fx.cloud).toBe(diveFx(DIVE.hand).cloud);
  });

  it('steps the show by the wall clock’s time between frames, not a frame’s capped time', () => {
    // (under twenty frames a second the frame's dt is capped at 50 ms while the dive goes on the wall clock: the
    // streaks shed and the clouds rushed by at a quarter of their pace)
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    for (let i = 1; i <= 6; i++) {
      w.clock.now = i * 0.2;
      w.landing.ride(0.05, i);
    }
    const steps = w.shows[0].updates.map((u) => u.dt);
    expect(steps[0]).toBe(0); // (its first frame: nothing has passed yet)
    for (const dt of steps.slice(1)) expect(dt).toBeCloseTo(0.2, 9);
    // (a stall's worth is cut down: a hidden tab's minute doesn't fling the clouds away)
    w.clock.now += 60;
    w.landing.ride(0.05, 7);
    expect(w.shows[0].updates.at(-1)?.dt ?? 0).toBeLessThanOrEqual(0.25);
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
    expect(said).toEqual(['begin', 'hand', 'cancel']);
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

  it('gives the page its DIVE.giveUp seconds from a hand-off that came late', () => {
    // (the tab hidden mid-dive: no frames for ten seconds, so the hand-off comes on the first
    // one back, long past DIVE.hand + DIVE.giveUp, and the frames after it come at sixty a second)
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    const back = 10;
    expect(back).toBeGreaterThan(DIVE.hand + DIVE.giveUp);
    w.clock.now = back;
    w.landing.ride(1 / 60, back);
    expect(w.of('hand')).toHaveLength(1);
    let i = 0;
    while ((i + 1) / 60 < DIVE.giveUp - 1e-9) {
      i++;
      w.clock.now = back + i / 60;
      w.landing.ride(1 / 60, w.clock.now);
    }
    // (some four seconds of frames, and the page still has its turn)
    expect(i).toBeGreaterThan(200);
    expect(w.of('cancel')).toHaveLength(0);
    expect(w.landing.diving()).toBe(ROCK.id);
    w.clock.now = back + DIVE.giveUp;
    w.landing.ride(1 / 60, w.clock.now);
    expect(w.of('cancel')).toHaveLength(1);
    expect(w.landing.diving()).toBe(null);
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

  // (re-pinned 2026-12-13, the owner's ask: a hot entry into a generated planet the flight lands on
  // dives into its flight as a crash, as Hogwarts' does into its world. Till then it was only said,
  // and the ship went on into the solid: that is still so for a giant, below)
  it('takes a ship come too fast down all the same, out of hand, and on into the flight to crash there', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    expect(w.landing.air(inAir(at, { speed: 12 }))).toBe(true);
    expect(w.of('begin')).toHaveLength(1);
    expect(w.said()).toEqual([LAND_WORDS.plunge('Arden')]);
    expect(w.landing.debug.state()).toMatchObject({ diving: true, id: ROCK.id, how: 'land' });
    for (let i = 1; i <= 50 && !w.of('hand').length; i++) {
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
    }
    const hands = w.of('hand');
    expect(hands).toHaveLength(1);
    // (the route asked for the crash's way in, a calm dive's the smooth one)
    expect(hands[0].spot.arrival).toBe('crash');
    // (no crash on the map: the flight brings it down)
    expect(w.of('crash')).toEqual([]);
  });

  it('asks a calm dive’s route for the smooth way in', () => {
    const w = world({ reduced: true });
    const at = [1000, 0, 0];
    w.put(ROCK, at);
    w.landing.air(inAir(at));
    expect(w.of('hand')[0].spot.arrival).toBe('smooth');
  });

  it('says when a ship is too fast into a giant, and on it goes into the solid', () => {
    const w = world();
    const at = [1000, 0, 0];
    w.put(GAS, at);
    const held = w.d.state.ship;
    for (let i = 0; i < 3; i++) expect(w.landing.air(inAir(at, { speed: 12 }))).toBe(false);
    expect(w.d.begin).not.toHaveBeenCalled();
    expect(w.said()).toEqual([LAND_WORDS.hot('Bellow')]);
    // (nothing turns it back: on it goes, into the solid)
    expect(w.d.state.ship).toBe(held);
    expect(w.of('turned')).toEqual([]);
    expect(w.d.note).toHaveBeenCalledWith(LAND_WORDS.hot('Bellow'), 2.5);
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

  it('puts the ship outside a generated body’s air for a script, and names the nearest of each kind', () => {
    const w = world();
    const rock = [1000, 0, 0];
    const gas = [-1500, 0, 0];
    w.put(ROCK, rock);
    w.put(GAS, gas);
    expect(w.landing.debug.nearest('rock')).toBe(ROCK.id);
    expect(w.landing.debug.nearest('gas')).toBe(GAS.id);
    expect(w.landing.debug.state()).toEqual({ diving: false, id: null, how: null, tau: 0, handed: false, held: false, released: null, whole: false, air: null, fx: null, crushed: null, to: null });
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
