import { afterEach, describe, expect, it } from 'vitest';
import { claimWorlds, ride, setWorldsTime, unride, showWorldsAt, worldMoved, worldNow, worldsLaid, worldsTime } from './worldsNow';
import { BODIES, LAID, POSITIONS } from './layout';
import { MOVERS, ringAt, systemOf, worldAt } from './systems';
import { DEEP_SOLIDS, PLACES, WONDERS, binaryAt, planetAt } from './deep';
import { GOALS, PLANETS, SOLIDS } from './ship';
import { destinationById } from './nav';

// a law of the test's own: the ring every world with a star would go round, whether or not it is flown
const ROUND = { at: ringAt, ids: ['marvel', 'office'] };
const T = 1_800_000_123;

afterEach(() => worldsLaid());

describe('where the hand-made worlds are now', () => {
  it('leaves every world where it was laid until a time is set', () => {
    expect(worldsTime()).toBe(0);
    for (const id of BODIES) expect(POSITIONS[id], id).toEqual([...LAID[id]]);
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
    for (const id of MOVERS) expect(POSITIONS[id], id).not.toEqual([...LAID[id]]);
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
