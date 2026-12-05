import { describe, expect, it } from 'vitest';
import { ANCHORS_A, STATION_EYE, boatsAt, moonFor, routeOf, shotFor } from './shots';
import { BEATS } from '../../rules/arrival';
import { STEPS, rearOnStair } from './sets';

const route = routeOf(ANCHORS_A.route);
const sets = { station: [0, 0, 3000], steps: [0, -1000, 0], hall: [0, -2000, 0] };

describe('the arrival’s camera', () => {
  it('lays the boats’ way from the jetty to the boathouse, about half a kilometre, smooth', () => {
    expect(route.length).toBeGreaterThan(420);
    expect(route.length).toBeLessThan(560);
    const a = route.at(0);
    const b = route.at(route.length);
    expect([a.x, a.z]).toEqual(ANCHORS_A.route[0]);
    expect(Math.hypot(b.x - ANCHORS_A.route.at(-1)[0], b.z - ANCHORS_A.route.at(-1)[1])).toBeLessThan(1e-6);
    // (no kinks: the heading never turns more than a few degrees a metre)
    let last = route.at(0);
    for (let m = 1; m < route.length; m += 1) {
      const p = route.at(m);
      expect(Math.acos(Math.min(1, p.tx * last.tx + p.tz * last.tz))).toBeLessThan(0.08);
      last = p;
    }
  });

  it('frames every beat of the clock, the camera somewhere, looking somewhere else', () => {
    for (const b of BEATS)
      for (const k of [0, 0.5, 1]) {
        const s = shotFor(b.id, k, { route, sets });
        expect(s.at.every(Number.isFinite), `${b.id} ${k}`).toBe(true);
        expect(s.look.every(Number.isFinite), `${b.id} ${k}`).toBe(true);
        expect(Math.hypot(s.at[0] - s.look[0], s.at[1] - s.look[1], s.at[2] - s.look[2])).toBeGreaterThan(0.5);
        expect(s.fov).toBeGreaterThan(30);
        expect(s.fov).toBeLessThan(70);
      }
  });

  it('walks the path down the world’s own bank, wherever its shore is, looking out to its castle', () => {
    // (a shore somewhere else than the first lane’s: the path follows it)
    const anchors = { ...ANCHORS_A, shore: { jetty: [38, 446], bank: [46, 470] }, middle: [-10, 96, -30] };
    const far = routeOf(ANCHORS_A.route);
    const a = shotFor('path', 0, { anchors, route: far, sets });
    const b = shotFor('path', 1, { anchors, route: far, sets });
    const toJetty = (s) => Math.hypot(s.at[0] - 38, s.at[2] - 446);
    expect(toJetty(a)).toBeLessThan(45);
    expect(toJetty(b)).toBeLessThan(toJetty(a));
    // (it ends looking at the castle: the look far off, toward the anchors’ middle, and up)
    expect(Math.hypot(b.look[0] - -10, b.look[2] - -30)).toBeLessThan(1);
    expect(b.look[1]).toBeGreaterThan(b.at[1]);
    // (and starts looking at the jetty)
    expect(Math.hypot(a.look[0] - 38, a.look[2] - 446)).toBeLessThan(1);
  });

  it('keeps the camera over the water on the lake, never in it', () => {
    for (const beat of ['pushoff', 'glide', 'castle', 'squid', 'cliff'])
      for (let k = 0; k <= 1; k += 0.1) expect(shotFor(beat, k, { route, sets }).at[1]).toBeGreaterThan(ANCHORS_A.water + 0.6);
  });

  it('moves the boats forward through the crossing, never back', () => {
    let last = -1;
    for (const beat of ['pushoff', 'glide', 'castle', 'squid', 'cliff'])
      for (let k = 0; k <= 1.0001; k += 0.05) {
        const m = boatsAt(beat, k);
        expect(m).toBeGreaterThanOrEqual(last);
        last = m;
      }
    expect(last).toBeLessThanOrEqual(route.length);
  });

  it('keeps the boats on a shorter lake’s way to the end of the crossing', () => {
    const short = routeOf([[38, 440], [34, 404], [26, 336], [14, 254], [0, 172], [-12, 112], [-20, 76]]);
    expect(short.length).toBeLessThan(route.length);
    let last = -1;
    for (const beat of ['pushoff', 'glide', 'castle', 'squid', 'cliff'])
      for (let k = 0; k <= 1.0001; k += 0.1) {
        const m = boatsAt(beat, k, short);
        expect(m).toBeGreaterThanOrEqual(last);
        last = m;
      }
    // (still short of the route’s end as the last beat closes, and still moving through it)
    expect(last).toBeLessThan(short.length);
    expect(boatsAt('cliff', 1, short)).toBeGreaterThan(boatsAt('cliff', 0, short) + 20);
    // the first lane’s own crossing is as it was
    expect(boatsAt('castle', 1, route)).toBeCloseTo(boatsAt('castle', 1), 6);
  });

  it('turns the look up to the castle as it comes up', () => {
    const a = shotFor('castle', 0, { route, sets });
    const b = shotFor('castle', 1, { route, sets });
    const pitch = (s) => Math.atan2(s.look[1] - s.at[1], Math.hypot(s.look[0] - s.at[0], s.look[2] - s.at[2]));
    expect(pitch(b)).toBeGreaterThan(pitch(a));
    // (and the castle is ahead: the look runs toward the crag)
    expect(b.look[2]).toBeLessThan(b.at[2]);
  });

  it('cuts instead of glides under reduced motion: one frame a beat', () => {
    for (const beat of ['station', 'castle', 'stair', 'hall']) expect(shotFor(beat, 0, { route, sets, reduced: true })).toEqual(shotFor(beat, 1, { route, sets, reduced: true }));
  });

  it('sets the moon a little over a tower’s top as seen from the boats', () => {
    const from = [40, 2, -200];
    const d = moonFor(from, ANCHORS_A.crown, 0.07);
    expect(Math.hypot(...d)).toBeCloseTo(1, 6);
    const to = ANCHORS_A.crown.map((v, i) => v - from[i]);
    const l = Math.hypot(...to);
    // (the same bearing, a little higher)
    expect(Math.atan2(d[0], d[2])).toBeCloseTo(Math.atan2(to[0], to[2]), 6);
    expect(Math.asin(d[1])).toBeCloseTo(Math.asin(to[1] / l) + 0.07, 6);
  });
});

