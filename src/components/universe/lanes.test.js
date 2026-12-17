/* global process */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PORT_NEAR, bezier, clearance, convoyLane, dockScale, dockable, flybyLane, laneBetween, laneDepart, laneDock, laneLength, laneLocal, laneNear, meteorLane, noseFrame, portLane, tangent } from './lanes';
import { SHIP, SOLIDS, forward, noseOf, parkAt, spawn } from './ship';
import { MAP_RADIUS, ORDER, POSITIONS, REACH, UNIVERSE_RADIUS } from './layout';
import { PLACES } from './deep';
import { entryPoint } from './hunterRules';
import { MINE, minefieldLane } from './minefield';
import { RIFT_R, riftSpot } from './nav';
import { UNIVERSE, bodiesAt, fullSector, rowSolids } from '../expanse/shared/gen';
import { BUDGET } from './budget';
import { trafficHere } from './events/life';
import { zonesAround } from './events/zones';

// the same "random" every run
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe('a lane', () => {
  it('runs from its first point to its last, along its tangent', () => {
    const pts = [
      [0, 0, 0],
      [5, 2, 0],
      [10, 0, 0],
    ];
    expect(bezier(pts, 0)).toEqual([0, 0, 0]);
    expect(bezier(pts, 1)).toEqual([10, 0, 0]);
    expect(bezier(pts, 0.5)).toEqual([5, 1, 0]);
    expect(tangent(pts, 0.5)).toEqual([10, 0, 0]);
    expect(laneLength(pts)).toBeGreaterThan(10);
    expect(laneLength(pts)).toBeLessThan(11);
  });
});

describe('everyday traffic', () => {
  it('never meets a planet, a station or the sun, and stays off the disc you fly on', () => {
    const rand = seeded(7);
    let made = 0;
    for (let n = 0; n < 300; n++) {
      const high = n % 5 === 0;
      const pts = laneBetween(rand, { high });
      if (!pts) continue; // (no clear way between the two it picked: nothing flies)
      made++;
      expect(clearance(pts), `lane ${n}`).toBeGreaterThan(0.5);
      for (let i = 0; i <= 20; i++) expect(Math.abs(bezier(pts, i / 20)[1] - SHIP.height), `lane ${n}`).toBeGreaterThan(2.5);
    }
    expect(made).toBeGreaterThan(250);
  });

  it('flies between places inside the map, and the big ships right across it', () => {
    const rand = seeded(3);
    for (let n = 0; n < 50; n++) {
      const pts = laneBetween(rand);
      if (pts) for (const p of [pts[0], pts[2]]) expect(Math.hypot(p[0], p[2])).toBeLessThan(UNIVERSE_RADIUS + 24); // (the worlds are out in their neighbourhoods)
      const big = laneBetween(rand, { high: true });
      if (big) expect(laneLength(big)).toBeGreaterThan(MAP_RADIUS);
    }
  });
});

describe('traffic where you are', () => {
  it('curves round the place and leaves it, clear of everything, within sight', async () => {
    const { laneLocal, laneDepart } = await import('./lanes');
    const { PLACES } = await import('./deep');
    let made = 0;
    PLACES.forEach((place, i) => {
      const rand = seeded(20 + i);
      for (let n = 0; n < 12; n++) {
        for (const [make, within] of [
          [laneLocal, place.reach + 24.5 + place.reach * 0.35],
          [laneDepart, place.reach + 17.5],
        ]) {
          const pts = make(place, rand, { high: n % 4 === 0 });
          if (!pts) continue;
          made++;
          expect(clearance(pts), `${place.id} ${n}`).toBeGreaterThan(0.5);
          // it starts or ends beside the place
          const near = Math.min(...[pts[0], pts[2]].map((p) => Math.hypot(p[0] - place.at[0], p[2] - place.at[2])));
          expect(near, `${place.id} ${n}`).toBeLessThan(within);
        }
      }
    });
    expect(made).toBeGreaterThan(PLACES.length * 12);
  });
});

