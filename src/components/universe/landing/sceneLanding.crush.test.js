import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CRUSH, DIVE, LANDABLE, airTop, crushPath, deckOf, entering, velocityOf } from '../entry';
import { SHIP, headingTo, spawn } from '../ship';
import { LAND_WORDS } from '../words';
import { createSceneLanding } from './sceneLanding';

// The way down into every planet the map flies into that the dive into a generated rocky one
// (./sceneLanding.dive.test.js) doesn't cover: a fandom planet's dive, on into its world behind
// the white-out, and the plunge into what nothing lands on (a giant, what the flight won't
// land, a pocket universe's planet), down to the ground or the cloud tops and its crash.

// the entry show, as reentry.js's is handed: a real group to place, each update kept
const fakeShow = () => {
  const group = new THREE.Group();
  const show = { group, updates: [], start: vi.fn(), stop: vi.fn(), dispose: vi.fn(() => group.removeFromParent()) };
  show.update = vi.fn((dt, o) => show.updates.push({ ship: o.ship.clone(), fx: { ...o.fx }, t: o.t }));
  return show;
};
// a body as buildBody hands it back: a group, a radius, the surface mesh a crash lays its crater over
const fakeBuild = () => vi.fn((look, opts) => ({ look, opts, group: new THREE.Group(), surface: new THREE.Mesh(), radius: opts.r, dispose: vi.fn() }));

const R = 40;
const ROCK = { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', name: 'Arden', type: 'rock' }, system: { id: 'E:1,0:3' } };
const GAS = { id: 'E:1,0:3:1', row: { id: 'E:1,0:3:1', name: 'Bellow', type: 'gas' }, system: { id: 'E:1,0:3' } };
// the looks they're built in, as planetLook makes them (a giant's bands, anything's swatch)
const GAS_LOOK = { family: 'gas', swatch: '#c08a50', pal: { band2: '#d8a060' } };
const ROCK_LOOK = { family: 'moon', swatch: '#8a8580', pal: { base: '#8a8580' } };
const typeOf = (of) => of.type ?? of.row.type;
const diveLink = (o = {}) => ({
  orbit: vi.fn(() => null),
  release: vi.fn(),
  landable: vi.fn((of) => !['gas', 'ringed'].includes(typeOf(of))),
  route: vi.fn((of) => ({ to: '/to/' + of.row.id, state: { row: of.row } })),
  cover: vi.fn(() => '#f0f4f8'),
  dispose: vi.fn(),
  ...o,
});
// a cruising ship just inside a body's air on its −x side, flying at its middle at a slant
const inAir = (at, { speed = SHIP.cruise, r = R } = {}) => ({ ...spawn(null), x: at[0] - 0.99 * airTop({ r }), y: at[1], z: at[2], heading: headingTo(1, 0.3), speed });
const apart = (s, at) => Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]);

// the scene round the landing: a map, a camera, the ship's model, a clock the test moves, and
// the landing's every word to the scene kept
const world = (o = {}) => {
  const clock = { now: 0 };
  const events = [];
  const shows = [];
  const state = { ship: { ...spawn(null), x: 0, y: 0, z: 0 } };
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  scene.add(map);
  const camera = new THREE.PerspectiveCamera(56, 1.6, 0.06, 45000);
  camera.position.set(700, 60, 300);
  scene.add(camera);
  scene.updateMatrixWorld(true);
  const model = { group: new THREE.Group(), pivot: new THREE.Group(), update: vi.fn() };
  const d = {
    state,
    map,
    camera,
    workers: null,
    tier: 'mid',
    small: false,
    reduced: false,
    ship: () => state.ship,
    setShip: (s) => (state.ship = s),
    busy: () => false,
    dropAuto: vi.fn(),
    invalidate: vi.fn(),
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
    crash: vi.fn(),
    ...o,
  };
  const landing = createSceneLanding(d);
  const build = fakeBuild();
  const put = (of, at, look) => {
    const body = landing.dress(look, { r: R, of }, build);
    body.group.position.set(...at);
    map.add(body.group);
    map.updateMatrixWorld(true);
    return body;
  };
  // the dive ridden frame by frame on the wall clock till `until` seconds, or it ends
  const ride = (until, step = 0.05) => {
    for (let t = clock.now + step; t <= until + 1e-9 && landing.diving(); t += step) {
      clock.now = t;
      landing.ride(step, t);
    }
  };
  return { d, landing, clock, events, shows, model, put, ride, said: () => d.note.mock.calls.map((c) => c[0]), of: (what) => events.filter((e) => e.type === 'land' && e.what === what) };
};

