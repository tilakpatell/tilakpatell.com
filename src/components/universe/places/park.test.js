import { describe, expect, it } from 'vitest';
import { OPEN_SPACE, PARK_GAP, SOLIDS, autopilot, clearOf, forward, spawn, step } from '../ship';
import { ARRIVAL_GIANT, UNIVERSE, extentOf, fullSector, thingRow } from '../../expanse/shared/gen';
import { atTime } from './ids';
import { resolvePlace } from './resolve';
import { followPark, gapRadius, moonGap, parkDistance, parkPlace, placeSpace } from './park';

const s = fullSector(UNIVERSE, 1, 0, 0);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (k) => [k.x, k.y, k.z];
const faces = (park, c) => {
  const [fx, fz] = forward(park.heading);
  const dx = c[0] - park.x;
  const dz = c[2] - park.z;
  return (fx * dx + fz * dz) / Math.hypot(dx, dz);
};
// a moon's circle round its planet, as moonAt draws it
const circle = (m, a) => {
  const x = m.orbit * Math.cos(a);
  const z = m.orbit * Math.sin(a);
  return [x, -z * Math.sin(m.tilt), z * Math.cos(m.tilt)];
};

describe('parking at a generated place', () => {
  it('parks off a planet facing it, mostly on its day side, and never where a moon goes by', () => {
    const planets = s.systems.slice(0, 40).flatMap((x) => x.planets);
    let day = 0;
    for (const p of planets) {
      const d = resolvePlace(p.id, { t: 0 });
      const park = parkPlace(d, [d.at[0] + 5000, d.at[2]], 0);
      expect(len(at(park), d.at)).toBeGreaterThanOrEqual(d.reach + PARK_GAP.near - 1e-6);
      expect(Math.hypot(park.offset[0], park.offset[2])).toBeCloseTo(parkDistance(d), 6);
      expect(faces(park, d.at)).toBeGreaterThan(0.99);
      expect(park.offset).toEqual([park.x - d.at[0], park.y - d.at[1], park.z - d.at[2]]);
      for (const m of p.moonList) {
        expect(moonGap(park.offset, m)).toBeGreaterThanOrEqual(clearOf(m.radius) - 1e-9);
        for (let i = 0; i < 64; i++) expect(len(park.offset, circle(m, (i / 64) * 2 * Math.PI))).toBeGreaterThanOrEqual(moonGap(park.offset, m) - 1e-9);
      }
      const star = d.src.system.at;
      if ((park.x - d.at[0]) * (star[0] - d.at[0]) + (park.z - d.at[2]) * (star[2] - d.at[2]) >= 0) day++;
    }
    expect(day / planets.length).toBeGreaterThan(0.8);
  });
  it('parks a planet just past its furthest moon when no way in is clear, about one in thirty', () => {
    const mooned = s.systems.flatMap((x) => x.planets).filter((p) => p.moonList.length);
    const past = mooned.filter((p) => {
      const d = resolvePlace(p.id, { t: 0 });
      return parkDistance(d) > d.reach + PARK_GAP.near + 1e-9;
    });
    expect(past.length).toBeGreaterThan(0);
    expect(past.length / mooned.length).toBeLessThan(0.08);
    for (const p of past) {
      const d = resolvePlace(p.id, { t: 0 });
      expect(parkDistance(d)).toBeCloseTo(Math.max(d.reach + PARK_GAP.near, ...p.moonList.map((m) => m.orbit + clearOf(m.radius))), 9);
    }
  });
  it('parks off a system’s star in a gap between its planets’ orbits', () => {
    for (const sys of s.systems.slice(0, 60)) {
      const d = resolvePlace(sys.id, { t: 0 });
      const park = parkPlace(d, [0, 0], 0);
      const r = Math.hypot(park.x - sys.at[0], park.z - sys.at[2]);
      expect(r).toBeCloseTo(gapRadius(sys, d.reach + PARK_GAP.deep, PARK_GAP.deep + 40), 6);
      expect(r).toBeCloseTo(parkDistance(d), 6);
      expect(park.y).toBe(sys.at[1]);
      for (const p of sys.planets) expect(Math.abs(r - p.orbit)).toBeGreaterThanOrEqual(extentOf(p) + PARK_GAP.deep + 40 - 1e-6);
    }
  });
  it('parks a place in a gargantuan’s solid part out past it, level with the place, facing it and the part', () => {
    // (the ship's step pushes a park in a solid out onto its skin wherever it went in, away from the place: main's
    // lattice has rocks inside the arrival's giant, and a link to one parked the ship in it. Out level, as a thing's
    // park is, from the part's middle through the place as seen from above, so the part is ahead of the ship; and as
    // far as the autopilot's clearPark leaves a stop by a solid it steers round, clearOf at that height, so a trip
    // there stops where a link starts: the next test)
    const d = resolvePlace(thingRow(s, 0).id, { t: 0 });
    const plain = parkPlace(d, [0, 0], 0);
    const solid = { at: [d.at[0] - 300, d.at[1] + 400, d.at[2]], r: 1000 }; // (the place 500 from its middle, below it)
    const park = parkPlace({ ...d, solids: [solid] }, [0, 0], 0);
    expect(at(park)).toEqual([expect.closeTo(solid.at[0] + Math.sqrt(clearOf(1000) ** 2 - 400 ** 2), 6), d.at[1], expect.closeTo(solid.at[2], 6)]);
    expect(faces(park, d.at)).toBeGreaterThan(0.99);
    expect(park.offset).toEqual([park.x - d.at[0], park.y - d.at[1], park.z - d.at[2]]);
    // (a part the park is clear of, or none, changes nothing)
    expect(parkPlace({ ...d, solids: [{ at: [d.at[0] + 5000, d.at[1], d.at[2]], r: 1000 }] }, [0, 0], 0)).toEqual(plain);
    expect(parkPlace({ ...d, solids: [] }, [0, 0], 0)).toEqual(plain);
    // (out of one part into the next, on along the same line and out of that one too, whichever comes first in the list:
    // a hulk's spheres overlap down its spine)
    const spine = { at: [solid.at[0] + 1300, d.at[1], solid.at[2]], r: 500 };
    for (const parts of [[solid, spine], [spine, solid]]) {
      const two = parkPlace({ ...d, solids: parts }, [0, 0], 0);
      expect(at(two)).toEqual([expect.closeTo(spine.at[0] + clearOf(500), 6), d.at[1], expect.closeTo(solid.at[2], 6)]);
      expect(faces(two, d.at)).toBeGreaterThan(0.99);
    }
  });
  it('keeps its offset as the place goes round', () => {
    const d = resolvePlace(s.systems[1].planets[0].id, { t: 0 });
    const park = parkPlace(d, [0, 0], 0);
    const later = followPark(d, park, 30000);
    expect(len(at(later), atTime(d, 30000))).toBeCloseTo(len(at(park), d.at), 9);
    expect([later.heading, later.offset]).toEqual([park.heading, park.offset]);
  });
  it('puts the place in a trip’s own space, leaving every other goal as it was', () => {
    const d = resolvePlace(s.stations[0].id, { t: 0 });
    const space = placeSpace(OPEN_SPACE, d);
    expect(space.goals[d.id]).toEqual({ id: d.id, at: d.at, r: d.r, reach: d.reach });
    expect(space.goals[d.id].at).not.toBe(d.at);
    expect(OPEN_SPACE.goals[d.id]).toBeUndefined();
    expect(Object.keys(space.goals).length).toBe(Object.keys(OPEN_SPACE.goals).length + 1);
  });
  it('flies there on the autopilot and stops, out in the open on the pulse drive', () => {
    const row = thingRow(s, 0);
    const d = resolvePlace(row.id, { t: 0 });
    let ship = { ...spawn(null), x: d.at[0] + 3000, y: d.at[1], z: d.at[2] };
    const park = parkPlace(d, [ship.x, ship.z], 0);
    const space = placeSpace(OPEN_SPACE, d);
    let done = false;
    for (let t = 0; t < 60 && !done; t += 1 / 30) {
      const a = autopilot(ship, d.id, park, space, 1);
      done = a.done;
      ship = step(ship, a.input, 1 / 30, SOLIDS, space).ship;
    }
    expect(done).toBe(true);
    expect(len(at(ship), at(park))).toBeLessThan(0.6);
  });
  it('flies to a rock of main’s inside Tempest and stops at its park beside the giant, where a link to it starts', () => {
    // (the scene hands the giant's solid part, nearThings.js's, to the ship's step and to the autopilot as a solid to
    // steer round, whose clearPark moves a stop in it out to clearOf at the stop's height. A park in the giant was
    // never where the trip stopped, nor where a link started. The rock is in Tempest's body, 1,913 from its middle)
    const d = resolvePlace('E:0,0:w2645', { t: 0 });
    const giant = d.solids[0];
    expect(len(d.at, giant.at)).toBeLessThan(ARRIVAL_GIANT.size);
    // (level with it, 2,000 out past where it parks, as the browser's probe flew it)
    const h = Math.hypot(d.at[0] - giant.at[0], d.at[2] - giant.at[2]);
    const r0 = Math.sqrt(clearOf(giant.r) ** 2 - (d.at[1] - giant.at[1]) ** 2) + 2000;
    let ship = { ...spawn(null), x: giant.at[0] + ((d.at[0] - giant.at[0]) / h) * r0, y: d.at[1], z: giant.at[2] + ((d.at[2] - giant.at[2]) / h) * r0 };
    const park = parkPlace(d, [ship.x, ship.z], 0);
    const space = placeSpace(OPEN_SPACE, d);
    const solid = { id: 'E:0,0:w4', at: giant.at, r: giant.r, reach: giant.r * 1.2 }; // (as nearThings.js hands a gargantuan's parts)
    let done = false;
    for (let t = 0; t < 240 && !done; t += 1 / 30) {
      const a = autopilot(ship, d.id, park, space, 1, null, [solid]);
      done = a.done;
      ship = step(ship, a.input, 1 / 30, [...SOLIDS, solid], space).ship;
    }
    expect(done).toBe(true);
    expect(len(at(ship), at(park))).toBeLessThan(0.6);
    expect(len(at(ship), giant.at)).toBeGreaterThan(giant.r);
    // (level with the rock, the giant ahead: not under it, where the chase camera sees none of it)
    expect(park.y).toBe(d.at[1]);
    expect(faces(park, d.at)).toBeGreaterThan(0.99);
    expect(faces(park, giant.at)).toBeGreaterThan(0.99);
  });
});