describe('a flyby', () => {
  it('crosses in front of the nose, close enough to hit with a shot', () => {
    const rand = seeded(13);
    let made = 0;
    for (const id of ORDER) {
      const at = parkAt(id);
      const ship = { ...spawn(null), x: at.x, z: at.z, heading: at.heading + Math.PI };
      const pts = flybyLane(ship, rand, { cross: true });
      if (!pts) continue;
      made++;
      expect(clearance(pts)).toBeGreaterThan(0.6);
      // somewhere along it, it's right in front of the ship: on the line a shot flies
      const fwd = [-Math.sin(ship.heading), -Math.cos(ship.heading)];
      let best = Infinity;
      for (let i = 0; i <= 200; i++) {
        const p = bezier(pts, i / 200);
        const along = (p[0] - ship.x) * fwd[0] + (p[2] - ship.z) * fwd[1];
        const off = Math.abs((p[0] - ship.x) * fwd[1] - (p[2] - ship.z) * fwd[0]);
        if (along > 2) best = Math.min(best, off);
      }
      expect(best).toBeLessThan(0.2);
    }
    expect(made).toBeGreaterThan(ORDER.length / 2);
  });

  it('comes from ahead, passes close beside the ship without touching it, and goes on behind', () => {
    const rand = seeded(11);
    let made = 0;
    for (const id of ORDER) {
      const at = parkAt(id);
      // facing away from the planet, at the park's height (a home station's is level with its mouth, under it)
      const ship = { ...spawn(null), x: at.x, y: at.y, z: at.z, heading: at.heading + Math.PI };
      for (let n = 0; n < 4; n++) {
        const pts = flybyLane(ship, rand, { cross: false });
        if (!pts) continue;
        made++;
        expect(clearance(pts)).toBeGreaterThan(0.6);
        let closest = Infinity;
        for (let i = 0; i <= 100; i++) {
          const p = bezier(pts, i / 100);
          closest = Math.min(closest, Math.hypot(p[0] - ship.x, p[1] - ship.y, p[2] - ship.z));
        }
        expect(closest).toBeGreaterThan(0.7);
        expect(closest).toBeLessThan(2.4);
        // starts in front of the ship, ends behind it
        const fwd = [-Math.sin(ship.heading), -Math.cos(ship.heading)];
        const along = (p) => (p[0] - ship.x) * fwd[0] + (p[2] - ship.z) * fwd[1];
        expect(along(pts[0])).toBeGreaterThan(10);
        expect(along(pts[2])).toBeLessThan(-3);
      }
    }
    expect(made).toBeGreaterThan(ORDER.length * 3); // nearly always there's a way past
  });

  it('is skipped when it would go through a planet', () => {
    const at = parkAt('marvel');
    const ship = { ...spawn(null), x: at.x, z: at.z, heading: at.heading }; // facing the planet, close
    const rand = seeded(5);
    for (let n = 0; n < 20; n++) {
      const pts = flybyLane(ship, rand);
      if (pts) expect(clearance(pts)).toBeGreaterThan(0.6);
    }
  });
});

describe('lanes out in deep space', () => {
  it('finds lanes near the ship out there, clear of everything', async () => {
    const { laneNear, convoyLane, clearance, bezier } = await import('./lanes');
    const { DEEP } = await import('./deep');
    let rand = seeded(5);
    let made = 0;
    for (let i = 0; i < 40; i++) {
      const a = i * 0.7;
      const ship = { x: Math.cos(a) * (DEEP.open + 60 + i * 9), y: (i % 5) * 10 - 20, z: Math.sin(a) * (DEEP.open + 60 + i * 9), heading: a };
      for (const make of [laneNear, convoyLane]) {
        const pts = make(ship, rand);
        if (!pts) continue;
        made++;
        expect(clearance(pts)).toBeGreaterThan(1.4);
        // it passes within sight of the ship
        let near = Infinity;
        for (let k = 0; k <= 50; k++) {
          const p = bezier(pts, k / 50);
          near = Math.min(near, Math.hypot(p[0] - ship.x, p[1] - ship.y, p[2] - ship.z));
        }
        expect(near).toBeLessThan(60);
        expect(near).toBeGreaterThan(3);
      }
      rand = seeded(5 + i);
    }
    expect(made).toBeGreaterThan(60);
  });
});

