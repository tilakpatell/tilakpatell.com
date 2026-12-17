import { describe, expect, it } from 'vitest';
import { ARRIVAL_GIANT, HOME_KEEP, UNIVERSE, arrivalClearings, fullSector, orbitAt, pathSpeed, rowAt } from '../../expanse/shared/gen';
import { THING_DISC, giantK } from '../../expanse/shared/levels';
import { PLACES } from '../deep';
import { CHASE, FOV, cover } from '../flight';
import { bezier, laneLength } from '../lanes';
import { EARTH, HOME_RADIUS, POSITIONS, REACH, RING, SUN } from '../layout';
import { EARTH_R } from '../../../lib/space/milkyway';
import { MAW } from '../maw';
import { poseFor } from '../poses';
import { EDGE, HOME_START, PACE, SOLIDS, ceilingAt } from '../ship';
import { byId } from '../universes';
import { ARRIVAL_WORDS } from '../words';
import { nameNear } from '../aim';
import { ARRIVAL_FRAME, ARRIVAL_ID, ARRIVAL_VIEW, STATIONS, arrivalAt, arrivalLane, arrivalPark, arrivalShot, isMeasured } from './parks';

// The canvas left open by the panel, HUD and touch controls. The small
// phone rectangles remain geometry stress cases. Touch play is on tablets.
const VIEWS = {
  desk: { w: 1280, h: 720, rect: cover({ w: 1280, h: 720, top: 76 }) },
  touch: { w: 1280, h: 720, rect: cover({ w: 1280, h: 720, top: 76, panel: 412 }) },
  phone: { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 321 }) },
  thumbs: { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 336 }) },
  flying: { w: 1280, h: 720, rect: cover({ w: 1280, h: 720, top: 56 }) },
  quietThumbs: { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 56, sheet: 276 }) },
  portrait: { w: 768, h: 1024, rect: cover({ w: 768, h: 1024, top: 56, sheet: 260 }) },
  landscape: { w: 1024, h: 768, rect: cover({ w: 1024, h: 768, top: 56 }) },
  sideways: { w: 844, h: 390, rect: cover({ w: 844, h: 390, top: 0 }) },
};
const HALF = { w: 390, h: 844, rect: { ...cover({ w: 390, h: 844 }), h: 422 } };
const BASELINE = ['overview', 'falcon-sun', 'middleearth-limb', 'rickmorty', 'gaming', 'caribbean', 'middleearth', 'breakingbad', 'office', 'belt', 'maw', 'landing-middleearth', 'station', 'far-rim'];
// (the baseline pictures that show the giant, on purpose: falcon-sun and belt, as Task 1's shots showed. The
// overview has no eye, and its shot doesn't show it. A change to the giant's row that moves this list says so)
// (falcon-sun left the list when the Sun went out to Earth's orbit: that picture is taken an orbit from home now,
// looking at the Sun, with the giant behind the camera's side of the sky)
// (belt left it on 2026-12-16 when the belt poses moved from the ring round Earth to the main belt round the Sun,
// 2.4 AU out: the giant is not in that frame)
const SEEN = [];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const unit = (a) => a.map((v) => v / len(a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const at = (s) => [s.x, s.y, s.z];
// every extreme of the jitter, made for one view; and for them all
const edges = (view) => [0, 0.5, 1].flatMap((k) => ARRIVAL_VIEW.near.map((near) => arrivalPark({ turn: k * ARRIVAL_VIEW.turn, near, view })));
const EDGES = Object.values(VIEWS).flatMap(edges);
// a disc's middle and radius as shares of the open part
const inOpen = ({ x, y, r }, rect) => ({ x: (x - rect.x) / rect.w, y: (y - rect.y) / rect.h, rw: r / rect.w, rh: r / rect.h });
// a pose's eye, looking at its look with y up (flight.js's project), sees the giant's disc in a 1280 × 720 frame
const sees = (p, w = 1280, h = 720) => {
  if (!p.eye) return false; // (the overview: no eye, judged by its shot)
  const f = unit(sub(p.look, p.eye));
  const r = unit(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const d = sub(ARRIVAL_GIANT.at, p.eye);
  const z = dot(d, f);
  if (z <= 0) return false;
  const t = Math.tan((FOV * Math.PI) / 360);
  const rad = Math.tan(Math.asin(Math.min(1, ARRIVAL_GIANT.size / len(d)))) / t;
  return Math.abs(dot(d, r) / (z * t * (w / h))) < 1 + (rad * h) / w && Math.abs(dot(d, u) / (z * t)) < 1 + rad;
};
// the seeded core: what lane 2's density.test.js counts (every system and its planets at t 0, every thing, every
// list row, every hand-made place and wonder), and what could stand on the Sun's disc (a system by its reach, which
// holds its planets' whole orbits; a list row by its size and extent, from a mover's path's middle; a comet by its size
// and tail at points along its whole path, as the generator keeps it off the sight; a thing by its size; a hand-made
// place outside the home system by its reach: the home system's own are the composition's)
const CORE = fullSector(UNIVERSE, 0, 0, 0);
const THINGS = Array.from({ length: CORE.things.count }, (_, i) => ({ id: `thing ${CORE.things.slot[i]}`, at: [0, 1, 2].map((k) => CORE.origin[k] + CORE.things.at[3 * i + k]), r: CORE.things.size[i] }));
const ALONG = 1024; // (points a comet's period, each holding the half step to the next: it moves at most pathSpeed a second)
const ROWS = Object.entries(CORE.extras).flatMap(([list, rows]) =>
  rows.flatMap((row) =>
    list === 'comet'
      ? Array.from({ length: ALONG }, (_, i) => ({ id: row.id, at: rowAt(row, (i / ALONG) * row.path.period), r: row.size + row.tail + (pathSpeed(row.path) * row.path.period) / ALONG / 2 }))
      : [{ id: row.id, at: row.path?.focus ?? row.path?.centre ?? row.at, r: row.size + (row.extent ?? 0) }],
  ),
);
const COUNTED = [...PLACES.map((p) => p.at), ...CORE.systems.flatMap((s) => [s.at, ...s.planets.map((p) => orbitAt(p, 0))]), ...THINGS.map((t) => t.at), ...Object.values(CORE.extras).flatMap((rows) => rows.map((r) => r.at))];
const HAND = PLACES.filter((p) => len(p.at) > HOME_RADIUS).map((p) => ({ id: p.id, at: p.at, r: p.reach }));
const SOLID_ROWS = [...CORE.systems.map((s) => ({ id: s.id, at: s.at, r: s.reach })), ...ROWS, ...THINGS, ...HAND];
// (how far the far layer draws a lattice thing as a disc is THING_DISC, read through the expanse's face for its levels.
// The core's lattice is main's and kept whole, so a thing in the sight is further from every park than that)
// what the chase camera at a park sees of a point: where on the whole canvas (CSS px, y down) and how deep. Built from
// the camera's own frame (its view the nose turned CHASE.tilt down, its right level), not arrivalShot's turn of the
// world, so the crossing's test doesn't lean on the code it checks; it agrees with arrivalShot on the sun to a hair
const lens = (p, view) => {
  const h = p.ship.heading;
  const tilt = CHASE.tilt - p.ship.pitch;
  const f = [-Math.sin(h) * Math.cos(tilt), -Math.sin(tilt), -Math.cos(h) * Math.cos(tilt)];
  const r = [Math.cos(h), 0, -Math.sin(h)];
  const u = cross(r, f);
  const t = Math.tan((FOV * Math.PI) / 360);
  return (q) => {
    const d = sub(q, at(p.ship));
    const z = dot(d, f);
    return { x: ((1 + dot(d, r) / (z * t * (view.w / view.h))) / 2) * view.w + view.rect.sx, y: ((1 - dot(d, u) / (z * t)) / 2) * view.h + view.rect.sy, z };
  };
};

describe('the arrival', () => {
  // (since 2026-12-17 the arrival is the start, Home's (the stations manager's ruling, 7800787589 on #3001): Home the
  // frame's subject, a quarter of its height through the lens, Earth's disc beside it and clear of it; till then it
  // framed Earth and the six stations round it from past the home system's edge)
  it('frames Home, a quarter of the frame, Earth beside it and clear of it, the Sun lighting them from above, out of shot, on every measured view', () => {
    // The first minute reframes on panel and thumb changes until the pilot takes control.
    // (the orchestrator's ruling, 16 Dec: with the Solar System at the ecliptic's real 60.2° to the galactic plane,
    // lib/space/milkyway.js's eclipticToMap, the opening keeps its framing and the Sun lights it from above, out of
    // shot, seen as soon as the pilot looks up or turns; no tilt of the camera for it)
    for (const [name, v] of Object.entries(VIEWS)) {
      for (const p of edges(v)) {
        const where = `${name} at turn ${p.ship.heading.toFixed(3)}, ${p.dist.toFixed(0)} off`;
        const shot = arrivalShot(p, v);
        expect(shot.open).toEqual(v.rect);
        const w = inOpen(shot.world, v.rect);
        const see = lens(p, v);
        const sun = see(SUN.at);
        // (where the shot says the Sun is, it is; and it is over the ship, well up: above the top of the open part)
        if (sun.z > 0) {
          expect(sun.x, where).toBeCloseTo(shot.sun.x, 6);
          expect(sun.y, where).toBeCloseTo(shot.sun.y, 6);
        }
        const up = [SUN.at[0] - p.ship.x, SUN.at[1] - p.ship.y, SUN.at[2] - p.ship.z];
        expect(Math.asin(up[1] / Math.hypot(...up)), where).toBeGreaterThan((50 * Math.PI) / 180);
        expect(sun.z <= 0 || shot.sun.y + shot.sun.r < v.rect.y, where).toBe(true);
        expect(p.world).toEqual(POSITIONS[HOME_START.id]);
        expect(p.r).toBe(byId(HOME_START.id).size);
        // (the giant out of the open part, or behind the camera)
        const giant = see(ARRIVAL_GIANT.at);
        expect(giant.z <= 0 || shot.giant.x - shot.giant.r > v.rect.x + v.rect.w || shot.giant.x + shot.giant.r < v.rect.x, where).toBe(true);
        // Home: a quarter of the whole frame's height (its body, not its reach), give or take the spread in range
        expect((2 * Math.atan(p.r / p.dist)) / ((FOV * Math.PI) / 180), where).toBeGreaterThan(0.235);
        expect((2 * Math.atan(p.r / p.dist)) / ((FOV * Math.PI) / 180), where).toBeLessThan(0.265);
        // its middle in the open part
        expect(w.x, where).toBeGreaterThanOrEqual(0.02);
        expect(w.x, where).toBeLessThanOrEqual(0.98);
        expect(w.y, where).toBeGreaterThanOrEqual(0.05);
        expect(w.y, where).toBeLessThanOrEqual(0.95);
        // Earth beside it: in front of the camera, its whole disc clear of Home's
        const earth = see(POSITIONS[EARTH]);
        expect(earth.z, where).toBeGreaterThan(0);
        const er = Math.asin(EARTH_R / len(sub(POSITIONS[EARTH], at(p.ship))));
        const hr = Math.asin(p.r / p.dist);
        const apart = Math.acos(dot(unit(sub(POSITIONS[EARTH], at(p.ship))), p.toWorld));
        expect(apart, where).toBeGreaterThan(er + hr);
        expect(shot.stations.map((station) => station.id).sort()).toEqual([...STATIONS].sort());
        // (and on approach, so its name shows: aim.js's nameNear, within NAME_NEAR of its reach)
        expect(nameNear(p.dist, REACH[HOME_START.id]), where).toBe(true);
      }
    }
  });
  it('parks as for half the height on a shorter view, and as for a desktop before the canvas is measured', () => {
    const short = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 600 }) };
    expect(arrivalPark({ view: short }).dist).toBeCloseTo(arrivalPark({ view: HALF }).dist, 9);
    expect(arrivalPark({ view: { w: 1, h: 1 } })).toEqual(arrivalPark());
    expect(arrivalPark({ view: { w: 1280, h: 720 } })).toEqual(arrivalPark({ view: ARRIVAL_FRAME }));
    expect(ARRIVAL_FRAME).toEqual(VIEWS.desk);
  });
  it('looks at Home, Earth off the other side of the nose, from above Earth’s orbit', () => {
    for (const p of [...EDGES, ...edges(HALF)]) {
      const nose = [-Math.sin(p.ship.heading), 0, -Math.cos(p.ship.heading)];
      const flat = unit([p.toWorld[0], 0, p.toWorld[2]]);
      expect(dot(nose, flat)).toBeGreaterThan(0.9);
      expect(cross(nose, flat)[1]).toBeLessThan(0); // (Home right of the hull's line)
      expect(cross(nose, sub(POSITIONS[EARTH], at(p.ship)))[1]).toBeGreaterThan(0); // (and Earth left of it)
      expect(len(sub(p.world, at(p.ship)))).toBeCloseTo(p.dist, 6);
      expect(dot(unit(sub(p.world, at(p.ship))), p.toWorld)).toBeCloseTo(1, 9);
      expect(p.ship.y).toBeGreaterThan(0);
      for (const v of [...at(p.ship), p.ship.heading, p.ship.pitch, p.sep, p.r]) expect(Number.isFinite(v)).toBe(true);
    }
  });
  it('parks on Home’s side, past the ring, inside the keep-out, clear of everything solid and out of the Maw’s pull', () => {
    for (const p of [...EDGES, ...edges(HALF)]) {
      const ship = at(p.ship);
      // (past the ring and Home's reach, on Home's side of Earth: till 2026-12-17, past the home system's edge)
      expect(len(ship)).toBeGreaterThan(RING + REACH[HOME_START.id]);
      expect(dot(unit([ship[0], 0, ship[2]]), unit([POSITIONS[HOME_START.id][0], 0, POSITIONS[HOME_START.id][2]]))).toBeGreaterThan(0.98);
      expect(len(ship)).toBeLessThanOrEqual(HOME_KEEP - 1000); // (nothing generated nearer than its keep-out, on the shortest view too)
      expect(len(ship)).toBeLessThan(len(arrivalClearings()[0].at)); // (the sight's first sphere is further out than every park)
      for (const o of SOLIDS) expect(len(sub(ship, o.at)), o.id).toBeGreaterThan(o.reach + 14);
      expect(len(sub(ship, MAW.at))).toBeGreaterThan(MAW.reach + 20);
      // (and where startAt's starts are: under the home system's ceiling and well inside the edge, so nothing turns it back)
      expect(Math.abs(p.ship.y)).toBeLessThan(ceilingAt(p.ship.x, p.ship.z) - 1);
      expect(Math.hypot(p.ship.x, p.ship.z)).toBeLessThan(EDGE - 10);
    }
  });
  it('arrives somewhere populated: lane 2’s three within 9,000 and the nearest within 6,000, at every park', () => {
    for (const p of EDGES) {
      const d = COUNTED.map((a) => len(sub(a, at(p.ship))));
      expect(d.filter((x) => x <= 9000).length).toBeGreaterThanOrEqual(3);
      expect(Math.min(...d)).toBeLessThanOrEqual(6000);
    }
  });
  it('keeps the Sun clear of Earth, the stations and the generated bodies in the Core', () => {
    for (const p of EDGES) {
      const light = sub(SUN.at, at(p.ship));
      const distance = len(light);
      const rho = Math.asin(SUN.r / distance);
      const over = (o) => {
        const to = sub(o.at, at(p.ship));
        const d = len(to);
        return d < distance && Math.acos(Math.min(1, dot(to, light) / (d * distance))) < rho + Math.asin(Math.min(1, o.r / d));
      };
      const near = [EARTH, ...STATIONS].map((id) => ({ id, at: POSITIONS[id], r: REACH[id] }));
      const between = [...SOLID_ROWS, ...near].filter(over);
      const things = between.filter((o) => o.id.startsWith('thing '));
      expect(between.filter((o) => !o.id.startsWith('thing ')).map((o) => o.id), JSON.stringify(p.ship)).toEqual([]);
      for (const o of things) expect(len(sub(o.at, at(p.ship))), o.id).toBeGreaterThan(THING_DISC);
    }
  });
  it('keeps the giant past 20,000 and its mesh unbuilt at every park, a terminator in view', () => {
    for (const p of EDGES) {
      const d = len(sub(ARRIVAL_GIANT.at, at(p.ship)));
      expect(d).toBeGreaterThan(20000);
      expect(giantK(d, ARRIVAL_GIANT).mesh).toBe(0); // (its discs in the far layer: no draw call)
      const phase = (Math.acos(dot(ARRIVAL_GIANT.light, unit(sub(at(p.ship), ARRIVAL_GIANT.at)))) * 180) / Math.PI;
      expect(phase).toBeGreaterThanOrEqual(20);
      expect(phase).toBeLessThanOrEqual(100);
    }
  });
  it('never builds the giant at a baseline pose, and names the pictures it shows in', () => {
    for (const name of BASELINE) {
      const p = poseFor(name);
      for (const q of [p.at, p.eye].filter(Boolean)) expect(giantK(len(sub(ARRIVAL_GIANT.at, q)), ARRIVAL_GIANT).mesh, name).toBe(0);
    }
    expect(BASELINE.filter((name) => sees(poseFor(name)))).toEqual(SEEN);
  });
  it('spreads visitors: two seldom share a spot', () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const got = Array.from({ length: 400 }, () => arrivalAt(rand));
    let close = 0;
    let pairs = 0;
    for (let i = 0; i < got.length; i++)
      for (let j = i + 1; j < got.length; j++) {
        pairs++;
        if (len(sub(at(got[i].ship), at(got[j].ship))) < 2) close++;
      }
    expect(close / pairs).toBeLessThan(0.01);
    expect(got[0]).toMatchObject({ giant: ARRIVAL_ID });
    expect(ARRIVAL_ID).toBe('E:0,0:w4');
    // (two draws a park, the turn then the nearness, each within its bounds)
    const dists = [0, ARRIVAL_VIEW.turn].flatMap((turn) => ARRIVAL_VIEW.near.map((near) => arrivalPark({ turn, near }).dist));
    for (const a of got) {
      expect(a.dist).toBeGreaterThanOrEqual(Math.min(...dists) - 1e-6);
      expect(a.dist).toBeLessThanOrEqual(Math.max(...dists) + 1e-6);
    }
  });
  it('carries its two draws, so the same park can be made again for the canvas once it’s measured', () => {
    // (the draws at each extreme: the least, the most, the middle, and one of each)
    const draws = [[0, 0], [0.999999, 0.999999], [0.5, 0.5], [0, 0.999999], [0.999999, 0]];
    for (const view of [undefined, ...Object.values(VIEWS)])
      for (const [a, b] of draws) {
        const seq = [a, b];
        const got = arrivalAt(() => seq.shift(), view);
        const where = `${view ? `${view.w} × ${view.h}` : 'no view'}, draws ${a} and ${b}`;
        expect(Math.abs(got.turn), where).toBeLessThanOrEqual(ARRIVAL_VIEW.turn);
        expect(got.near, where).toBeGreaterThanOrEqual(ARRIVAL_VIEW.near[0]);
        expect(got.near, where).toBeLessThanOrEqual(ARRIVAL_VIEW.near[1]);
        const again = arrivalPark({ turn: got.turn, near: got.near, view });
        for (const k of ['dist', 'sep', 'r']) expect(got[k], `${where}: ${k}`).toBeCloseTo(again[k], 12);
        for (let i = 0; i < 3; i++) {
          expect(got.world[i], where).toBeCloseTo(again.world[i], 12);
          expect(got.toWorld[i], where).toBeCloseTo(again.toWorld[i], 12);
        }
        for (const k of ['x', 'y', 'z', 'heading', 'pitch']) expect(got.ship[k], `${where}: ${k}`).toBeCloseTo(again.ship[k], 12);
      }
    // (the least draw is the least turn that clears Earth of Home, and the nearest park)
    const least = arrivalAt(() => 0);
    expect(Object.values(VIEWS).every(isMeasured)).toBe(true);
    for (const v of [undefined, null, { w: 1, h: 1, rect: cover({ w: 1, h: 1 }) }, { w: 390, h: 844 }, { w: 390, h: 844, rect: { ...VIEWS.phone.rect, h: NaN } }]) expect(isMeasured(v), JSON.stringify(v)).toBe(false);
    expect(least.turn).toBeCloseTo(0, 12);
    expect(least.near).toBeCloseTo(ARRIVAL_VIEW.near[0], 12);
  });
  // (on every screen the universe is flown on: phones take the Classic site, docs/health/RULES.md's device rule. The
  // phone rectangles were held to it too till it crossed in front of Home, 2026-12-17: there its length on the
  // narrowest and the widest differs by more than the 10 to 45 s it is given)
  const FLOWN = Object.entries(VIEWS).filter(([name]) => !['phone', 'thumbs', 'quietThumbs', 'sideways'].includes(name));
  it('lays the crossing in front of the home system, from off one side of the open part to off the other, in 10 to 45 s, on every screen flown and every park', () => {
    for (const [name, view] of FLOWN)
      for (const p of edges(view)) {
        const where = `${name} at turn ${p.ship.heading.toFixed(3)}, ${p.dist.toFixed(0)} off`;
        const pts = arrivalLane(p, view);
        expect(pts, where).not.toBeNull();
        const [p0, p1, p2] = pts;
        const q = p0.map((v, i) => (v + p2[i]) / 2);
        const nose = [-Math.sin(p.ship.heading), 0, -Math.cos(p.ship.heading)];
        for (let i = 0; i < 3; i++) expect(p1[i], where).toBeCloseTo(q[i] + 10 * nose[i], 9); // (bowed a little away along the nose)
        const see = lens(p, view);
        const shot = arrivalShot(p, view);
        const earth = see(p.world);
        expect(earth.x, where).toBeCloseTo(shot.world.x, 6); // (the lens is the camera arrivalShot is)
        expect(earth.y, where).toBeCloseTo(shot.world.y, 6);
        // its middle: on Earth's disc across, above its middle and no higher than the stations' ring as seen
        const m = see(q);
        const ring = Math.min(...shot.stations.map((s) => s.y));
        expect(Math.abs(m.x - shot.world.x), where).toBeLessThanOrEqual(0.6 * shot.world.r);
        expect(m.y, where).toBeLessThanOrEqual(shot.world.y);
        expect(m.y, where).toBeGreaterThanOrEqual(Math.min(shot.world.y - shot.world.r, ring));
        expect(m.z, where).toBeGreaterThan(0);
        expect(m.z, where).toBeLessThan(p.dist);
        // its ends: out of sight past the open part's sides, at its height, in front of the camera
        const [a, b] = [see(p0), see(p2)].sort((s, t) => s.x - t.x);
        const { rect } = view;
        expect(a.x, where).toBeLessThanOrEqual(rect.x - 0.03 * rect.w);
        expect(b.x, where).toBeGreaterThanOrEqual(rect.x + 1.03 * rect.w);
        for (const e of [a, b]) {
          expect(e.z, where).toBeGreaterThan(0);
          expect(e.y, where).toBeGreaterThan(rect.y);
          expect(e.y, where).toBeLessThan(rect.y + rect.h);
        }
        // the whole of it nearer the camera than Earth and every station: in front of the home system
        const front = Math.min(see(p.world).z - p.r, ...STATIONS.map((id) => see(POSITIONS[id]).z - REACH[id]));
        for (let i = 0; i <= 20; i++) expect(see(bezier(pts, i / 20)).z, where).toBeLessThan(front);
        // long enough to see it go by and short enough to cross in the first minute, at the pace it flies
        const length = laneLength(pts);
        expect(length, where).toBeGreaterThanOrEqual(40);
        expect(length, where).toBeLessThanOrEqual(200); // (160 till it crossed in front of Home, 2026-12-17: the time below is the bound)
        const secs = length / (ARRIVAL_VIEW.lane.speed * PACE);
        expect(secs, where).toBeGreaterThanOrEqual(10);
        expect(secs, where).toBeLessThanOrEqual(45);
      }
    // (one that would go through something solid is no lane: a park moved so the lane's middle is Earth's)
    const p = arrivalPark();
    const k = ARRIVAL_VIEW.lane.at * p.dist;
    const off = { ...p, ship: { ...p.ship, x: p.world[0] - p.toWorld[0] * k, y: p.world[1] - p.toWorld[1] * k, z: p.world[2] - p.toWorld[2] * k } };
    expect(arrivalLane(off)).toBeNull();
    expect(arrivalLane(p, { w: 1, h: 1 })).toEqual(arrivalLane(p)); // (before the canvas is measured: as for a desktop)
  });
  it('names where you are, and the giant as the generator does', () => {
    expect(ARRIVAL_WORDS.giant).toBe(ARRIVAL_GIANT.name);
    expect(ARRIVAL_WORDS.here).toContain('home system');
    expect(ARRIVAL_WORDS.here).toContain('Earth');
    expect(ARRIVAL_WORDS.back('Hogwarts')).toBe('Back where you left off: Hogwarts');
    expect(ARRIVAL_WORDS.back(null)).toBe('Back where you left off');
  });
});
