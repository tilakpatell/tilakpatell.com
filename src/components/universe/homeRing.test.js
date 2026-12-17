import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOME_BAND, CORONA, EARTH, HOME_AT, HOME_OUT, HOME_RADIUS, LAID, MOON, PARK_NEAR, REACH, RING, RING_CLEAR, RING_LEAST, RING_OUT, SKY_MOST, SUN } from './layout';
import { EARTH_R, orbitOf } from '../../lib/space/milkyway';
import { HOME_SPREAD, SUN_SCALE } from './scale';
import { hotEdge } from './starHeat';
import { PARK_GAP, SHIP, parkAt } from './ship';
import { BAY, GAP, HULL, bayAt, dropOf, mouthAt, ownBay } from './places/homeBays';
import { HOME_BODY, HOME_GROWTH, STAND_OFF } from '../../data/stationSizes';
import { MAP_METRE } from '../../data/hulls';
import { byId } from './universes';
import { yearAt } from '../../lib/space/year';
import { FULL, KEY, STARS, lightAt, shareOf } from './lighting';
import { STATION_REAL } from './farStars';
import { cover, overviewPose } from './flight';

// The stations' ring out of the sun's glow (2026-12-12), every rule proofs/Proofs/HomeRing.lean
// proves held on the real constants.
const STATIONS = Object.keys(LAID).filter((id) => byId(id).kind === 'core');
const reach = Math.max(...STATIONS.map((id) => REACH[id]));
// (the ring's middle is home, where Earth is: the Sun is an orbit off, layout.js)
const flat = (a, b = HOME_AT) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const fade = RING_CLEAR; // what the ring is laid clear of (242: once the old home sun's glow, now all Earth reaches and half again)

// (how wide a ball of radius r is from d off)
const wide = (r, d) => 2 * Math.asin(Math.min(1, r / d));
// (where a ship parks at each home station, from every side)
const PARKS = STATIONS.flatMap((id) => Array.from({ length: 12 }, (_, i) => [id, parkAt(id, [Math.cos(i / 2) * 9000, Math.sin(i / 2) * 9000])]));