describe('a meteor stream', () => {
  it('runs straight across the ship’s path ahead, at its height, clear of everything, or not at all', () => {
    const rand = seeded(29);
    let made = 0;
    const ships = [...ORDER.map((id) => ({ ...parkAt(id), y: 0, speed: 0 })), { x: 0, y: 0.3, z: 400, heading: 0, speed: 0 }, { x: -2500, y: 120, z: 3000, heading: 1.1, speed: 0 }];
    for (const s of ships) {
      for (let n = 0; n < 6; n++) {
        const lane = meteorLane(s, rand);
        if (!lane) continue;
        made++;
        const [from, to] = lane;
        const pts = [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to];
        expect(clearance(pts), `${s.x},${s.z}`).toBeGreaterThan(3);
        // ahead of the nose, from one side to the other, level with the ship
        const [fx, fz] = [-Math.sin(s.heading), -Math.cos(s.heading)];
        for (const p of [from, to]) {
          expect((p[0] - s.x) * fx + (p[2] - s.z) * fz).toBeGreaterThan(40);
          expect(Math.abs(p[1] - s.y)).toBeLessThan(2.01);
        }
        const side = (p) => (p[0] - s.x) * -fz + (p[2] - s.z) * fx;
        expect(Math.sign(side(from))).not.toBe(Math.sign(side(to)));
        expect(Math.hypot(to[0] - from[0], to[2] - from[2])).toBeGreaterThan(100);
      }
    }
    expect(made).toBeGreaterThan(ships.length * 3);
  });
});

describe('coming in to land, and launching', () => {
  it('knows where a ship can land: a planet, a station, a giant; not a star, the black hole, a nebula, the Citadel or a gate', async () => {
    const { PLACES } = await import('./deep');
    const kinds = Object.fromEntries(PLACES.map((p) => [p.id, dockable(p)]));
    expect(kinds.maw).toBe(false);
    expect(kinds.ember).toBe(false);
    expect(kinds.veil).toBe(false);
    expect(kinds.aurelia).toBe(true);
    expect(kinds.citadel).toBe(false); // (its solid is far rounder than the station drawn)
    expect(kinds.starwars).toBe(false); // (a gate, flown through)
    expect(PLACES.filter((p) => p.kind === 'planet' && p.id !== 'starwars').every((p) => dockable(p))).toBe(true);
    expect(dockable({ id: 'x', at: [0, 0, 0], reach: 5 })).toBe(true); // (a planet, as it comes)
  });

  it('ends on the place, high on one side of it, from well out, clear of everything else, and launches the other way', async () => {
    const { PLACES } = await import('./deep');
    const { SOLIDS } = await import('./ship');
    let made = 0;
    for (const place of PLACES.filter(dockable)) {
      const body = SOLIDS.find((o) => o.id === place.id)?.r ?? place.reach * 0.5;
      const others = SOLIDS.filter((o) => o.id !== place.id && !o.id.startsWith(`${place.id}-`));
      const rand = seeded(40 + made);
      for (let n = 0; n < 6; n++) {
        const out = n % 2 === 1;
        const pts = laneDock(place, rand, { out });
        if (!pts) continue;
        made++;
        const [start, end] = out ? [pts[2], pts[0]] : [pts[0], pts[2]];
        const dist = (p) => Math.hypot(p[0] - place.at[0], p[1] - place.at[1], p[2] - place.at[2]);
        expect(dist(end), `${place.id} ${n}: on the body`).toBeLessThan(body * 1.1);
        expect(dist(end), `${place.id} ${n}: not inside it`).toBeGreaterThan(body * 0.99);
        expect(Math.abs(end[1] - place.at[1]), `${place.id} ${n}: high on one side`).toBeGreaterThan(body * 0.4);
        expect(dist(start), `${place.id} ${n}: from well out`).toBeGreaterThan(place.reach + 7);
        expect(clearance(pts, others), `${place.id} ${n}: clear of the rest`).toBeGreaterThan(0.5);
        // clear of the place itself until the last stretch (the first, launching)
        for (let i = 0; i <= 20; i++) {
          const k = out ? 0.35 + (i / 20) * 0.65 : (i / 20) * 0.65;
          expect(dist(bezier(pts, k)), `${place.id} ${n}: clear till the end`).toBeGreaterThan(body + 0.2);
        }
      }
    }
    expect(made).toBeGreaterThan(PLACES.filter(dockable).length * 3);
    expect(laneDock(PLACES.find((p) => p.id === 'maw'), seeded(1))).toBeNull();
  });

  it('shrinks a ship into the place over the last stretch, and grows one out of it over the first', () => {
    expect(dockScale('in', 0)).toBe(1);
    expect(dockScale('in', 0.5)).toBe(1);
    expect(dockScale('in', 0.95)).toBeGreaterThan(0);
    expect(dockScale('in', 0.95)).toBeLessThan(1);
    expect(dockScale('in', 1)).toBe(0);
    expect(dockScale('out', 0)).toBe(0);
    expect(dockScale('out', 0.05)).toBeGreaterThan(0);
    expect(dockScale('out', 0.5)).toBe(1);
    expect(dockScale(null, 0.99)).toBe(1);
  });
});