describe('the scene’s landings: down into a fandom planet', () => {
  const p = LANDABLE[0];
  const into = (speed = SHIP.cruise) => inAir(p.at, { speed, r: p.r });

  it('takes a ship come too fast into Hogwarts down all the same, out of hand, and on into the world to crash there', () => {
    const school = LANDABLE.find((place) => place.id === 'potter');
    const w = world();
    const hot = inAir(school.at, { r: school.r, speed: SHIP.boost * 1.5 });
    expect(entering(hot, [school]).kind).toBe('hot');
    expect(w.landing.air(hot)).toBe(true);
    expect(w.said()).toContain(LAND_WORDS.plunge(`Place ${school.id}`));
    w.ride(DIVE.hand + 0.1);
    expect(w.d.flyInto).toHaveBeenCalledWith(school.id, deckOf(school.id), 'crash');
    expect(w.d.crash).not.toHaveBeenCalled();
    // (its fire harder than a landing’s, the ship shaken)
    const calm = world();
    calm.landing.air(inAir(school.at, { r: school.r }));
    calm.ride(DIVE.hand + 0.1);
    expect(calm.d.flyInto).toHaveBeenCalledWith(school.id, deckOf(school.id), 'smooth');
    const peak = (x, k) => Math.max(...x.shows[0].updates.map((u) => u.fx[k]));
    expect(peak(w, 'burn')).toBeGreaterThanOrEqual(peak(calm, 'burn'));
    expect(peak(w, 'shake')).toBeGreaterThan(peak(calm, 'shake'));
    w.landing.dispose();
    calm.landing.dispose();
  });

  it('still says too fast, and takes nothing, for a world that brings no crash down itself', () => {
    const other = LANDABLE.find((place) => place.id !== 'potter');
    const w = world();
    expect(w.landing.air(inAir(other.at, { r: other.r, speed: SHIP.boost * 1.5 }))).toBe(false);
    expect(w.said()).toContain(LAND_WORDS.hot(`Place ${other.id}`));
    w.landing.dispose();
  });

  it('dives in, through its air’s own cloud, and goes on into its world behind the white-out', () => {
    const w = world();
    expect(w.landing.air(into())).toBe(true);
    expect(w.d.begin).toHaveBeenCalledWith(p.id);
    expect(w.of('begin')).toEqual([{ type: 'land', what: 'begin', id: p.id }]);
    expect(w.landing.diving()).toBe(p.id);
    expect(w.landing.debug.state()).toMatchObject({ diving: true, id: p.id, how: 'world', handed: false });
    expect(w.shows[0].start).toHaveBeenCalledWith({ cloud: deckOf(p.id) });
    // (not into its world yet: the way down first)
    expect(w.d.flyInto).not.toHaveBeenCalled();
    w.ride(DIVE.hand - 0.1);
    expect(w.d.flyInto).not.toHaveBeenCalled();
    // (down toward the ground all the way, never under its hover)
    const heights = w.shows[0].updates.map((u) => u.ship.length() - p.r);
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeLessThanOrEqual(heights[i - 1] + 1e-9);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(DIVE.hover * p.r - 1e-9);
    w.ride(DIVE.hand + 0.2);
    expect(w.d.flyInto).toHaveBeenCalledTimes(1);
    expect(w.d.flyInto).toHaveBeenCalledWith(p.id, deckOf(p.id), 'smooth');
    // (the white-out at its thickest as it goes)
    expect(Math.max(...w.shows[0].updates.map((u) => u.fx.white))).toBeGreaterThan(0.8);
    // (nothing said of a hand-off: the page's own way in says it, as E's does)
    expect(w.of('hand')).toEqual([]);
    expect(w.landing.debug.state()).toMatchObject({ handed: true, to: p.id });
    // (and the dive rides on under the page's fade, never into its world twice)
    w.ride(DIVE.hand + 1);
    expect(w.d.flyInto).toHaveBeenCalledTimes(1);
    expect(w.landing.diving()).toBe(p.id);
  });

  it('follows the planet round its star as it dives', () => {
    const w = world();
    const was = [...p.at];
    try {
      w.landing.air(into());
      w.ride(0.5);
      const before = w.d.state.ship;
      // (the world's place moved in place, as worldsNow.js moves it)
      p.at[0] += 3;
      w.ride(0.55);
      expect(w.d.state.ship.x - before.x).toBeGreaterThan(2.5);
    } finally {
      p.at.splice(0, 3, ...was);
    }
  });

  it('puts the ship back over the air, flying, should its world not take it', () => {
    const w = world({ flyInto: vi.fn(() => false) });
    w.landing.air(into());
    w.ride(DIVE.hand + 0.2);
    expect(w.d.flyInto).toHaveBeenCalledTimes(1);
    expect(w.landing.diving()).toBe(null);
    expect(w.of('cancel')).toEqual([{ type: 'land', what: 'cancel', id: p.id }]);
    expect(w.d.end).toHaveBeenCalledTimes(1);
    expect(apart(w.d.state.ship, p.at)).toBeGreaterThan(airTop(p));
  });

  it('goes on into its world at once with reduced motion', () => {
    const w = world({ reduced: true });
    expect(w.landing.air(into())).toBe(true);
    expect(w.d.flyInto).toHaveBeenCalledWith(p.id, deckOf(p.id), 'smooth');
    expect(w.shows).toEqual([]);
  });

  it('says one the NX-5 removed, once an entry, and never dives', () => {
    const gone = world({ open: vi.fn(() => false) });
    expect(gone.landing.air(into())).toBe(false);
    expect(gone.landing.air(into())).toBe(false);
    expect(gone.d.begin).not.toHaveBeenCalled();
    expect(gone.d.flyInto).not.toHaveBeenCalled();
    expect(gone.d.note.mock.calls).toEqual([[`Place ${p.id} has been removed. Give it a minute.`, 3]]);
    expect(gone.d.open).toHaveBeenCalledWith(p.id);
  });

  it('says a ship is too fast, once an entry, and leaves it to its crash', () => {
    const hot = world();
    const s = into(12);
    expect(entering(s, LANDABLE)?.kind).toBe('hot');
    expect(hot.landing.air(s)).toBe(false);
    expect(hot.landing.air(into(12))).toBe(false);
    expect(hot.d.note.mock.calls).toEqual([[LAND_WORDS.hot(`Place ${p.id}`), 2.5]]);
    hot.landing.forget();
    hot.landing.air(into(12));
    expect(hot.d.note).toHaveBeenCalledTimes(2);
    expect(hot.d.begin).not.toHaveBeenCalled();
    expect(hot.d.crash).not.toHaveBeenCalled();
  });
});

