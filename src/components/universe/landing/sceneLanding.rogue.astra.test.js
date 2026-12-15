// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { rogueContext } from '../../expanse/shared/rogues';
import { landsOn, worldOf } from '../../../lib/space/world';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { UNIVERSE, WONDER_DRAWN, fullSector, thingRow } from '../../expanse/shared/gen';
import { CRUSH, DIVE, airTop, divePath, diveSpot, entering, velocityOf } from '../entry';
import { SHIP, headingTo, spawn } from '../ship';
import { LAND_WORDS } from '../words';
import { createSceneLanding } from './sceneLanding';

// Rogue worlds, alone between the stars: lane 2's lattice balls, which the expanse lends as its
// near things. A rocky one is dived into as a rocky planet is; a gas one takes the ship down into
// its clouds, to its crash.

// sector (1, 0)'s first rocky rogue and its first gas one, the lattice's own rows, by the type their landing reads
// (rewritten 2026-12-15: a rogue's type is Astra's world's, shared/rogues.js's context, where it was its traits')
const SECTOR = fullSector(UNIVERSE, 1, 0, 0);
const ROWS = Array.from({ length: SECTOR.things.count }, (_, i) => thingRow(SECTOR, i));
// (the rocky one is one Astra's world has ground under, as the old one's traits said it lands: a greenhouse world
// is drawn as rock and has none, so it is gone down into as a giant is)
const GIANT = ['gas', 'ringed'];
const grounded = (of) => landsOn(worldOf(of.astra));
const rogue = (type) => ROWS.find((r) => r.kind === 'rogue' && (type === 'gas' ? GIANT.includes(rogueContext({ row: r }).type) : rogueContext({ row: r }).type === type && grounded(rogueContext({ row: r }))));
const ROCK = rogue('rock');
const GAS = rogue('gas');
// as the expanse lends a near thing: where it is in the map's frame, its size and its row
const near = (row, at) => ({ id: row.id, kind: row.kind, at, size: row.size, row });
const AT = { rock: [2000, 0, 0], gas: [-2000, 0, 0] };
// (with them, what isn't landed on: a lattice rock, and an incomplete legacy entry with no source wonder)
const LENT = [near(ROCK, AT.rock), near(GAS, AT.gas), near(ROWS.find((r) => r.kind === 'rock'), [0, 0, 3000]), { id: 'E:1,0:w3', kind: 'rogue', at: [0, 0, -3000], size: 150, legacy: true }];

// whether the scene's landing still makes the flight's own link when it's handed none (it does
// till the flight is removed, and with it gone `undefined` is no link, as `null` is)
const FLOWN = /createFlightLink/.test(readFileSync(new URL('./sceneLanding.js', import.meta.url), 'utf8'));

const fakeShow = () => ({ group: new THREE.Group(), start: vi.fn(), stop: vi.fn(), update: vi.fn(), dispose: vi.fn() });

// the scene round the landing: a map turned by a drag, a camera in it, a clock the test moves,
// the near things the expanse lends, and the landing's every word to the scene kept
const world = ({ link, things = () => LENT } = {}) => {
  const clock = { now: 0 };
  const events = [];
  const shows = [];
  const state = { ship: { ...spawn(null), x: 0, y: 0, z: 0 } };
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  map.rotation.y = 0.4;
  scene.add(map);
  const camera = new THREE.PerspectiveCamera(56, 1.6, 0.06, 45000);
  camera.position.set(1500, 60, 300);
  scene.add(camera);
  scene.updateMatrixWorld(true);
  const d = { state, map, camera, workers: null, tier: 'mid', link, things, ship: () => state.ship, setShip: (s) => (state.ship = s), clock: () => clock.now, makeShow: () => shows[shows.push(fakeShow()) - 1], emit: vi.fn((e) => events.push(e)), note: vi.fn(), begin: vi.fn(), end: vi.fn(), crash: vi.fn(), dropAuto: vi.fn() };
  const landing = createSceneLanding(d);
  return { d, landing, clock, shows, said: () => d.note.mock.calls.map((c) => c[0]), of: (what) => events.filter((e) => e.type === 'land' && e.what === what) };
};
// a cruising ship just inside a ball's air on its −x side, flying at its middle (so sinking)
const inAir = (at, r) => ({ ...spawn(null), x: at[0] - 0.99 * airTop({ r }), y: at[1], z: at[2], heading: headingTo(1, 0), speed: SHIP.cruise });
const apart = (s, at) => Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]);
const LINKS = [
  ['the flight’s own link', undefined],
  ['no flight', null],
];

