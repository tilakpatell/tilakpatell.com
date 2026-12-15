// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { OPEN_SPACE, PARK_GAP, SHIP, SOLIDS, autopilot, clearOf, clearPark, forward, spawn, step } from '../ship';
import { KINDS, THING_KINDS, UNIVERSE, extentOf, fullSector, gargantuanKeeps, gargantuanSectors, thingRow } from '../../expanse/shared/gen';
import { atTime } from './ids';
import { resolvePlace } from './resolve';
import { FIELD_EDGE, FIELD_KINDS, followPark, gapRadius, moonGap, parkDistance, parkPlace, parkZone, placeSpace } from './park';
import { fieldRocks } from '../things/layout';
import { actionOf } from '../things/rules';
import { ROCKS } from '../cargo/rocks';
import { FACE_AHEAD, faceRadius, faceSoon } from '../../expanse/shared/loneShape';

const s = fullSector(UNIVERSE, 1, 0, 0);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (k) => [k.x, k.y, k.z];
// (how far a park is off a lone rock's drawn face, on the line from its middle: at its most over the next minute, or at `t`)
const lineOf = (park, c) => {
  const l = len(at(park), c);
  return { l, dir: [(park.x - c[0]) / l, (park.y - c[1]) / l, (park.z - c[2]) / l] };
};
const offFace = (dest, park, t0 = 0) => {
  const { l, dir } = lineOf(park, dest.at);
  return l - dest.r * faceSoon(dest.src.row.kind, dest.at, t0, dir);
};
const lone = (dest) => dest.src?.row?.kind === 'rock' || dest.src?.row?.kind === 'ice';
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
  it('parks a planet just past its furthest moon when no way in is clear, about one in eight', () => {
    const mooned = s.systems.flatMap((x) => x.planets).filter((p) => p.moonList.length);
    const past = mooned.filter((p) => {
      const d = resolvePlace(p.id, { t: 0 });
      return parkDistance(d) > d.reach + PARK_GAP.near + 1e-9;
    });
    expect(past.length).toBeGreaterThan(0);
    // (rewritten 2026-12-15: about one in thirty when the moons were the old law's; they are Astra's now, laid in a
    // span drawn in where a system is packed close, and one in eight, measured 0.135, has no way in between them)
    expect(past.length / mooned.length).toBeLessThan(0.18);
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
      for (const p of sys.planets) {
        const inner = p.orbit * (1 - (p.inwardShare ?? 0));
        expect(Math.max(inner - r, r - p.orbit)).toBeGreaterThanOrEqual(extentOf(p) + PARK_GAP.deep + 40 - 1e-6);
      }
    }
  });
  it('keeps a circular park and clears the full sweep of an eccentric neighbour', () => {
    const circle = { orbit: 100, radius: 10 };
    expect(gapRadius({ planets: [circle] }, 80, 5)).toBe(80);
    expect(gapRadius({ planets: [circle] }, 90, 5)).toBe(115);
    expect(gapRadius({ planets: [{ ...circle, inwardShare: .2 }] }, 80, 5)).toBe(115);

    const d = resolvePlace('E:4,0:0', { t: 0 });
    const p = d.src.row.planets[1];
    expect(p.inwardShare).toBeGreaterThan(0);
    // The inner margin crosses the park that the old circular test accepted.
    const r = parkDistance(d);
    expect(r).toBeGreaterThanOrEqual(p.orbit + extentOf(p) + PARK_GAP.deep + 40 - 1e-6);
  });
  it('parks a place in a gargantuan’s solid part out past it, level with the place, facing it and the part', () => {
    // (the ship's step pushes a park in a solid out onto its skin wherever it went in, away from the place: main's
    // lattice has rocks inside the arrival's giant, and a link to one parked the ship in it. Out level, as a thing's
    // park is, from the part's middle through the place as seen from above, so the part is ahead of the ship; and a
    // unit past where the autopilot's clearPark leaves a stop by a solid it steers round, clearOf at that height, so
    // a trip there stops where a link starts: the trips below)
    const d = resolvePlace(thingRow(s, 0).id, { t: 0 });
    const plain = parkPlace(d, [0, 0], 0);
    const solid = { at: [d.at[0] - 300, d.at[1] + 400, d.at[2]], r: 1000 }; // (the place 500 from its middle, below it)
    const park = parkPlace({ ...d, solids: [solid] }, [0, 0], 0);
    expect(at(park)).toEqual([expect.closeTo(solid.at[0] + Math.sqrt(clearOf(1000) ** 2 - 400 ** 2) + 1, 6), d.at[1], expect.closeTo(solid.at[2], 6)]);
    expect(faces(park, d.at)).toBeGreaterThan(0.99);
    expect(park.offset).toEqual([park.x - d.at[0], park.y - d.at[1], park.z - d.at[2]]);
    expect(clearPark(park, [solid])).toEqual(park);
    // (a part the park is clear of, or none, changes nothing)
    expect(parkPlace({ ...d, solids: [{ at: [d.at[0] + 5000, d.at[1], d.at[2]], r: 1000 }] }, [0, 0], 0)).toEqual(plain);
    expect(parkPlace({ ...d, solids: [] }, [0, 0], 0)).toEqual(plain);
    // (out of one part into the next, on along the same line and out of that one too, whichever comes first in the list:
    // a hulk's spheres overlap down its spine)
    const spine = { at: [solid.at[0] + 1300, d.at[1], solid.at[2]], r: 500 };
    for (const parts of [[solid, spine], [spine, solid]]) {
      const two = parkPlace({ ...d, solids: parts }, [0, 0], 0);
      expect(at(two)).toEqual([expect.closeTo(spine.at[0] + clearOf(500) + 1, 6), d.at[1], expect.closeTo(solid.at[2], 6)]);
      expect(faces(two, d.at)).toBeGreaterThan(0.99);
      expect(clearPark(two, parts)).toEqual(two);
    }
  });
  it('parks a place in the ring the autopilot keeps clear round a part, outside the part itself, out past the ring too', () => {
    // (Liamvex and Serude, main's, are outside Tempest's solid part but inside the ring clearPark keeps a trip's stop
    // out of: a trip there stopped hundreds off the park a link starts at, and never counted as at it)
    const d = resolvePlace(thingRow(s, 0).id, { t: 0 });
    const p = parkDistance(d);
    const solid = { at: [d.at[0] - 1100, d.at[1], d.at[2]], r: 1000 }; // (clearOf(1000) is 1,301.15: every way in is in its ring)
    expect(1100 + p).toBeLessThan(clearOf(1000));
    for (const from of [[0, 0], [d.at[0] + 9000, d.at[2]], [d.at[0] - 9000, d.at[2]], [d.at[0], d.at[2] + 9000]]) {
      const park = parkPlace({ ...d, solids: [solid] }, from, 0);
      expect(at(park), String(from)).toEqual([expect.closeTo(solid.at[0] + clearOf(1000) + 1, 6), d.at[1], expect.closeTo(solid.at[2], 6)]);
      expect(faces(park, d.at)).toBeGreaterThan(0.99);
      expect(clearPark(park, [solid])).toEqual(park);
    }
    // (one with a way in clear of the ring parks there, not on it, whichever way the ship comes from: on it, the park
    // could land in the place itself)
    const edge = { at: [d.at[0] - (clearOf(1000) - p / 2), d.at[1], d.at[2]], r: 1000 };
    for (const from of [[0, 0], [d.at[0] - 9000, d.at[2]], [d.at[0], d.at[2] + 9000]]) {
      const park = parkPlace({ ...d, solids: [edge] }, from, 0);
      expect(clearPark(park, [edge]), String(from)).toEqual(park);
      // (row 0 is a lone rock: parked off the face it's drawn with that way, inside its ball; any other, at p)
      if (lone(d)) expect(offFace(d, park)).toBeCloseTo(PARK_GAP.near, 3);
      else expect(len(at(park), d.at)).toBeCloseTo(p, 6);
    }
  });
  it('parks beside a ringworld’s band, facing it, not out from its empty middle', () => {
    for (const cube of gargantuanSectors(UNIVERSE, [0, 0, 0], { form: 'arc', n: 3 })) {
      const sector = fullSector(UNIVERSE, ...cube);
      const row = sector.extras.gargantuan[0];
      const d = resolvePlace(row.id, { t: 0, sectors: [sector], build: false });
      expect(d.stand.reach).toBeCloseTo(6 * row.band, 9);
      expect(len(d.stand.at, row.at)).toBeCloseTo(row.size, 6); // (on the band, a ring's radius from the middle)
      expect(parkDistance(d)).toBeCloseTo(d.stand.reach + PARK_GAP.deep, 9);
      for (const from of [[row.at[0] + 90000, row.at[2]], [row.at[0], row.at[2] - 90000], [row.at[0] - 60000, row.at[2] + 60000]]) {
        const park = parkPlace(d, from, 0);
        const off = len(at(park), d.stand.at);
        expect(off, row.id).toBeGreaterThanOrEqual(parkDistance(d) - 1e-6);
        expect(off, row.id).toBeLessThan(parkDistance(d) + 4 * row.band); // (the band's sweep in the windscreen: the old park was a ring's radius and more from it)
        expect(faces(park, d.stand.at), row.id).toBeGreaterThan(0.99);
        expect(park.offset).toEqual([park.x - d.at[0], park.y - d.at[1], park.z - d.at[2]]);
        expect(clearPark(park, gargantuanKeeps(row)), row.id).toBe(park); // (the autopilot leaves it be)
        for (const k of gargantuanKeeps(row)) expect(len(at(park), k.at), row.id).toBeGreaterThan(k.r);
      }
      // (and the ship is at the place from there)
      expect(parkZone(d).at).toEqual(d.stand.at);
      expect(parkZone(d).park).toBeGreaterThanOrEqual(parkDistance(d));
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
  it.each([
    ['a rock in its body', 'E:0,0:w2645'],
    ['an ice in the ring round it', 'E:0,0:w2646'],
    ['another ice in the ring round it', 'E:0,0:w3046'],
    ['Tempest itself', 'E:0,0:w4'],
  ])('flies to %s, one of main’s places by Tempest, and stops at its park beside the giant, where a link to it starts', (_, id) => {
    // (the scene hands the giant's solid part, nearThings.js's, to the ship's step and to the autopilot as a solid to
    // steer round, whose clearPark moves a stop in its ring out to clearOf at the stop's height. A park there was
    // never where the trip stopped, nor where a link started)
    const d = resolvePlace(id, { t: 0 });
    const giant = d.solids[0];
    // (level with it, 2,000 out past the ring, as the browser's probe flew it; to Tempest, from home's side)
    const h = Math.hypot(d.at[0] - giant.at[0], d.at[2] - giant.at[2]);
    const u = h > 1 ? [(d.at[0] - giant.at[0]) / h, (d.at[2] - giant.at[2]) / h] : [1, 0];
    const r0 = Math.sqrt(clearOf(giant.r) ** 2 - (d.at[1] - giant.at[1]) ** 2) + 2000;
    let ship = { ...spawn(null), x: giant.at[0] + u[0] * r0, y: d.at[1], z: giant.at[2] + u[1] * r0 };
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
    // (level with the place, the giant ahead: not under it, where the chase camera sees none of it)
    expect(park.y).toBe(d.at[1]);
    expect(faces(park, d.at)).toBeGreaterThan(0.99);
    expect(faces(park, giant.at)).toBeGreaterThan(0.99);
  });
});

describe('parking at an asteroid or ice field', () => {
  // (a field's rocks, as things/layout.js lays and things/drawers.js draws them: a rock's radius r × size / 60)
  const skins = (row, park) => fieldRocks(row, 240).map((q) => Math.hypot(park[0] - q.x, park[1] - q.y, park[2] - q.z) - (q.r * row.size) / 60);

  it('parks outside every rock of 500 fields, each way in, with none within PARK_GAP.deep', () => {
    let nearest = Infinity;
    for (let i = 0; i < 500; i++) {
      const row = { kind: i % 2 ? 'field' : 'icefield', seed: 1000 + i * 7919, size: 40 + (i % 9) * 60, at: [0, 0, 0] };
      const d = parkDistance({ place: 'extra', reach: 0, deep: true, src: { row } });
      expect(d).toBeCloseTo(row.size * FIELD_EDGE + PARK_GAP.deep, 9);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * 2 * Math.PI;
        nearest = Math.min(nearest, ...skins(row, [Math.cos(a) * d, 0, Math.sin(a) * d]));
      }
    }
    expect(nearest).toBeGreaterThanOrEqual(PARK_GAP.deep);
  });

  it('parks at a real field’s edge, level with it, facing in, on the side the ship comes from', () => {
    const rows = Object.values(s.extras).flat().filter((r) => FIELD_KINDS.has(r.kind)).slice(0, 12);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      const d = resolvePlace(r.id, { t: 0 });
      const from = [d.at[0] + 5000, d.at[2] + 1200];
      const park = parkPlace(d, from, 0);
      expect(Math.hypot(park.offset[0], park.offset[2])).toBeCloseTo(r.size * FIELD_EDGE + PARK_GAP.deep, 6);
      expect(park.offset[1]).toBe(0);
      expect(faces(park, d.at)).toBeGreaterThan(0.99);
      expect(park.offset[0] * (from[0] - d.at[0]) + park.offset[2] * (from[1] - d.at[2])).toBeGreaterThan(0);
      expect(Math.min(...skins(r, park.offset))).toBeGreaterThanOrEqual(PARK_GAP.deep);
    }
  });
});

