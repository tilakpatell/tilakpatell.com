import { afterEach, describe, expect, it } from 'vitest';
import { RIDES_WITH, claimWorlds, ride, setWorldsTime, unride, showWorldsAt, worldMoved, worldNow, worldsLaid, worldsTime } from './worldsNow';
import { BODIES, LAID, POSITIONS } from './layout';
import { MOVERS, ringAt, systemOf, worldAt } from './systems';
import { DEEP_SOLIDS, PLACES, WONDERS, binaryAt, planetAt } from './deep';
import { GOALS, PLANETS, SOLIDS } from './ship';
import { destinationById, parkFor } from './nav';
import { worldPark } from './trips';
import { SOLAR_BODIES, SOLAR_LAID, solarAt } from './solarSystem';

// a law of the test's own: the ring every world with a star would go round, whether or not it is flown
const ROUND = { at: ringAt, ids: ['marvel', 'office'] };
const T = 1_800_000_123;

afterEach(() => worldsLaid());

describe('where the hand-made worlds are now', () => {
  it('leaves every world where it was laid until a time is set', () => {
    expect(worldsTime()).toBe(0);
    for (const id of BODIES) expect(POSITIONS[id], id).toEqual([...LAID[id]]);
  });

  it('moves solar destinations, collision surfaces and the trip’s park together on the shared clock', () => {
    const t = T + 0.125;
    setWorldsTime(t);
    const then = SOLAR_BODIES.map((p) => [...p.at]);
    const stops = SOLAR_BODIES.map((p) => parkFor(p.id, [0, 0]));
    setWorldsTime(t + 3600);
    for (const [i, body] of SOLAR_BODIES.entries()) {
      const { id, at } = body;
      expect(body.epoch).toBe(t + 3600);
      expect(at).toEqual(solarAt(id, t + 3600));
      expect(at).not.toEqual(then[i]);
      expect(GOALS[id].at).toBe(at);
      expect(SOLIDS.find((s) => s.id === id).at).toBe(at);
      expect(destinationById(id).at).toBe(at);
      expect(worldMoved(id, t, t + 3600)).toEqual(at.map((v, j) => v - then[i][j]));
      const stop = worldPark(id, { park: stops[i], t }, t + 3600);
      for (const [j, key] of ['x', 'y', 'z'].entries()) expect(stop[key] - at[j]).toBeCloseTo(stops[i][key] - then[i][j], 6);
    }
    worldsLaid();
    for (const { id, at } of SOLAR_BODIES) expect(at).toEqual(SOLAR_LAID[id]);
  });

  it('moves a world in its own array, so whatever holds its place holds where it is now', () => {
    const held = POSITIONS.marvel;
    const solid = SOLIDS.find((o) => o.id === 'marvel');
    const place = PLACES.find((p) => p.id === 'marvel');
    expect(setWorldsTime(T, ROUND)).toBe(T);
    expect(worldsTime()).toBe(T);
    const at = ringAt('marvel', T);
    expect(Math.hypot(at[0] - LAID.marvel[0], at[2] - LAID.marvel[2])).toBeGreaterThan(100);
    expect(POSITIONS.marvel).toBe(held);
    expect(held).toEqual(at);
    expect(worldNow('marvel')).toBe(held);
    // the ship's solids, its parks and the autopilot's goal, deep.js's places and the nav map's destination
    expect(solid.at).toEqual(at);
    expect(PLANETS.find((p) => p.id === 'marvel').at).toEqual(at);
    expect(GOALS.marvel.at).toEqual(at);
    expect(place.at).toEqual(at);
    expect(destinationById('marvel').at).toEqual(at);
    // and a world not named stays put
    expect(POSITIONS.invincible).toEqual([...LAID.invincible]);
    expect(worldNow('nowhere')).toBeNull();
  });

  it('carries what rides with a world as far as the world goes, and no further for the hundredth step', () => {
    const ramp = ride('marvel', [LAID.marvel[0] + 160, LAID.marvel[1], LAID.marvel[2] - 20]);
    expect(ride('nowhere', [1, 2, 3])).toEqual([1, 2, 3]);
    for (let i = 1; i <= 100; i++) setWorldsTime(T + i * 977, ROUND);
    const at = ringAt('marvel', T + 100 * 977);
    expect(ramp[0]).toBeCloseTo(at[0] + 160, 9);
    expect(ramp[1]).toBeCloseTo(at[1], 9);
    expect(ramp[2]).toBeCloseTo(at[2] - 20, 9);
    worldsLaid();
    expect(ramp).toEqual([LAID.marvel[0] + 160, LAID.marvel[1], LAID.marvel[2] - 20]);
    // and one let go is carried no more
    unride(ramp);
    setWorldsTime(T, ROUND);
    expect(ramp).toEqual([LAID.marvel[0] + 160, LAID.marvel[1], LAID.marvel[2] - 20]);
    worldsLaid();
    expect(worldsTime()).toBe(0);
  });

  it('turns a rider that asks to go round with its world: as far from the star as it was laid, on the same side of the world', () => {
    const { centre, r } = systemOf('office').ring;
    // laid between the world and its star, a quarter of the way in
    const laid = [LAID.office[0] + (centre[0] - LAID.office[0]) * 0.25, LAID.office[1] - 30, LAID.office[2] + (centre[2] - LAID.office[2]) * 0.25];
    const line = ride('office', [...laid], { turn: true });
    const plain = ride('office', [...laid]);
    const out = (p) => Math.hypot(p[0] - centre[0], p[2] - centre[2]);
    for (const t of [T, T + 40000, T + 90000]) {
      setWorldsTime(t, ROUND);
      const w = POSITIONS.office;
      expect(out(line)).toBeCloseTo(0.75 * r, 6);
      expect(line[1]).toBeCloseTo(w[1] - 30, 9);
      // still on the line from the world to its star
      expect((line[0] - w[0]) * (centre[2] - w[2]) - (line[2] - w[2]) * (centre[0] - w[0])).toBeCloseTo(0, 3);
      expect(Math.hypot(line[0] - w[0], line[2] - w[2])).toBeCloseTo(0.25 * r, 6);
    }
    // (the plain one kept its direction on the map instead, so it is no longer between them)
    expect(Math.abs(out(plain) - 0.75 * r)).toBeGreaterThan(100);
    // one taken up while the world is part of the way round is turned from there
    const mid = [POSITIONS.office[0] + (centre[0] - POSITIONS.office[0]) * 0.5, POSITIONS.office[1], POSITIONS.office[2] + (centre[2] - POSITIONS.office[2]) * 0.5];
    const late = ride('office', [...mid], { turn: true });
    setWorldsTime(T + 150000, ROUND);
    expect(out(late)).toBeCloseTo(0.5 * r, 6);
    worldsLaid();
    line.forEach((v, k) => expect(v).toBeCloseTo(laid[k], 6));
  });

  it('says how far a world goes between two times, and steps the worlds that go round by default', () => {
    const d = worldMoved('marvel', T, T + 60);
    const a = worldAt('marvel', T);
    const b = worldAt('marvel', T + 60);
    expect(d).toEqual([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    expect(worldMoved('nowhere', 0, 9)).toEqual([0, 0, 0]);
    setWorldsTime(T);
    for (const id of BODIES) expect(POSITIONS[id], id).toEqual(worldAt(id, T));
    for (const id of MOVERS) expect(worldNow(id), id).not.toEqual([...systemOf(id).at]);
  });

  it('moves a wonder that is a world in its own `at`: what holds it, its solid, its goal and its place, holds where it is now', () => {
    for (const id of ['aurelia', 'glacia', 'wanderer']) {
      const w = WONDERS.find((x) => x.id === id);
      const held = w.at;
      const solid = DEEP_SOLIDS.find((o) => o.id === id);
      expect(MOVERS, id).toContain(id);
      expect(worldNow(id), id).toBe(held);
      expect(solid.at, id).toBe(held);
      setWorldsTime(T);
      const at = worldAt(id, T);
      expect(held, id).toEqual(at);
      expect(Math.hypot(at[0] - systemOf(id).at[0], at[2] - systemOf(id).at[2]), id).toBeGreaterThan(100);
      expect(GOALS[id].at, id).toEqual(at);
      expect(PLACES.find((p) => p.id === id).at, id).toEqual(at);
      // (its row keeps where it was laid)
      expect(systemOf(id).at, id).not.toEqual(at);
      worldsLaid();
      expect(held, id).toEqual([...systemOf(id).at]);
    }
  });

  it('takes the portal into the Curve round with Rick and Morty’s world, on its side, and whatever rides with the portal too', () => {
    expect(RIDES_WITH).toEqual({ rmportal: 'rickmorty' });
    const portal = WONDERS.find((w) => w.id === 'rmportal');
    const off = portal.at.map((v, k) => v - LAID.rickmorty[k]);
    const near = [portal.at[0] + 5, portal.at[1], portal.at[2]];
    ride('rmportal', near);
    setWorldsTime(T);
    const world = worldAt('rickmorty', T);
    expect(Math.hypot(world[0] - LAID.rickmorty[0], world[2] - LAID.rickmorty[2])).toBeGreaterThan(100);
    portal.at.forEach((v, k) => expect(v).toBeCloseTo(world[k] + off[k], 6));
    near.forEach((v, k) => expect(v).toBeCloseTo(portal.at[k] + (k === 0 ? 5 : 0), 6));
    unride(near);
    worldsLaid();
    portal.at.forEach((v, k) => expect(v).toBeCloseTo(LAID.rickmorty[k] + off[k], 6));
  });

  it('lets a page that only draws the worlds set the clock, but not while a scene has it', () => {
    expect(showWorldsAt(T)).toBe(true);
    expect(worldsTime()).toBe(T);
    const release = claimWorlds();
    expect(showWorldsAt(T + 5)).toBe(false);
    expect(worldsTime()).toBe(T);
    release();
    release(); // (twice is once)
    expect(showWorldsAt(T + 5)).toBe(true);
    expect(worldsTime()).toBe(T + 5);
  });
});

describe('the deep stars’ planets and the Twins, on the worlds’ clock', () => {
  it('go where the clock has them wherever it is set, and back', () => {
    const sun = WONDERS.find((w) => w.kind === 'star' && w.planets.length);
    const one = DEEP_SOLIDS.find((o) => o.id === `${sun.id}-1`);
    const tw = WONDERS.find((w) => w.kind === 'binary');
    const a = DEEP_SOLIDS.find((o) => o.id === tw.id);
    const t = 1_800_000_000 + 4321.5;
    setWorldsTime(t);
    planetAt(sun, sun.planets[0], t).forEach((v, i) => expect(one.at[i]).toBeCloseTo(v, 6));
    binaryAt(tw, t).a.forEach((v, i) => expect(a.at[i]).toBeCloseTo(v, 6));
    setWorldsTime(0);
    planetAt(sun, sun.planets[0], 0).forEach((v, i) => expect(one.at[i]).toBeCloseTo(v, 6));
  });
});
