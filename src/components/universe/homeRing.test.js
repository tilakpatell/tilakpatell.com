import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BELT, CORONA, EARTH, HOME_AT, HOME_OUT, HOME_RADIUS, LAID, MOON, REACH, RING, RING_CLEAR, RING_OUT, SUN } from './layout';
import { EARTH_R, orbitOf } from '../../lib/space/milkyway';
import { HOME_SPREAD, SUN_SCALE } from './scale';
import { hotEdge } from './starHeat';
import { PARK_GAP, SHIP, parkAt } from './ship';
import { bayAt } from './places/homeBays';
import { byId } from './universes';
import { yearAt } from '../../lib/space/year';
import { STATION_REAL } from './farStars';
import { cover, overviewPose } from './flight';

// The stations' ring out of the sun's glow (2026-12-12), every rule proofs/Proofs/HomeRing.lean
// proves held on the real constants.
const STATIONS = Object.keys(LAID).filter((id) => byId(id).kind === 'core');
const reach = Math.max(...STATIONS.map((id) => REACH[id]));
// (the ring's middle is home, where Earth is: the Sun is an orbit off, layout.js)
const flat = (a, b = HOME_AT) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const fade = RING_CLEAR; // what the ring is laid clear of (242: once the old home sun's glow, now all Earth reaches and half again)