describe('the stations’ ring, laid by the sky’s rule (layout.js’s RING, SKY_MOST)', () => {
  it('is the least ring, to the ten above, from which no body of the sky is wider than 10° to a parked ship (sky_far, ring_numbers)', () => {
    expect(SKY_MOST).toBeCloseTo((10 * Math.PI) / 180, 12);
    expect(PARK_NEAR).toBe(PARK_GAP.near);
    expect(RING_LEAST.moon).toBeCloseTo(MOON.out + MOON.r / Math.sin(SKY_MOST / 2) + reach + PARK_NEAR, 9);
    expect(RING_LEAST.earth).toBeCloseTo(EARTH_R / Math.sin(SKY_MOST / 2) + reach + PARK_NEAR, 9);
    expect(RING_LEAST.moon).toBeCloseTo(1596.5, 1);
    expect(RING).toBe(Math.ceil(Math.max(RING_LEAST.moon, RING_LEAST.earth) / 10) * 10);
    expect(RING).toBe(1600);
    expect(RING_OUT).toBeCloseTo(RING / 110, 12);
    expect(LAID[EARTH]).toEqual([...HOME_AT]);
    for (const id of STATIONS) expect(flat(LAID[id]), id).toBeCloseTo(RING, 6);
    // (sun.js's corona and its node twin fade from `uReach * fade`, their reach CORONA's)
    expect(readFileSync(new URL('./sun.js', import.meta.url), 'utf8')).toContain(`smoothstep(uReach * ${CORONA.fade}, uReach, r)`);
    expect(readFileSync(new URL('./sunNodes.js', import.meta.url), 'utf8')).toContain(`smoothstep(u.uReach.mul(${CORONA.fade}), u.uReach, r)`);
  });

  it('parks every ship within the rule’s reach and a park of its station, where Earth and the Moon at its nearest are each 10° wide or less', () => {
    for (const [id, p] of PARKS) {
      const at = [p.x, p.y, p.z];
      expect(Math.hypot(...LAID[id].map((v, i) => v - at[i])), id).toBeLessThanOrEqual(REACH[id] + PARK_NEAR);
      expect(wide(EARTH_R, Math.hypot(...at)), id).toBeLessThanOrEqual(SKY_MOST);
      // (the Moon goes round Earth `out` off: at its nearest it is no nearer than |p| − out)
      expect(wide(MOON.r, Math.hypot(...at) - MOON.out), id).toBeLessThanOrEqual(SKY_MOST);
    }
  });

  it('keeps every station’s reach and a ship parked off it past the room round Earth and the Moon’s whole orbit, and an orbit from the Sun’s hot zone (ring_clear, moon_inside, ring_numbers)', () => {
    expect(fade).toBeCloseTo(242, 9);
    // past all Earth reaches (its air and where a ship is at it) by half again, and the Moon's orbit, its body and all,
    // inside the ring less a station's reach and a park
    expect(fade).toBeGreaterThan(REACH[EARTH] * 1.45);
    expect(RING - reach - PARK_GAP.near).toBeGreaterThanOrEqual(fade);
    expect(MOON.out + MOON.r).toBeLessThan(RING - reach - PARK_GAP.near);
    // (the bounds ring_numbers is proved under: Earth's reach 163 and less, its radius 86, the Moon 1,006.7 out and
    // less and 39.44 across its radius and less, the Sun's radius 1,440 and less, the biggest reach 133.4 and less)
    expect(REACH[EARTH]).toBeLessThanOrEqual(163);
    expect(EARTH_R).toBe(86);
    expect(MOON.out).toBeLessThanOrEqual(1006.7);
    expect(MOON.r).toBeLessThanOrEqual(39.44);
    expect(SUN.r).toBeLessThanOrEqual(1440);
    expect(reach).toBeCloseTo(36.96 * HOME_GROWTH, 9);
    expect(reach).toBeLessThanOrEqual(133.4);
    expect(Math.sin(SKY_MOST / 2)).toBeGreaterThanOrEqual(0.08715);
    // and the Sun's hot zone is an orbit away
    expect(orbitOf(1) - RING - reach - hotEdge(SUN.r)).toBeGreaterThan(100000);
    for (const id of STATIONS) {
      // the station's whole reach, its landing bay and where the autopilot parks off it from the sun's side
      expect(flat(LAID[id]) - REACH[id], id).toBeGreaterThan(fade);
      expect(Math.hypot(...bayAt(LAID[id], byId(id).size)), id).toBeGreaterThan(fade);
      const p = parkAt(id, [0, 0]);
      expect(Math.hypot(p.x, p.y, p.z), id).toBeGreaterThan(fade);
    }
  });

  it('keeps the belt’s band outside the ring by a station’s reach again, as far past it in the stations’ widths (belt_clear)', () => {
    expect(HOME_BAND.inner - (RING + reach)).toBeGreaterThan(reach);
    // (it stood 130 of the home system's units out by HOME_OUT, 97 past the old ring of 286: as far past the ring
    // in the stations' widths, HOME_GROWTH times it)
    expect(HOME_BAND.inner).toBeCloseTo(RING + (130 * HOME_SPREAD * SUN_SCALE * HOME_OUT - 286) * HOME_GROWTH, 9);
    expect(HOME_RADIUS).toBeCloseTo(RING + (230 * HOME_SPREAD * SUN_SCALE * HOME_OUT - 286) * HOME_GROWTH, 9);
    expect(HOME_OUT).toBeCloseTo(39 / 28, 12);
    expect(HOME_SPREAD).toBeGreaterThan(1.44);
    // (scene.js sows HOME_OUT² more over a band HOME_OUT times as wide: the same rocks a unit of it)
    expect(HOME_BAND.height).toBeLessThan(SHIP.ceiling);
    expect(HOME_BAND.outer).toBeLessThan(HOME_RADIUS);
  });

  it('spaces the six so no two reach each other, nor sit in each other’s Hill spheres (chord_six, spaced, hill_light)', () => {
    expect(2 * RING * Math.sin(Math.PI / 6)).toBeCloseTo(RING, 9);
    expect(RING).toBeGreaterThan(2 * reach);
    const ring = STATIONS.map((id) => LAID[id]).sort((a, b) => Math.atan2(a[2], a[0]) - Math.atan2(b[2], b[0]));
    ring.forEach((at, i) => {
      const next = ring[(i + 1) % ring.length];
      expect(Math.hypot(at[0] - next[0], at[1] - next[1], at[2] - next[2])).toBeGreaterThan(2 * reach);
    });
    // a Hill sphere, a · ∛(m / 3M): each station's, and two of them under the chord. A station is hollow, its density
    // a tenth of Earth's at most (a ship's hull and its rooms of air: the ISS is 420 t in 916 m³ of room, under a
    // tenth of Earth's 5.5 t a m³), so m / M ≤ (s / r)³ / 10, and two are apart while 2s < 3r (hill_light)
    for (const id of STATIONS) {
      const s = byId(id).size;
      expect(2 * s).toBeLessThan(3 * EARTH_R);
      expect(2 * RING * Math.cbrt((s / EARTH_R) ** 3 / 10 / 3)).toBeLessThan(RING);
    }
  });

  it('turns the ring by Kepler’s 3/2: HOME_OUT^1.5 as long a year, slower round (ring_year, ring_slower)', () => {
    const was = RING / HOME_OUT;
    expect(yearAt(RING) / yearAt(was)).toBeCloseTo(HOME_OUT ** 1.5, 9);
    expect((2 * Math.PI * RING) / yearAt(RING)).toBeLessThan((2 * Math.PI * was) / yearAt(was));
    expect(((2 * Math.PI * RING) / yearAt(RING)) * Math.sqrt(HOME_OUT)).toBeCloseTo((2 * Math.PI * was) / yearAt(was), 9);
  });

  it('lights the stations by the Sun’s key alone, whole at every one of them and out past the belt (lit_kept: lighting.js’s FULL.sun)', () => {
    // (rewritten 2026-12-16: a point light at the Sun, whole through its system, stood beside the key and lit every
    // shadow the key cast; the Sun is one light now, the key, and the ring is in all of it)
    const sun = STARS.find((s) => s.id === 'sun');
    const d = (at) => Math.hypot(at[0] - SUN.at[0], at[1] - SUN.at[1], at[2] - SUN.at[2]);
    expect(d(HOME_AT)).toBeCloseTo(orbitOf(1), 6);
    for (const id of STATIONS) expect(shareOf(sun, LAID[id]), id).toBe(1);
    expect(lightAt(LAID[STATIONS[0]]).key).toMatchObject({ id: 'sun', strength: KEY });
    // whole to the belt's far edge, and reaching the whole system, out to the heliopause
    expect(FULL.sun).toBeGreaterThan(d(HOME_AT) + HOME_BAND.outer);
    expect(sun.reach).toBeCloseTo(orbitOf(120), 6);
  });

  it('keeps the stations drawn from the overview that frames the wider system (farStars.js’s STATION_REAL)', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 1366], [844, 390]]) {
      const pose = overviewPose({ w, h }, cover({ w, h, top: 76 }));
      // (the camera, `dist` from the sun, and every station within STATION_REAL of it, the far side's too)
      expect(pose.dist + RING + reach, `${w}×${h}`).toBeLessThan(STATION_REAL);
    }
  });
});