describe('a lone rock or ice shard, parked', () => {
  // (E's reach from its middle: things/rules.js's near in its sizes, and ROCKS.reach past it, as things/index.js's look reads it)
  const reachOf = (kind, size) => actionOf(kind).near * size + ROCKS.reach;
  it('parks every one off the face it’s drawn with, inside E’s reach, and clear of that face as it turns', () => {
    const sectors = new Map([[s.id, s]]);
    let n = 0;
    let inside = 0;
    for (let i = 0; i < s.things.count && n < 60; i++) {
      const kind = THING_KINDS[s.things.kind[i]].kind;
      if (kind !== 'rock' && kind !== 'ice') continue;
      const row = thingRow(s, i);
      const dest = resolvePlace(row.id, { t: 0, sectors, build: false });
      expect(dest, row.id).not.toBeNull();
      const skin = row.size * KINDS[kind].body;
      expect(dest.r, row.id).toBe(skin);
      // (parkDistance is the most it can be: off the ball the face is inside)
      const d = parkDistance(dest);
      expect(d, row.id).toBeLessThan(reachOf(kind, row.size));
      expect(d - skin, row.id).toBeGreaterThanOrEqual(PARK_GAP.near - 1e-9);
      for (const t0 of [0, 4321]) {
        const park = parkPlace(dest, [s.origin[0] + 50000, s.origin[2]], t0);
        const { l, dir } = lineOf(park, dest.at);
        // (PARK_GAP.near off the face at its most over the next minute, faceSoon's looks, and never nearer it than
        // 0.95 of that, read four times a second in between; a ship's radius is 0.15)
        expect(offFace(dest, park, t0), `${row.id} at ${t0}`).toBeGreaterThanOrEqual(PARK_GAP.near - 1e-9);
        expect(offFace(dest, park, t0), `${row.id} at ${t0}`).toBeLessThan(PARK_GAP.near + 0.5);
        for (let k = 0; k <= FACE_AHEAD; k += 0.25) expect(l - dest.r * faceRadius(kind, dest.at, t0 + k, dir), `${row.id} at ${t0 + k}`).toBeGreaterThan(PARK_GAP.near * 0.95);
        expect(l, row.id).toBeLessThanOrEqual(Math.hypot(d, SHIP.height) + 1e-9);
        expect(l, row.id).toBeLessThan(reachOf(kind, row.size));
        if (l < skin) inside++;
      }
      n++;
    }
    expect(n).toBeGreaterThan(20);
    // (most park inside the ball: a stone's face is nearer its middle than its furthest lump, most ways)
    expect(inside).toBeGreaterThan(n);
  });

  // (a lone rock's solid as nearThings.js makes it each frame: its ball, and the face it's drawn with at that moment)
  const solidAt = (dest, t) => ({ id: dest.id, at: dest.at, r: dest.r, face: (dir) => dest.r * faceRadius(dest.src.row.kind, dest.at, t, dir) });
  const loneRows = (count) => {
    const sectors = new Map([[s.id, s]]);
    const out = [];
    for (let i = 0; i < s.things.count && out.length < count; i++) {
      const kind = THING_KINDS[s.things.kind[i]].kind;
      if (kind === 'rock' || kind === 'ice') out.push(resolvePlace(thingRow(s, i).id, { t: 0, sectors, build: false }));
    }
    return out;
  };
  const DT = 1 / 60;

  it('sits parked off one for ten seconds: no bump, no crash, not pushed', () => {
    let n = 0;
    for (const dest of loneRows(12)) {
      const t0 = 600;
      const park = parkPlace(dest, [dest.at[0] + 9000, dest.at[2] + 700], t0);
      let ship = { ...spawn(null), x: park.x, y: park.y, z: park.z, heading: park.heading, speed: 0 };
      const events = [];
      for (let k = 0; k < 10 / DT; k++) {
        const r = step(ship, { throttle: 0, turn: 0 }, DT, [solidAt(dest, t0 + k * DT)], OPEN_SPACE);
        events.push(...r.events);
        ship = r.ship;
      }
      expect(events.filter((e) => e.type === 'bump' || e.type === 'crash'), dest.id).toEqual([]);
      expect(ship.touch ?? null, dest.id).toBeNull();
      expect(len(at(ship), at(park)), dest.id).toBeLessThan(1e-6);
      n++;
    }
    expect(n).toBe(12);
  });

  it('flown slowly into one, stops at the face it’s drawn with, not out at its ball', () => {
    let n = 0;
    let deepest = 0;
    for (const dest of loneRows(40)) {
      const t0 = 600;
      const park = parkPlace(dest, [dest.at[0] + 9000, dest.at[2] + 700], t0);
      // (one whose face is well inside its ball that way: on the old ball, it stopped that far short)
      const short = dest.r - dest.r * faceRadius(dest.src.row.kind, dest.at, t0, lineOf(park, dest.at).dir);
      if (short < 10) continue;
      let ship = { ...spawn(null), x: park.x, y: dest.at[1], z: park.z, heading: park.heading, speed: 0 };
      const events = [];
      // (slowly, as the planet's slow bump is flown, ship.test.js: till it meets it, and two seconds held against it)
      const most = (2 * (len(at(park), dest.at) - dest.r + short)) / (0.3 * SHIP.cruise) + 20;
      let k = 0;
      for (let held = 0; k < most / DT && held < 2 / DT; k++) {
        const r = step(ship, { throttle: 0.3, turn: 0 }, DT, [solidAt(dest, t0 + k * DT)], OPEN_SPACE);
        events.push(...r.events);
        ship = r.ship;
        if (events.length) held++;
      }
      const t1 = t0 + k * DT;
      const { l, dir } = lineOf(ship, dest.at);
      expect(events.some((e) => e.type === 'bump' && e.id === dest.id), dest.id).toBe(true);
      expect(events.some((e) => e.type === 'crash'), dest.id).toBe(false);
      // (held against it: at its face the way it is from the middle, a ship's radius off, well inside its ball, where
      // it was stopped before; it may glance along the face a little from the line it came in on)
      expect(l, dest.id).toBeCloseTo(dest.r * faceRadius(dest.src.row.kind, dest.at, t1, dir) + SHIP.radius, 1);
      expect(dest.r + SHIP.radius - l, dest.id).toBeGreaterThan(5);
      deepest = Math.max(deepest, dest.r + SHIP.radius - l);
      n++;
    }
    expect(n).toBeGreaterThan(5);
    // (and on some, the 30 units short the ball stopped it)
    expect(deepest).toBeGreaterThan(30);
  });
});