// Twelve level ships (heading k × 0.52, y k × 40 − 200), three of them
// beside a home planet at the disc's height and the rest out over the map,
// and what every lane maker gives each for a seeded rand of its own: written
// once from the code as it was before lanes came along the 3D nose, so a
// level ship's lanes are pinned to the last bit (-0 kept as '-0': JSON drops
// its sign, and toEqual tells it from 0)
const LEVEL = new URL('./fixtures/lanes-level.json', import.meta.url);
const levelShips = () =>
  Array.from({ length: 12 }, (_, k) => {
    const by = k >= 4 && k <= 6 ? ORDER[k - 4] : null;
    const [x, z] = by ? [POSITIONS[by][0] + REACH[by] + 24, POSITIONS[by][2] + 6] : [Math.cos(k * 1.3) * (400 + k * 300), Math.sin(k * 1.3) * (400 + k * 300)];
    return { x, y: k * 40 - 200, z, heading: k * 0.52, pitch: 0, bank: 0, speed: k * 25 };
  });
// The places the fixture's lanes are laid from, picked as they were when it was written: every place but
// one added since (Lodestar, the Star Wars gate's sun). Two have moved since, so their worlds go round a sun
// (2026-12-06, decisions/2026-12-06-every-world-goes-round-a-sun.md): Hero Reach, Marvel's neighbourhood,
// 2,500 further from its sector's face, its solids with it, and Glacia out past Aurelia. A lane is laid
// about its place, so each lane of theirs is the fixture's own moved as far as its place moved, to the
// last bit (`moved` below). And the worlds grew half again on 2026-12-08 (scale.js's WORLD_SCALE), Glacia
// with them: a lane laid about a world is laid by its reach, so the lanes laid about one of those, its
// local, departing and docking lanes (Marvel's, Travel's, Music's, Rick and Morty's, the Caribbean's,
// Glacia's, Middle-earth's), and those alone, were taken again that day, stored as before their place
// moved; every lane laid about the ship came out as it was.
// And the home system grew about its bigger sun on 2026-12-09 (scale.js's SUN_SCALE): the lanes laid
// about a station (Home's, Terminal's, Resume's) and about the three ships parked inside the home system
// (the fifth, sixth and seventh, 150 to 220 from the sun, now by the ring), and those alone, were taken
// again that day; every other lane came out as it was.
// And a meteor storm's rocks grew by ROCK_SCALE later that day (meteors.js), the band ahead its lane is
// laid in deepening with them (lanes.js's METEORS): every ship's meteor lane but the sixth's, whose stream
// came out where it was, and those alone, were taken again then.
// And the stations' ring moved out of the sun's glow on 2026-12-12 (layout.js's RING_OUT, 1.87 of the sun's
// radius to 2.6): the lanes laid about a station (the first, second and eleventh ships' local, departing and
// docking lanes, the twelfth's docking) and every lane of the three ships parked by the ring (the fifth, sixth
// and seventh), and those alone, were taken again that day; every other lane came out as it was.
// And the Vault was put out in the Core on 2026-12-13 (deep.js): a place added, as Lodestar was, so the
// fixture's ships pick the places they always did; no lane was taken again.
// And the packs came in further out on 2026-12-13 (hunterRules.js's ENTRY: past their guns' reach, the
// living cast's lane B): every ship's three entries, and those alone, were taken again that day; every
// lane came out as it was.
// The six suns added on 2026-12-14 leave the fixture's picks unchanged.
// Of its places, only the Caribbean moved, to its orbit round Maris.
// Its x crossed 2^17. The sixth ship’s dockIn end and dockOut control
// differ by one ULP there. Only those two x values were taken again,
// stored less the translation as for the worlds above.
// And Earth, the travel world, went home on 2026-12-14, to the middle of the stations' ring (layout.js's EARTH,
// the real-galaxy lane): the lanes laid about it, the fourth ship's local and departing lanes, and those alone,
// were taken again that day, stored where they are laid now; every other lane came out as it was.
// And the Curve's worlds were drawn at their own worlds' sizes on 2026-12-16 (universes.js's MOONS, the size audit),
// their spiral spread to keep them apart (layout.js's SECTOR_STEP and SECTOR_HEIGHT): the lanes laid about one of
// them (the fifth and sixth ships' local and departing lanes, the seventh to tenth ships' docking lanes), and those
// alone, were taken again that day; every other lane came out as it was.
// And the home stations grew to their true size on 2026-12-17, their ring out to 1,600 (layout.js's RING, by the
// sky's rule): the lanes laid about a station (the first, second and eleventh ships' local, departing and docking
// lanes, the twelfth's docking) and every lane of the three ships parked inside the home system (the fifth, sixth
// and seventh), and those alone, were taken again that day; every other lane came out as it was.
const ADDED = new Set(['lodestar', 'vault', 'brio', 'volt', 'auryn', 'laurel', 'maris', 'solano']);
// (the Veil and the Cradle, 2026-12-16: at their true sizes they lie alone in open space, open nebulae, deep.js's
// `open`; each moved from where its neighbourhood held it, the Veil from (-272800, -250, 119200) and the Cradle from
// (-58000, 175, 295000), to the real-galaxy lane's points)
const MOVED = { marvel: [2500, 0, 0], glacia: [4530, 0, 1218], caribbean: [4156, 0, 5610], veil: [-117200, 0, -44200], cradle: [-57000, 0, -5000] };
const THEN = PLACES.filter((p) => !ADDED.has(p.id));
// the fixture's lanes for ship k, those laid by a place that has moved since moved with it
// (rows retaken, each because the place that laid it changed more than its place: ship 7's departure from the
// Cradle, 2026-12-16, which reaches past the cloud's edge, and the cloud grew from 6,000 to 54,500 at its true size)
const RETAKEN = { 7: { depart: [[-113969.94397253009, 171.0301837336878, 289574.0034184663], [-114234.43116105045, 165.61811505333432, 289618.470654967], [-114498.91834957081, 165.61811505333432, 289662.93789146765]] } };
const moved = (want) =>
  want.map((lanes, k) => {
    const docks = THEN.filter(dockable);
    const by = { local: THEN[(k * 5) % THEN.length].id, depart: THEN[(k * 5) % THEN.length].id, dockIn: docks[(k * 3) % docks.length].id, dockOut: docks[(k * 3) % docks.length].id };
    const out = { ...lanes };
    for (const [key, id] of Object.entries(by)) if (MOVED[id] && out[key]) out[key] = out[key].map((p) => p.map((v, i) => v + MOVED[id][i]));
    return { ...out, ...RETAKEN[k] };
  });