describe('a ship parked at a home station (ship.js’s homeParkAt)', () => {
  const flatFrom = (c, q) => Math.hypot(q[0] - c[0], q[2] - c[2]);
  const mouthOfPark = (id, p) => mouthAt(LAID[id], byId(id).size, p.heading, ownBay(id), id); // (the mouth faces back along the nose)
  it('stands 800 m from the mouth and 800 m out past the body’s side, level with the mouth, nose straight in at it', () => {
    for (const [id, p] of PARKS) {
      const u = byId(id);
      const mouth = mouthOfPark(id, p);
      const clear = STAND_OFF.metres * MAP_METRE;
      const at = [p.x, p.y, p.z];
      const toMouth = mouth.at.map((v, i) => v - at[i]);
      const d = Math.hypot(...toMouth);
      expect(d, id).toBeGreaterThanOrEqual(clear - 1e-9);
      expect(flatFrom(LAID[id], at), id).toBeGreaterThanOrEqual(HOME_BODY[id].r * u.size + clear - 1e-9);
      expect(p.y, id).toBeCloseTo(mouth.at[1], 9);
      const nose = [-Math.sin(p.heading), 0, -Math.cos(p.heading)];
      expect((nose[0] * toMouth[0] + nose[2] * toMouth[2]) / d, id).toBeGreaterThan(1 - 1e-9);
      // no nearer than it must be: one of the two is just met
      expect(Math.min(d - clear, flatFrom(LAID[id], at) - HOME_BODY[id].r * u.size - clear), id).toBeLessThan(1e-6);
    }
  });
  it('hangs the bay at the body’s foot, its roof GAP under it (homeBays.js’s dropOf)', () => {
    for (const id of STATIONS) {
      const s = byId(id).size;
      expect(dropOf(id), id).toBeCloseTo(HOME_BODY[id].foot + GAP + HULL.high - BAY.low, 12);
      // (the bay's roof GAP under the foot)
      expect(bayAt(LAID[id], s, id)[1] + (HULL.high - BAY.low) * s, id).toBeCloseTo(LAID[id][1] - (HOME_BODY[id].foot + GAP) * s, 9);
      // (it hung 3.3 to 3.8 km down a mast of BAY.drop of the size before: under 1.6 of the size now, all six)
      expect(dropOf(id), id).toBeLessThan(BAY.drop);
    }
  });
});