describe('the scene’s landings: down into what nothing lands on, to its crash', () => {
  // the plunge ridden to its end: what the crash was handed, and where the ship was then
  const plunge = (w, at) => {
    const s0 = inAir(at);
    const e = entering(s0, [{ id: 'x', at, r: R }]);
    expect(w.landing.air(s0)).toBe(true);
    w.ride(CRUSH.T + 0.2);
    return { s0, e };
  };

  it('takes a giant’s air down into its cloud tops, its line said, and crashes there', () => {
    const w = world();
    const at = [-1000, 0, 0];
    const body = w.put(GAS, at, GAS_LOOK);
    const s0 = inAir(at);
    expect(w.landing.air(s0)).toBe(true);
    expect(w.said()).toEqual([LAND_WORDS.gas('Bellow')]);
    expect(w.d.begin).toHaveBeenCalledWith(GAS.id);
    expect(w.landing.debug.state()).toMatchObject({ diving: true, id: GAS.id, how: 'crush' });
    // (its cloud deck in its own colour: a giant's middle band)
    expect(w.shows[0].start).toHaveBeenCalledWith({ cloud: GAS_LOOK.pal.band2 });
    w.ride(CRUSH.T - 0.1);
    expect(w.d.crash).not.toHaveBeenCalled();
    // (no white-out on the way: the crash is to be seen)
    expect(Math.max(...w.shows[0].updates.map((u) => u.fx.white))).toBe(0);
    w.ride(CRUSH.T + 0.2);
    expect(w.landing.diving()).toBe(null);
    expect(w.shows[0].stop).toHaveBeenCalledTimes(1);
    expect(w.d.hush).toHaveBeenCalled();
    expect(w.d.end).toHaveBeenCalledTimes(1);
    expect(w.of('crash')).toEqual([{ type: 'land', what: 'crash', id: GAS.id, why: 'gas' }]);
    expect(w.d.crash).toHaveBeenCalledTimes(1);
    const [c] = w.d.crash.mock.calls[0];
    expect(c.id).toBe(GAS.id);
    expect(c.speed).toBeGreaterThan(0);
    expect(c.ball.r).toBe(R);
    expect(apart({ x: c.ball.at[0], y: c.ball.at[1], z: c.ball.at[2] }, at)).toBeLessThan(1e-9);
    // (the end called before the crash: the scene's dive over as its crash begins)
    expect(w.d.end.mock.invocationCallOrder[0]).toBeLessThan(w.d.crash.mock.invocationCallOrder[0]);
    // (the ship on the cloud tops, where the way down ends, going on at the speed it had)
    expect(apart(w.d.state.ship, at)).toBeCloseTo(R, 6);
    expect(w.landing.debug.state()).toMatchObject({ diving: false, crushed: GAS.id });
    // (and the crash made of the giant: down into its clouds in its colour, its surface for the wave)
    expect(w.landing.crashOf(GAS.id)).toEqual({ giant: true, colour: GAS_LOOK.pal.band2, surface: body.surface });
  });

  it('rides down along the plunge’s path, never under the ground', () => {
    const w = world();
    const at = [-1000, 0, 0];
    w.put(GAS, at, GAS_LOOK);
    const { s0, e } = plunge(w, at);
    const path = crushPath({ nE: e.n, hE: e.h, R, track: velocityOf(s0), speed: e.speed });
    const ups = w.shows[0].updates;
    expect(ups.length).toBeGreaterThan(20);
    for (const u of ups) {
      const want = path.at(u.t).p;
      u.ship.toArray().forEach((x, k) => expect(x).toBeCloseTo(want[k], 6));
      expect(u.ship.length()).toBeGreaterThanOrEqual(R - 1e-9);
    }
  });

  it('plunges into what the link won’t land, as into a giant', () => {
    const w = world({ link: diveLink({ landable: vi.fn(() => false) }) });
    const at = [1000, 0, 0];
    w.put(ROCK, at, ROCK_LOOK);
    plunge(w, at);
    expect(w.said()).toEqual([LAND_WORDS.gas('Arden')]);
    expect(w.of('crash')).toEqual([{ type: 'land', what: 'crash', id: ROCK.id, why: 'gas' }]);
    expect(w.of('hand')).toEqual([]);
  });

  it('plunges into a pocket universe’s rocky planet, to its ground and a crater', () => {
    const w = world({ pocket: true });
    const at = [1000, 0, 0];
    const body = w.put(ROCK, at, ROCK_LOOK);
    plunge(w, at);
    expect(w.said()).toEqual([LAND_WORDS.pocket]);
    expect(w.shows[0].start).toHaveBeenCalledWith({ cloud: ROCK_LOOK.swatch });
    expect(w.of('crash')).toEqual([{ type: 'land', what: 'crash', id: ROCK.id, why: 'pocket' }]);
    expect(w.d.crash).toHaveBeenCalledTimes(1);
    expect(apart(w.d.state.ship, at)).toBeCloseTo(R, 6);
    expect(w.landing.crashOf(ROCK.id)).toEqual({ giant: false, colour: ROCK_LOOK.swatch, surface: body.surface });
  });

  it('plunges into a giant with the flight gone, the show played all the same', () => {
    const w = world({ link: null });
    const rock = [1000, 0, 0];
    const gas = [-1000, 0, 0];
    w.put(ROCK, rock, ROCK_LOOK);
    w.put(GAS, gas, GAS_LOOK);
    // (a rocky planet's air takes nothing: its solid does)
    const held = w.d.state.ship;
    expect(w.landing.air(inAir(rock))).toBe(false);
    expect(w.d.state.ship).toBe(held);
    plunge(w, gas);
    expect(w.shows).toHaveLength(1);
    expect(w.shows[0].start).toHaveBeenCalledTimes(1);
    expect(w.of('crash')).toHaveLength(1);
    expect(w.d.crash).toHaveBeenCalledTimes(1);
  });

  it('crashes at once with reduced motion, the ship on the ground', () => {
    const w = world({ reduced: true });
    const at = [-1000, 0, 0];
    w.put(GAS, at, GAS_LOOK);
    expect(w.landing.air(inAir(at))).toBe(true);
    expect(w.d.crash).toHaveBeenCalledTimes(1);
    expect(w.landing.diving()).toBe(null);
    expect(apart(w.d.state.ship, at)).toBeCloseTo(R, 6);
    expect(w.of('begin').map((e) => e.what).concat(w.of('crash').map((e) => e.what))).toEqual(['begin', 'crash']);
  });

  it('says what a crash into a body is made of, and nothing for what isn’t one', () => {
    const w = world();
    w.put(ROCK, [1000, 0, 0], 'moon-grey'); // (a look named by hand: no colour of its own)
    expect(w.landing.crashOf(ROCK.id)).toMatchObject({ giant: false, colour: null });
    expect(w.landing.crashOf('E:9,9:9:9')).toBe(null);
    expect(w.landing.crashOf(LANDABLE[0].id)).toBe(null);
  });

  it('says where a body is now, gone on round its star since the crash', () => {
    const w = world();
    const body = w.put(ROCK, [1000, 0, 0], ROCK_LOOK);
    expect(w.landing.ball(ROCK.id)).toEqual({ id: ROCK.id, at: [1000, 0, 0], r: R });
    body.group.position.set(1000, 0, 300);
    body.group.parent.updateMatrixWorld(true);
    expect(w.landing.ball(ROCK.id).at).toEqual([1000, 0, 300]);
    expect(w.landing.ball('E:9,9:9:9')).toBe(null);
  });
});