const levelLanes = () => {
  const docks = THEN.filter(dockable);
  return levelShips().map((ship, k) => {
    const r = (j) => seeded(1000 + k * 32 + j);
    const place = THEN[(k * 5) % THEN.length];
    const dock = docks[(k * 3) % docks.length];
    const out = {
      near: laneNear(ship, r(0)),
      convoy: convoyLane(ship, r(1)),
      meteors: meteorLane(ship, r(2)),
      cross: flybyLane(ship, r(3), { cross: true }),
      pass: flybyLane(ship, r(4), { cross: false }),
      rift: riftSpot(ship, r(5)),
      mines: minefieldLane(ship, r(6)),
      local: laneLocal(place, r(7), { high: k % 2 === 1 }),
      depart: laneDepart(place, r(8)),
      dockIn: laneDock(dock, r(9)),
      dockOut: laneDock(dock, r(10), { out: true }),
    };
    [{ ahead: true, lead: k * 10 }, {}, { portal: true }].forEach((mode, j) => {
      out[`entry${j}`] = [0, 1, 2, 3].map((i) => entryPoint(ship, i, 4, { ...mode, rand: r(11 + j * 4 + i), solids: SOLIDS }));
    });
    return out;
  });
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const xyz = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
const off = (p, s) => [xyz(p)[0] - (s.x ?? s[0]), xyz(p)[1] - (s.y ?? s[1]), xyz(p)[2] - (s.z ?? s[2])];
const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
// how much of the way from the ship to p is along its nose (1: dead ahead)
const noseShare = (s, p) => dot(off(p, s), noseOf(s)) / Math.hypot(...off(p, s));
// ships climbing all but straight up on the pulse drive (and one diving, a
// hundred million out, and one climbing gently), far out where nothing
// hand-made is
const CLIMBING = [
  ...Array.from({ length: 5 }, (_, k) => ({ x: 3e5 + k * 7000, y: 5e4 - k * 9000, z: -2e5, heading: k * 1.1, pitch: 1.5, bank: k * 0.3, speed: SHIP.pulse })),
  { x: 1e8, y: 2e7, z: -3e7, heading: 2.2, pitch: -1.5, bank: -0.4, speed: SHIP.pulse },
  { x: -4e5, y: 9e4, z: 6e5, heading: -0.6, pitch: 0.7, bank: 0.5, speed: SHIP.pulse },
];
const keepSign = (k, v) => (Object.is(v, -0) ? '-0' : v);
const readSign = (k, v) => (v === '-0' ? -0 : v);

describe('in three dimensions', () => {
  it('gives a level ship exactly the lanes, spots and packs it always has', () => {
    // (written once, from the code before the 3D nose; never rewritten)
    if (!existsSync(LEVEL) && process.env.LANES_WRITE) writeFileSync(LEVEL, `${JSON.stringify(levelLanes(), keepSign)}\n`);
    const want = JSON.parse(readFileSync(LEVEL, 'utf8'), readSign);
    expect(want).toHaveLength(12);
    expect(levelLanes()).toEqual(moved(want));
  });

  it('knows ahead, right and up: for a level ship exactly from forward(), for a pitched one along its nose', () => {
    for (let k = 0; k < 12; k++) {
      const [fx, fz] = forward(k * 0.52);
      expect(noseFrame({ heading: k * 0.52, pitch: 0 })).toEqual({ f: [fx, 0, fz], r: [-fz, 0, fx], u: [0, 1, 0] });
    }
    for (const heading of [0, 0.52, 2.6, -1.9]) {
      const ship = { heading, pitch: 1.4, bank: 0.7 };
      const { f, r, u } = noseFrame(ship);
      expect(f).toEqual(noseOf(ship));
      for (const [a, b] of [[f, r], [f, u], [r, u]]) expect(Math.abs(dot(a, b))).toBeLessThan(1e-12);
      for (const v of [f, r, u]) expect(Math.hypot(...v)).toBeCloseTo(1, 12);
      expect(r[1]).toBe(0); // (its right stays level, whatever its roll)
      expect(u[1]).toBeGreaterThan(0); // (and its top is up, not down)
      // all but straight up, its right is the level one's
      const [fx, fz] = forward(heading);
      expect(noseFrame({ heading, pitch: 1.5705 }).r).toEqual([-fz, 0, fx]);
    }
  });

  it('puts lanes, spots and packs ahead along a climbing or diving nose, all but straight up too, on the pulse drive', () => {
    for (const [k, ship] of CLIMBING.entries()) {
      for (let j = 0; j < 8; j++) {
        const r = () => seeded(500 + k * 40 + j);
        const near = laneNear(ship, r());
        const convoy = convoyLane(ship, r());
        const cross = flybyLane(ship, r(), { cross: true });
        const meteors = meteorLane(ship, r());
        const mines = minefieldLane(ship, r());
        const rift = riftSpot(ship, r());
        const ahead = [0, 1, 2, 3].map((i) => entryPoint(ship, i, 4, { ahead: true, rand: r() }));
        const portal = [0, 1, 2, 3].map((i) => entryPoint(ship, i, 4, { portal: true, rand: r() }));
        const behind = [0, 1, 2, 3].map((i) => entryPoint(ship, i, 4, { rand: r() }));
        const front = { near: [near?.[0]], convoy: [convoy?.[0]], cross: [cross && bezier(cross, 0.5)], meteors: [meteors && mid(meteors)], mines: [mines && mid(mines)], rift: [rift], ahead, portal };
        for (const [name, ps] of Object.entries(front)) {
          for (const p of ps) {
            expect(p, `${name} ${k} ${j}`).toBeTruthy();
            expect(noseShare(ship, p), `${name} ${k} ${j}`).toBeGreaterThan(0.5);
          }
        }
        for (const p of behind) expect(noseShare(ship, p), `behind ${k} ${j}`).toBeLessThan(-0.5);
        // a flyby passes as close beside a climbing ship as beside a level one
        const pass = flybyLane(ship, r(), { cross: false });
        let closest = Infinity;
        for (let i = 0; i <= 100; i++) closest = Math.min(closest, Math.hypot(...off(bezier(pass, i / 100), ship)));
        expect(closest, `pass ${k} ${j}`).toBeGreaterThan(0.7);
        expect(closest, `pass ${k} ${j}`).toBeLessThan(2.4);
      }
    }
  });

  it('clears whatever solid it is given by its own margin, level or climbing, or gives nothing', () => {
    const clearOfAll = (gap) => (p, solids) => solids.every((o) => Math.hypot(...off(o.at, xyz(p))) >= o.r + gap - 1e-9);
    const MAKERS = {
      near: [(s, rand, solids) => laneNear(s, rand, solids), (o) => bezier(o, 0.5), (o, solids) => clearance(o, solids) > 2],
      convoy: [(s, rand, solids) => convoyLane(s, rand, solids), (o) => bezier(o, 0.5), (o, solids) => clearance(o, solids) > 1.5],
      meteors: [(s, rand, solids) => meteorLane(s, rand, solids), mid, (o, solids) => clearance([o[0], mid(o), o[1]], solids) > 6],
      cross: [(s, rand, solids) => flybyLane(s, rand, { cross: true }, solids), (o) => bezier(o, 0.5), (o, solids) => clearance(o, solids) > 0.6],
      pass: [(s, rand, solids) => flybyLane(s, rand, { cross: false }, solids), (o) => bezier(o, 0.5), (o, solids) => clearance(o, solids) > 0.6],
      mines: [(s, rand, solids) => minefieldLane(s, rand, solids), mid, (o, solids) => clearance([o[0], mid(o), o[1]], solids) > MINE.clear],
      rift: [(s, rand, solids) => riftSpot(s, rand, solids), (p) => p, clearOfAll(RIFT_R + 6)],
      ahead: [(s, rand, solids) => entryPoint(s, 0, 4, { ahead: true, rand, solids }), xyz, clearOfAll(2)],
      behind: [(s, rand, solids) => entryPoint(s, 0, 4, { rand, solids }), xyz, clearOfAll(2)],
      portal: [(s, rand, solids) => entryPoint(s, 0, 4, { portal: true, rand, solids }), xyz, clearOfAll(2)],
    };
    const ships = [{ x: 9000, y: 0, z: -9000, heading: 0.9, pitch: 0, speed: 40 }, CLIMBING[0], CLIMBING[5]];
    // a moon (r 30) or a rock (r 3) put where each would have gone: how many
    // still came, clear of it
    const made = { 30: {}, 3: {} };
    for (const r of [30, 3]) {
      for (const [name, [make, middle, clears]] of Object.entries(MAKERS)) {
        made[r][name] = 0;
        for (const [k, ship] of ships.entries()) {
          for (let j = 0; j < 6; j++) {
            const seed = 900 + k * 10 + j;
            const was = make(ship, seeded(seed), SOLIDS);
            expect(was, `${name} ${k} ${j}`).toBeTruthy(); // (nothing's there yet)
            const solids = [...SOLIDS, { id: 'E:1,0:0:0', at: middle(was), r }];
            const now = make(ship, seeded(seed), solids);
            if (!now) continue;
            made[r][name] += 1;
            expect(clears(now, solids), `${name} ${k} ${j}: r ${r}`).toBe(true);
          }
        }
      }
    }
    // (round a place, the same)
    const rounds = {
      local: [(p, rand, solids) => laneLocal(p, rand, {}, solids), (o, solids) => clearance(o, solids) > 0.6],
      depart: [(p, rand, solids) => laneDepart(p, rand, {}, solids), (o, solids) => clearance(o, solids) > 0.6],
      dock: [(p, rand, solids) => laneDock(p, rand, {}, solids), (o, solids, p) => clearance(o, solids.filter((s) => s.id !== p.id && !s.id.startsWith(`${p.id}-`))) > 0.6],
    };
    for (const [name, [make, clears]] of Object.entries(rounds)) {
      made[30][name] = 0;
      for (const [k, place] of PLACES.filter(dockable).slice(0, 6).entries()) {
        const seed = 700 + k;
        const was = make(place, seeded(seed), SOLIDS);
        if (!was) continue;
        const solids = [...SOLIDS, { id: 'E:1,0:0:0', at: bezier(was, 0.5), r: 30 }];
        const now = make(place, seeded(seed), solids);
        if (!now) continue;
        made[30][name] += 1;
        expect(clears(now, solids, place), `${name} ${place.id}`).toBe(true);
      }
    }
    // a rift, a pack and a minefield always find room past a moon, and a
    // lane round a place nearly always; the lanes that pass close by you
    // can't get round one that near (nothing flies), but they get round a
    // rock, all but the one passing right beside you, which it's in the way of
    for (const name of ['rift', 'ahead', 'behind', 'portal', 'mines']) expect(made[30][name], name).toBe(ships.length * 6);
    expect(made[30].local + made[30].depart + made[30].dock).toBeGreaterThan(12);
    for (const name of ['near', 'convoy', 'meteors', 'cross', 'mines', 'rift']) expect(made[3][name], name).toBe(ships.length * 6);
  });
});

describe('between ports', () => {
  // two of E:1,0's systems, at a moment of the shared clock: one with a
  // station and six planets, one with a station, a rig (out past its reach),
  // a fleet at anchor, a shipyard and its planets; the solids are what the
  // scene would have built there (star, planets, moons, the station, the
  // fleet's ships, the rig and the shipyard)
  const T = 4321;
  let systemsOf = [];
  beforeAll(() => {
    const sector = fullSector(UNIVERSE, 1, 0, 0);
    systemsOf = ['E:1,0:4', 'E:1,0:11'].map((id) => {
      const sys = sector.systems.find((x) => x.id === id);
      const zones = zonesAround(new Map([[sector.id, sector]]), sys.at);
      const { ports } = trafficHere({ zones, at: sys.at, crew: 'xwing', budget: BUDGET.mid, t: T });
      const rows = Object.values(sector.extras).flat().filter((row) => row.system === id);
      const solids = [
        ...bodiesAt(sys, T).map((b) => ({ id: b.id, at: b.at, r: b.r })),
        ...sector.stations.filter((st) => st.system === id).map((st) => ({ id: st.id, at: st.at, r: st.size })),
        ...rows.flatMap((row) => rowSolids(row)),
      ];
      return { sys, ports, solids };
    });
  }, 120000);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const along = (p, v, d) => {
    const l = Math.hypot(...v);
    return { x: p[0] + (v[0] / l) * d, y: p[1] + (v[1] / l) * d, z: p[2] + (v[2] / l) * d };
  };

  it('runs from beside one port to beside another, clear of everything there by 1', () => {
    let tried = 0;
    let made = 0;
    for (const { ports, solids } of systemsOf) {
      expect(ports.length).toBeGreaterThan(5);
      for (const [i, a] of ports.entries()) {
        for (const [j, b] of ports.entries()) {
          if (i === j) continue;
          tried += 1;
          const lane = portLane(a, b, null, seeded(300 + i * 16 + j), solids);
          if (!lane) continue;
          made += 1;
          const [p0, , p2] = lane.pts;
          expect(Math.hypot(...sub(p0, a.at)), `${a.id} to ${b.id}`).toBeGreaterThanOrEqual(a.reach + 6 - 1e-9);
          expect(Math.hypot(...sub(p0, a.at)), `${a.id} to ${b.id}`).toBeLessThanOrEqual(a.reach + 16 + 1e-9);
          expect(Math.hypot(...sub(p2, b.at)), `${a.id} to ${b.id}`).toBeGreaterThanOrEqual(b.reach + 6 - 1e-9);
          expect(Math.hypot(...sub(p2, b.at)), `${a.id} to ${b.id}`).toBeLessThanOrEqual(b.reach + 16 + 1e-9);
          // (looked at every unit or so of the way, not every fortieth of it)
          expect(clearance(lane.pts, solids, Math.ceil(laneLength(lane.pts))), `${a.id} to ${b.id}`).toBeGreaterThan(1);
          expect(lane.k0).toBeNull(); // (no ship to be seen by)
        }
      }
    }
    // (nearly every pair finds a way round the star and the planets between)
    expect(made / tried).toBeGreaterThan(0.9);
  });

  it('starts a group where the ship will see it: near, but not on top of it, and nowhere when the ship is far off', () => {
    let seen = 0;
    for (const { ports, solids } of systemsOf) {
      for (let k = 0; k + 1 < ports.length; k++) {
        const [a, b] = [ports[k], ports[k + 1]];
        const lane = portLane(a, b, null, seeded(77 + k), solids);
        if (!lane) continue;
        const middle = bezier(lane.pts, 0.5);
        // (square to the lane's own plane, so the middle is its nearest point)
        const normal = cross(sub(lane.pts[1], lane.pts[0]), sub(lane.pts[2], lane.pts[0]));
        const near = along(middle, normal, 120);
        const here = portLane(a, b, near, seeded(77 + k), solids);
        expect(here.pts).toEqual(lane.pts);
        const d = Math.hypot(...sub(bezier(here.pts, here.k0), [near.x, near.y, near.z]));
        expect(d, `${a.id} to ${b.id}`).toBeGreaterThanOrEqual(PORT_NEAR[0]);
        expect(d, `${a.id} to ${b.id}`).toBeLessThanOrEqual(PORT_NEAR[1]);
        expect(portLane(a, b, along(middle, normal, 5000), seeded(77 + k), solids).k0).toBeNull();
        seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(8);
    expect(PORT_NEAR).toEqual([60, 300]);
  });
});