describe('the stations’ ring, out of the sun’s glow (layout.js’s RING_OUT)', () => {
  it('is 3.3 of Earth’s radii out, round home, the corona’s fade read from the shader it is set by', () => {
    // (RING_OUT of the ring's old unit, the home sun's radius while it stood here, 110: the same 286)
    expect(RING_OUT).toBe(2.6);
    expect(RING / 110).toBeCloseTo(RING_OUT, 12);
    expect(RING / EARTH_R).toBeCloseTo(3.33, 2);
    expect(LAID[EARTH]).toEqual([...HOME_AT]);
    expect(RING).toBeCloseTo(286, 9);
    for (const id of STATIONS) expect(flat(LAID[id]), id).toBeCloseTo(RING, 6);
    // (sun.js's corona and its node twin fade from `uReach * fade`, their reach CORONA's)
    expect(readFileSync(new URL('./sun.js', import.meta.url), 'utf8')).toContain(`smoothstep(uReach * ${CORONA.fade}, uReach, r)`);
    expect(readFileSync(new URL('./sunNodes.js', import.meta.url), 'utf8')).toContain(`smoothstep(u.uReach.mul(${CORONA.fade}), u.uReach, r)`);
  });

  it('keeps every station’s reach and a ship parked off it past the glow’s fade, and so past the hot zone (ring_clear, ring_numbers)', () => {
    expect(fade).toBeCloseTo(242, 9);
    // past all Earth reaches (its air and where a ship is at it) by half again, and inside the Moon, its body and all
    expect(fade).toBeGreaterThan(REACH[EARTH] * 1.45);
    expect(RING - reach - PARK_GAP.near).toBeGreaterThanOrEqual(fade);
    expect(RING + reach + PARK_GAP.near).toBeLessThan(MOON.out - MOON.r - 100);
    // and the Sun's hot zone is an orbit away
    expect(orbitOf(1) - RING - reach - hotEdge(SUN.r)).toBeGreaterThan(100000);
    // (the rule's least ring is 2.57 of the ring's unit: 2.6 the next tenth)
    expect((fade + reach + PARK_GAP.near) / 110).toBeCloseTo(2.572, 3);
    for (const id of STATIONS) {
      // the station's whole reach, its landing bay and where the autopilot parks off it from the sun's side
      expect(flat(LAID[id]) - REACH[id], id).toBeGreaterThan(fade);
      expect(Math.hypot(...bayAt(LAID[id], byId(id).size)), id).toBeGreaterThan(fade);
      const p = parkAt(id, [0, 0]);
      expect(Math.hypot(p.x, p.y, p.z), id).toBeGreaterThan(fade);
    }
  });

  it('keeps the belt outside the ring by a station’s reach again, as thick with rocks (belt_clear, Home.belt_kept)', () => {
    expect(BELT.inner - (RING + reach)).toBeGreaterThan(reach);
    expect(BELT.inner).toBeCloseTo(130 * HOME_SPREAD * SUN_SCALE * HOME_OUT, 9);
    expect(HOME_OUT).toBeCloseTo(39 / 28, 12);
    expect(HOME_SPREAD).toBeGreaterThan(1.44);
    // (scene.js sows HOME_OUT² more over a band HOME_OUT times as wide: the same rocks a unit of it)
    const was = { inner: BELT.inner / HOME_OUT, outer: BELT.outer / HOME_OUT };
    const area = (b) => Math.PI * (b.outer ** 2 - b.inner ** 2);
    expect((HOME_OUT ** 2 * 3200) / area(BELT)).toBeCloseTo(3200 / area(was), 9);
    expect(BELT.height).toBeLessThan(SHIP.ceiling);
    expect(BELT.outer).toBeLessThan(HOME_RADIUS);
  });

  it('spaces the six so no two reach each other, nor sit in each other’s Hill spheres (chord_six, spaced, hill_apart)', () => {
    expect(2 * RING * Math.sin(Math.PI / 6)).toBeCloseTo(RING, 9);
    expect(RING).toBeGreaterThan(2 * reach);
    const ring = STATIONS.map((id) => LAID[id]).sort((a, b) => Math.atan2(a[2], a[0]) - Math.atan2(b[2], b[0]));
    ring.forEach((at, i) => {
      const next = ring[(i + 1) % ring.length];
      expect(Math.hypot(at[0] - next[0], at[1] - next[1], at[2] - next[2])).toBeGreaterThan(2 * reach);
    });
    // a Hill sphere, a · (s / r) / ∛3 for bodies of one density: each station's, and two of them under the chord
    for (const id of STATIONS) {
      const s = byId(id).size;
      expect(2 * s).toBeLessThan(SUN.r);
      expect(2 * ((RING * (s / SUN.r)) / Math.cbrt(3))).toBeLessThan(RING);
    }
  });

  it('turns the ring by Kepler’s 3/2: HOME_OUT^1.5 as long a year, slower round (ring_year, ring_slower)', () => {
    const was = RING / HOME_OUT;
    expect(yearAt(RING) / yearAt(was)).toBeCloseTo(HOME_OUT ** 1.5, 9);
    expect((2 * Math.PI * RING) / yearAt(RING)).toBeLessThan((2 * Math.PI * was) / yearAt(was));
    expect(((2 * Math.PI * RING) / yearAt(RING)) * Math.sqrt(HOME_OUT)).toBeCloseTo((2 * Math.PI * was) / yearAt(was), 9);
  });

  it('lights the stations as brightly wherever the ring is (lit_same: scene.js’s sunLight)', () => {
    const lit = (ring) => (890 * (ring / 85) ** 1.4) / ring ** 1.4;
    expect(lit(RING)).toBeCloseTo(lit(RING / HOME_OUT), 9);
    // and its reach grows with the ring, so its cut-off takes the same share at the ring as before
    const range = 320 * HOME_SPREAD * SUN_SCALE * HOME_OUT;
    expect(RING / range).toBeCloseTo(RING / HOME_OUT / (320 * HOME_SPREAD * SUN_SCALE), 12);
    expect(range).toBeGreaterThan(BELT.outer);
  });

  it('keeps the stations drawn from the overview that frames the wider system (farStars.js’s STATION_REAL)', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 1366], [844, 390]]) {
      const pose = overviewPose({ w, h }, cover({ w, h, top: 76 }));
      // (the camera, `dist` from the sun, and every station within STATION_REAL of it, the far side's too)
      expect(pose.dist + RING + reach, `${w}×${h}`).toBeLessThan(STATION_REAL);
    }
  });
});