describe('the stair’s shot', () => {
  const at = (id) => BEATS.find((b) => b.id === id).at;
  it('knows how long the first-years have climbed: the steps shown, then six seconds to the stair', () => {
    expect(at('stair') - at('boathouse')).toBe(STEPS.climb.before);
  });
  it('comes up behind the last of them, never into them', () => {
    const span = at('doors') - at('stair');
    for (let k = 0; k <= 1.0001; k += 0.02) {
      const z = shotFor('stair', k, { route, sets }).at[2] - sets.steps[2];
      expect(rearOnStair(k * span) - z).toBeGreaterThanOrEqual(2.4);
    }
  });
  it('still climbs a good way', () => {
    const z0 = shotFor('stair', 0, { route, sets }).at[2];
    const z1 = shotFor('stair', 1, { route, sets }).at[2];
    expect(z1 - z0).toBeGreaterThan(15);
  });
});

describe('the station’s shots, at a person’s eye on the platform', () => {
  const sets = { station: [0, 0, 0] };
  it('keeps the camera between a first-year’s and a grown-up’s eye, on the platform, looking along it', () => {
    for (const beat of ['station', 'hagrid', 'platform'])
      for (let k = 0; k <= 1; k += 0.25) {
        const s = shotFor(beat, k, { sets });
        expect(s.at[1], `${beat} ${k}`).toBeGreaterThanOrEqual(1.3);
        expect(s.at[1], `${beat} ${k}`).toBeLessThanOrEqual(1.9);
        // (on the platform, z 0.5 to 7, clear of its edge and its back)
        expect(s.at[2], `${beat} ${k}`).toBeGreaterThan(1);
        expect(s.at[2], `${beat} ${k}`).toBeLessThan(6.5);
      }
    expect(STATION_EYE).toBeCloseTo(1.62);
    // (the wide's lens long: the engine drawn large down the platform)
    expect(shotFor('station', 0, { sets }).fov).toBeLessThanOrEqual(40);
  });
});