describe('the scene’s landings: rogue worlds', () => {
  it('are found by the lattice’s rows, the rocky and the gas', () => {
    expect(ROCK).toBeTruthy();
    expect(GAS).toBeTruthy();
    expect(rogueContext({ row: ROCK }).type).toBe('rock');
    expect(GIANT).toContain(rogueContext({ row: GAS }).type);
    expect(grounded(rogueContext({ row: ROCK }))).toBe(true);
    expect(grounded(rogueContext({ row: GAS }))).toBe(false);
  });

  it.each(LINKS)('dives into a rocky rogue, and plunges into a gas one to its crash (%s)', (_, link) => {
    const dives = link === undefined && FLOWN;
    // the rocky one: down onto its own sphere, of its size, round where it is
    const w = world({ link });
    const held = w.d.state.ship;
    const s0 = inAir(AT.rock, ROCK.size);
    expect(w.landing.air(s0)).toBe(dives);
    if (dives) {
      expect(w.d.begin).toHaveBeenCalledTimes(1);
      expect(w.d.begin).toHaveBeenCalledWith(ROCK.id);
      expect(w.landing.diving()).toBe(ROCK.id);
      const e = entering(s0, [{ id: ROCK.id, at: AT.rock, r: ROCK.size }]);
      const track = velocityOf(s0);
      const spot = diveSpot({ n: e.n, track, speed: e.speed, R: ROCK.size });
      const path = divePath({ nE: e.n, hE: e.h, nS: spot.n, R: ROCK.size, track });
      for (let i = 1; i <= 30; i++) {
        w.clock.now = i * 0.1;
        expect(w.landing.ride(0.05, i)).toBe(true);
        const s = w.d.state.ship;
        expect(apart(s, AT.rock)).toBeGreaterThanOrEqual(ROCK.size * (1 + DIVE.hover) - 1e-6);
        const p = path.at(w.clock.now).p;
        expect(apart(s, [AT.rock[0] + p[0], AT.rock[1] + p[1], AT.rock[2] + p[2]])).toBeLessThan(1e-9);
      }
      // (behind the cloud, the route to its ground: its own id, the spot named, its row in the state)
      const [hand] = w.of('hand');
      expect(w.of('hand')).toHaveLength(1);
      expect(hand.id).toBe(ROCK.id);
      expect(hand.to.slice(hand.to.lastIndexOf('/') + 1)).toMatch(new RegExp(`^${ROCK.id.toLowerCase()}\\?at=-?\\d+\\.\\d{4},-?\\d+\\.\\d{4},-?\\d+\\.\\d{4}$`));
      expect(hand.state.row).toMatchObject({ id: ROCK.id.toLowerCase(), name: ROCK.name, type: 'rock', radius: ROCK.size, rogue: true });
      expect(hand.colour).toMatch(/^#[0-9a-f]{6}$/);
    } else {
      expect(w.d.begin).not.toHaveBeenCalled();
      expect(w.d.state.ship).toBe(held);
      expect(w.said()).toEqual([]);
    }

    // the gas one: the giants' line, and down into its clouds to its crash, with the flight or without it
    const g = world({ link });
    expect(g.landing.air(inAir(AT.gas, GAS.size))).toBe(true);
    expect(g.d.begin).toHaveBeenCalledWith(GAS.id);
    expect(g.said()).toEqual([LAND_WORDS.gas(GAS.name)]);
    expect(g.landing.debug.state()).toMatchObject({ diving: true, id: GAS.id, how: 'crush' });
    for (let t = 0.05; t <= CRUSH.T + 0.2 && g.landing.diving(); t += 0.05) {
      g.clock.now = t;
      g.landing.ride(0.05, t);
    }
    expect(g.of('crash')).toEqual([{ type: 'land', what: 'crash', id: GAS.id, why: 'gas' }]);
    expect(g.d.crash).toHaveBeenCalledTimes(1);
    expect(g.d.crash.mock.calls[0][0]).toMatchObject({ id: GAS.id, ball: { at: AT.gas, r: GAS.size } });
    expect(apart(g.d.state.ship, AT.gas)).toBeCloseTo(GAS.size, 6);
    expect(g.landing.debug.state()).toMatchObject({ diving: false, crushed: GAS.id });
    // (a rogue the expanse only lends: a giant by its type, with no surface of its own to give, and no look:
    // it goes down into the clouds it wears from orbit, the deck its plunge came down through; with no
    // flight to say what those are, the crash's own colours, as the deck is the plunge's own)
    const deck = g.shows[0].start.mock.calls[0][0].cloud;
    const clouds = link === null || (link === undefined && !FLOWN) ? null : deck;
    expect(g.landing.crashOf(GAS.id)).toEqual({ giant: true, colour: clouds, surface: null });
    expect(g.landing.crashOf(ROCK.id)).toEqual({ giant: false, colour: null, surface: null });
  });

  it.each(LINKS)('ignores lattice rocks and incomplete legacy entries (%s)', (_, link) => {
    const w = world({ link });
    const held = w.d.state.ship;
    for (const t of LENT.slice(2)) {
      expect(w.landing.air(inAir(t.at, t.size)), t.id).toBe(false);
      expect(w.d.state.ship).toBe(held);
    }
    expect(w.d.begin).not.toHaveBeenCalled();
    expect(w.said()).toEqual([]);
  });

  it('can find and enter a legacy rogue before its near body finishes loading', () => {
    if (!FLOWN) return;
    const wonder = fullSector(UNIVERSE, 2, 0, 0, { things: false }).wonders[0];
    const { id, kind, at } = wonder;
    const size = wonder.size * WONDER_DRAWN.rogue;
    const w = world({ things: () => [{ id, kind, at, size, legacy: true, wonder }] });
    expect(w.landing.debug.nearest('rogue')).toBe(id);
    expect(w.landing.debug.ball(id)).toEqual({ id, at, r: size });
    expect(w.landing.air(inAir(at, size))).toBe(true);
    for (let i = 1; i <= 30; i++) {
      w.clock.now = i * 0.1;
      w.landing.ride(0.05, i);
    }
    expect(w.of('hand')[0].state.row).toMatchObject({ id: id.toLowerCase(), name: wonder.name, seed: String(wonder.seed), radius: size, type: rogueContext({ wonder }).type, rogue: true });
  });

  it('rides on where it last was once the expanse lends it no more', () => {
    if (!FLOWN) return;
    let lent = LENT;
    const w = world({ things: () => lent });
    w.landing.air(inAir(AT.rock, ROCK.size));
    w.clock.now = 0.5;
    w.landing.ride(0.05, 1);
    lent = [];
    for (let i = 6; i <= 30; i++) {
      w.clock.now = i * 0.1;
      expect(w.landing.ride(0.05, i)).toBe(true);
      expect(apart(w.d.state.ship, AT.rock)).toBeGreaterThanOrEqual(ROCK.size * (1 + DIVE.hover) - 1e-6);
    }
    expect(w.of('hand')).toHaveLength(1);
  });

  it.each(LINKS)('names the nearest rocky rogue, and puts the ship outside its air, for a script (%s)', (_, link) => {
    const w = world({ link });
    w.d.state.ship = { ...w.d.state.ship, x: -1500, y: 0, z: 0 };
    const flown = link === undefined && FLOWN;
    // (the nearer is the gas one: never a rogue that won't land)
    expect(w.landing.debug.nearest('rogue')).toBe(flown ? ROCK.id : null);
    expect(w.landing.debug.ball(ROCK.id)).toEqual({ id: ROCK.id, at: AT.rock, r: ROCK.size });
    expect(w.landing.debug.diveAt(ROCK.id)).toBe(true);
    const s = w.d.state.ship;
    expect(apart(s, AT.rock)).toBeCloseTo(airTop({ r: ROCK.size }) + 0.6, 9);
    expect(s.heading).toBeCloseTo(headingTo(AT.rock[0] - s.x, AT.rock[2] - s.z), 9);
    // (a rogue the expanse doesn't lend can't be dived at)
    expect(world({ link, things: () => [] }).landing.debug.diveAt(ROCK.id)).toBe(false);
  });

  // (the scene's wiring, read from its source as the rest of the landing's is)
  it('is handed the near things the expanse drew, in the scene', () => {
    const scene = readFileSync(new URL('../scene.js', import.meta.url), 'utf8');
    const made = scene.split('\n').filter((line) => line.includes('= createSceneLanding({'));
    expect(made).toHaveLength(1);
    expect(made[0]).toMatch(/[{,] things: \(\) => expanse\.things\(\),/);
  });
});
