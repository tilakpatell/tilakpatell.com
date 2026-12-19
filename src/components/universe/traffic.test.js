/* global process */
// The traffic's life, in Node: the models are stand-ins (a group each), the
// fleet a fake, and Math.random seeded, so what flies is the same every run.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { solidHull } from '../../data/hulls';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: { starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'], rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'] },
}));

const { createTraffic, kindsFor } = await import('./traffic');
const { SIDES } = await import('./sides');
const { PLACES } = await import('./deep');
const { SOLIDS, forward } = await import('./ship');
const { PORT_NEAR, dockable } = await import('./lanes');

// a seeded random, in place of Math.random
const seeded = (seed = 7) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
let random;
beforeEach(() => {
  random = vi.spyOn(Math, 'random').mockImplementation(seeded(11));
});
afterEach(() => random.mockRestore());

// a fleet of stand-ins, remembering every model it made and its kind
function fakeFleet() {
  const made = [];
  return {
    made,
    has: () => true,
    loaded: () => false,
    want() {},
    make(kind) {
      const m = { kind, group: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), update() {}, dispose() {} };
      made.push(m);
      return m;
    },
  };
}
const DT = 0.1;
const planet = PLACES.find((p) => p.kind === 'planet' && dockable(p));
const body = SOLIDS.find((o) => o.id === planet.id).r;
const parked = { x: planet.at[0] + planet.reach + 5, y: planet.at[1], z: planet.at[2], heading: 0, speed: 0 };
const planetSide = parked;
const setup = () => {
  const fleet = fakeFleet();
  const parent = new THREE.Group();
  const traffic = createTraffic(parent, { fleet });
  traffic.setCrew('xwing');
  return { fleet, parent, traffic };
};
// the model whose group is where a group's lead is
const leadOf = (fleet, g) => fleet.made.find((m) => m.group.parent && g.lead && m.group.position.distanceTo(new THREE.Vector3(...g.lead)) < 0.05);

describe('coming in to land, and launching', () => {
  it('brings the ordinary ships down on to the place you are at, shrinking into it, and launches others out of it', () => {
    const { traffic } = setup();
    const dist = (p) => Math.hypot(p[0] - planet.at[0], p[1] - planet.at[1], p[2] - planet.at[2]);
    const last = new Map(); // a group on a dock lane → how it was last seen
    const landed = [];
    const launched = [];
    const firstSeen = new Set();
    let t = 0;
    for (let i = 0; i < 6000; i++) {
      t += DT;
      traffic.update(DT, t, planetSide);
      const now = new Set();
      for (const g of traffic.groups) {
        if (!g.dock) continue;
        now.add(g.id);
        if (g.dock === 'out' && !firstSeen.has(g.id)) {
          firstSeen.add(g.id);
          launched.push({ first: dist(g.lead), t: g.t, kind: g.kind });
        }
        last.set(g.id, { dock: g.dock, at: dist(g.lead), t: g.t, kind: g.kind });
      }
      // the ones gone since the last frame: landed (or flown on, launching)
      for (const [id, v] of last) {
        if (now.has(id)) continue;
        if (v.dock === 'in') landed.push(v);
        last.delete(id);
      }
    }
    expect(landed.length).toBeGreaterThan(2);
    expect(launched.length).toBeGreaterThan(2);
    for (const l of landed) {
      // the last it was seen: at the end of its lane, on the body
      expect(l.t).toBeGreaterThan(0.98);
      expect(l.at).toBeLessThan(body * 1.1 + 1.5);
    }
    for (const l of launched) {
      // the first it was seen: on the body, at the start of its lane
      expect(l.t).toBeLessThan(0.02);
      expect(l.first).toBeLessThan(body * 1.1 + 1.5);
    }
    // only the ordinary ships land
    expect([...landed, ...launched].every((l) => ['freighter', 'transport', 'corvette'].includes(l.kind))).toBe(true);
  });

  it('draws a landing ship shrinking to nothing on the body, and a launching one growing out of it', () => {
    const { fleet, traffic } = setup();
    let small = 0;
    let t = 0;
    for (let i = 0; i < 6000; i++) {
      t += DT;
      traffic.update(DT, t, parked);
      for (const g of traffic.groups) {
        if (!(g.dock === 'in' && g.t > 0.99) && !(g.dock === 'out' && g.t < 0.01)) continue;
        const m = leadOf(fleet, g);
        if (!m) continue;
        small += 1;
        expect(m.group.scale.x / (m.fit ?? 1)).toBeLessThan(0.15 * 1.8); // (a fraction of its size: the biggest is 1.8 across)
      }
    }
    expect(small).toBeGreaterThan(0);
  });

  it('docks at the station you are by, in the home system', () => {
    const { fleet, traffic } = setup();
    const station = PLACES.find((p) => p.kind === 'station');
    const r = SOLIDS.find((o) => o.id === station.id).r;
    const by = { x: station.at[0] + station.reach + 4, y: station.at[1], z: station.at[2], heading: 0, speed: 0 };
    const near = (p) => Math.hypot(p.x - station.at[0], p.y - station.at[1], p.z - station.at[2]);
    let landed = 0;
    let t = 0;
    for (let i = 0; i < 6000; i++) {
      t += DT;
      traffic.update(DT, t, by);
      for (const g of traffic.groups) {
        if (g.dock !== 'in' || g.t < 0.995) continue;
        const m = leadOf(fleet, g);
        if (m && near(m.group.position) < r * 1.1 + 1.5) landed += 1;
      }
    }
    expect(landed).toBeGreaterThan(0);
  });

  it('never has one on a dock lane while you are out in the open', () => {
    const { traffic } = setup();
    const open = { x: 0, y: 300, z: -3000, heading: 0, speed: 5 };
    let t = 0;
    for (let i = 0; i < 1500; i++) {
      t += DT;
      traffic.update(DT, t, open);
      expect(traffic.groups.some((g) => g.dock)).toBe(false);
    }
  });
});

describe('a wing past you', () => {
  it('peels apart behind you, each away to its own side', () => {
    let grew = 0;
    for (const seed of [3, 5, 11, 17]) {
      random.mockImplementation(seeded(seed));
      const { traffic } = setup();
      const ship = { x: 0, y: 300, z: -3000, heading: 0, speed: 5 };
      traffic.soon('xwing', false);
      let id = null;
      let before = null;
      let after = null;
      let t = 0;
      for (let i = 0; i < 1200 && after === null; i++) {
        t += DT;
        traffic.update(DT, t, ship);
        const g = id === null ? traffic.groups.find((x) => x.flyby && x.kind === 'xwing') : traffic.groups.find((x) => x.id === id);
        if (!g) continue;
        id = g.id;
        expect(g.peel).toBe(true);
        // each to its own side: some one way, some the other
        const sides = new Set(g.peels.map((p) => Math.sign(p[0])));
        expect(sides.size).toBe(2);
        if (g.ships.length < 2) break;
        // the spread of this wing's own ships, and which way each is off its leader
        const spread = Math.max(...g.ships.map((a) => Math.max(...g.ships.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))));
        if (g.t > 0.3 && g.t < 0.45 && before === null) before = spread;
        if (g.t > 0.93) after = spread;
      }
      if (before !== null && after !== null) {
        expect(after, `seed ${seed}`).toBeGreaterThan(before + 3);
        grew += 1;
      }
    }
    expect(grew).toBeGreaterThan(1);
  });
});

describe('a fight nearby', () => {
  // how far along its lane the flyby freighter gets in a while, with a fight
  // on or not, the ship `off` from it: the same run each time
  const progress = (fight, off = 2) => {
    random.mockImplementation(seeded(11));
    const { traffic } = setup();
    traffic.soon('freighter', true);
    let t = 0;
    let g = null;
    for (let i = 0; i < 600 && !g; i++) {
      t += DT;
      traffic.update(DT, t, parked);
      g = traffic.groups.find((x) => x.flyby && x.kind === 'freighter');
    }
    expect(g).toBeTruthy();
    const id = g.id;
    const t0 = g.t;
    const near = { ...parked, x: g.lead[0] + off, y: g.lead[1], z: g.lead[2] };
    let flee = 0;
    for (let i = 0; i < 50; i++) {
      t += DT;
      traffic.update(DT, t, near, { fight });
      flee = traffic.groups.find((x) => x.id === id)?.flee ?? flee;
    }
    return { gone: (traffic.groups.find((x) => x.id === id)?.t ?? 1) - t0, flee };
  };
  it('sends the ordinary ships near you running: faster, once they get going', () => {
    const calm = progress(false);
    const running = progress(true);
    expect(calm.flee).toBe(0);
    expect(running.flee).toBeGreaterThan(0.9);
    expect(running.gone).toBeGreaterThan(calm.gone * 1.5);
  });

  it('leaves the ones far off alone, and the fighters, and the ones landing', () => {
    expect(progress(true, 100).flee).toBe(0);
    // a wing of fighters past you, in a fight
    random.mockImplementation(seeded(11));
    const { traffic } = setup();
    traffic.soon('xwing', false);
    let t = 0;
    let most = 0;
    let docking = 0;
    for (let i = 0; i < 3000; i++) {
      t += DT;
      traffic.update(DT, t, parked, { fight: true });
      for (const g of traffic.groups) {
        if (g.kind === 'xwing') most = Math.max(most, g.flee);
        if (g.dock) {
          docking += 1;
          expect(g.flee).toBe(0);
        }
      }
    }
    expect(most).toBe(0);
    expect(docking).toBeGreaterThan(0);
  });
});

describe('a ship near a planet', () => {
  it('is never drawn inside it: landing, launching, leaving or coming in', () => {
    const { fleet, traffic } = setup();
    let seen = 0;
    let t = 0;
    for (let i = 0; i < 6000; i++) {
      t += DT;
      traffic.update(DT, t, parked);
      for (const m of fleet.made) {
        if (!m.group.parent || m.group.scale.x / Math.max(1e-6, m.group.scale.x) === 0) continue;
        const shown = m.group.scale.x * (m.fit ?? 1) > 0; // (its scale is size × fit × how much of it shows)
        if (!shown) continue;
        const d = Math.hypot(m.group.position.x - planet.at[0], m.group.position.y - planet.at[1], m.group.position.z - planet.at[2]);
        // a ship more than a sliver big is outside the body
        const grown = m.group.scale.x / (m.fit ?? 1);
        if (grown > 0.05) {
          seen += 1;
          expect(d).toBeGreaterThan(body * 0.98);
        }
      }
    }
    expect(seen).toBeGreaterThan(1000);
  });

  it('can’t be shot while it’s too small to see', () => {
    const { traffic } = setup();
    let t = 0;
    let tried = 0;
    for (let i = 0; i < 6000 && tried < 20; i++) {
      t += DT;
      traffic.update(DT, t, parked);
      for (const g of traffic.groups) {
        if (!(g.dock === 'out' && g.t < 0.01) && !(g.dock === 'in' && g.t > 0.995)) continue;
        const [x, y, z] = g.lead;
        tried += 1;
        expect(traffic.hit({ x: x - 2, y, z }, { x: x + 2, y, z })).toBeNull();
      }
    }
    expect(tried).toBeGreaterThan(0);
  });
});

describe('the weave', () => {
  it('never jumps as a fight comes and goes, however long the map has been open', () => {
    const { fleet, traffic } = setup();
    traffic.soon('freighter', true);
    let t = 900; // (a quarter of an hour in)
    const step = (fight, n) => {
      let most = 0;
      const was = new Map();
      for (let i = 0; i < n; i++) {
        t += 1 / 60;
        const near = traffic.groups.find((x) => x.kind === 'freighter')?.lead;
        traffic.update(1 / 60, t, near ? { ...parked, x: near[0] + 2, y: near[1], z: near[2] } : parked, { fight });
        for (const m of fleet.made) {
          if (!m.group.parent) continue;
          const p = was.get(m);
          if (p) most = Math.max(most, Math.abs(m.group.position.y - p));
          was.set(m, m.group.position.y);
        }
      }
      return most;
    };
    step(false, 120);
    expect(step(true, 240)).toBeLessThan(0.25); // (a freighter, flying and weaving, moves a fraction of a unit up or down in a frame)
    expect(step(false, 240)).toBeLessThan(0.25);
  });
});

describe('a convoy', () => {
  it('is a longer column now, with an escort at each end and one in the middle when it is long', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      random.mockImplementation(seeded(seed));
      const { fleet, traffic } = setup();
      expect(traffic.convoy(parked, SIDES.starwars)).toBe(true);
      const kinds = fleet.made.map((m) => m.kind);
      const escorts = kinds.filter((k) => k === 'xwing').length;
      const freight = kinds.length - escorts;
      expect(freight).toBeGreaterThanOrEqual(4);
      expect(freight).toBeLessThanOrEqual(7);
      expect(escorts).toBe(freight >= 6 ? 3 : 2);
      if (freight >= 6) {
        expect(kinds[4]).toBe('xwing'); // (the middle one, after three freighters)
        expect(kinds.slice(1, 4).every((k) => k !== 'xwing')).toBe(true);
      }
      expect(kinds[0]).toBe('xwing');
      expect(kinds[kinds.length - 1]).toBe('xwing');
      // where they fly: one at the front and one at the back, on either side
      const [g] = traffic.groups;
      expect(Math.abs(g.offsets[0][2])).toBe(0);
      const last = g.offsets[g.offsets.length - 1];
      const tail = Math.min(...g.offsets.filter((o, i) => kinds[i] !== 'xwing').map((o) => o[2]));
      expect(last[2]).toBeLessThanOrEqual(tail + 0.6 + 1e-9);
      // each escort the other side from the one before it
      const sides = g.offsets.filter((o, i) => kinds[i] === 'xwing').map((o) => Math.sign(o[0]));
      for (let i = 1; i < sides.length; i++) expect(sides[i]).not.toBe(sides[i - 1]);
    }
  });
});

// A convoy out in the generated universe: between two of a system's ports
// (events/life.js's), on a lane between them (lanes.js's portLane), from the
// point of it nearest you; 50,000 over home, where nothing of the map's is.
describe('a convoy between ports', () => {
  const at = [0, 50000, 0];
  const ship = { x: at[0], y: at[1], z: at[2], heading: 0, speed: 0 };
  const a = { id: 'a', at: [at[0] - 600, at[1], at[2] - 150], reach: 40 };
  const b = { id: 'b', at: [at[0] + 600, at[1], at[2] - 150], reach: 40 };
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const MAX = 18; // (traffic.js's groups at once, not on a phone)

  it('flies a column on a lane between two of them, from where you see it to beside the other', () => {
    for (const seed of [1, 2, 3, 4]) {
      random.mockImplementation(seeded(seed));
      const { traffic } = setup();
      expect(traffic.convoyAt()).toBeNull();
      expect(traffic.convoy(ship, SIDES.starwars, { ports: [a, b], solids: [] })).toBe(true);
      const [g] = traffic.groups;
      expect(g.event).toBe('convoy');
      expect(g.offsets.length).toBeGreaterThanOrEqual(6); // (the column, its escort with it)
      const start = traffic.convoyAt();
      let first = null;
      const near = { a: Infinity, b: Infinity };
      for (let t = 0; t < 2000; t += 1) {
        traffic.update(1, t, null);
        const lead = traffic.groups.find((x) => x.id === g.id)?.lead;
        if (!lead) break;
        first ??= lead;
        near.a = Math.min(near.a, len(lead, a.at));
        near.b = Math.min(near.b, len(lead, b.at));
      }
      expect(len(start, at), `seed ${seed}`).toBeLessThan(PORT_NEAR[1] + 100);
      expect(len(first, start), `seed ${seed}`).toBeLessThan(5);
      expect(Math.min(near.a, near.b), `seed ${seed}`).toBeLessThan(a.reach + 25);
      expect(traffic.convoyAt()).toBeNull();
    }
  });

  it('always has room, past the everyday cap', () => {
    const { traffic } = setup();
    for (let i = 0; i < MAX; i++) expect(traffic.convoy(ship, SIDES.starwars, { solids: [] })).toBe(true);
    expect(traffic.groups).toHaveLength(MAX);
    expect(traffic.convoy(ship, SIDES.starwars, { ports: [a, b], solids: [] })).toBe(true);
    expect(traffic.groups).toHaveLength(MAX + 1);
  });

  it('with fewer than two ports, flies as it does with none', () => {
    const run = (o) => {
      random.mockImplementation(seeded(5));
      const { traffic } = setup();
      expect(o ? traffic.convoy(ship, SIDES.starwars, o) : traffic.convoy(ship, SIDES.starwars)).toBe(true);
      random.mockImplementation(seeded(9));
      traffic.update(DT, 0, ship);
      return traffic.groups;
    };
    expect(run({ ports: [a], solids: SOLIDS })).toEqual(run(null));
  });

  it('keeps clear of the solids it is given, and gives up only with no room anywhere', () => {
    // (a small planet just ahead and to the right: a column past you on that side would go through it)
    const planet = { id: 'p', at: [at[0] + 10, at[1], at[2] - 5], r: 6 };
    const nearest = (solids, seed) => {
      random.mockImplementation(seeded(seed));
      const { traffic } = setup();
      expect(traffic.convoy(ship, SIDES.starwars, { solids })).toBe(true);
      const [g] = traffic.groups;
      let d = Infinity;
      for (let t = 0; t < 200; t += 0.5) {
        traffic.update(0.5, t, null);
        const lead = traffic.groups.find((x) => x.id === g.id)?.lead;
        if (!lead) break;
        d = Math.min(d, len(lead, planet.at));
      }
      return d;
    };
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(seeds.some((seed) => nearest([], seed) < planet.r)).toBe(true); // (it is in the way)
    for (const seed of seeds) expect(nearest([planet], seed), `seed ${seed}`).toBeGreaterThan(planet.r);
    // (inside one, with no room anywhere: nothing)
    expect(setup().traffic.convoy(ship, SIDES.starwars, { solids: [{ id: 'q', at, r: 5000 }] })).toBe(false);
  });

  it('never flies into a port, on its way in or its way out', () => {
    // (two stations, as zones.js gives their reach and the frame's solids their bodies:
    // a lane's end is just past a port's reach, and a run on straight from it can go in)
    let inside = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const size = 18 + (seed % 7) * 3;
      const ports = [-1, 1].map((s, i) => ({ id: `s${i}`, at: [at[0] + s * 260, at[1], at[2] - 120], reach: 1.5 * size, r: size }));
      random.mockImplementation(seeded(seed));
      const { traffic } = setup();
      expect(traffic.convoy(ship, SIDES.starwars, { ports, solids: ports.map(({ id, at: p, r }) => ({ id, at: p, r })) })).toBe(true);
      const [g] = traffic.groups;
      let deepest = -Infinity;
      for (let t = 0; t < 400; t += 0.25) {
        traffic.update(0.25, t, null);
        const now = traffic.groups.find((x) => x.id === g.id);
        if (!now) break;
        for (const p of now.ships) for (const o of ports) deepest = Math.max(deepest, o.r - len(p, o.at));
      }
      if (deepest > 0) inside += 1;
    }
    expect(inside).toBe(0);
  });
});

describe('your standing', () => {
  it('sends the ordinary ships running from a pilot they fear, fight or no fight', () => {
    const { traffic, fleet } = setup();
    const ship = { ...parked };
    let fledFeared = false;
    let fledCalm = false;
    // (long enough for a lane's ship to come by, at the ship's pace)
    for (let t = 0; t < 150; t += DT) {
      traffic.update(DT, t, ship, { fight: false, feared: true });
      if (traffic.groups.some((g) => g.flee > 0.5 && fleet.made.length)) fledFeared = true;
    }
    const calm = setup();
    for (let t = 0; t < 150; t += DT) {
      calm.traffic.update(DT, t, ship, { fight: false, feared: false });
      if (calm.traffic.groups.some((g) => g.flee > 0.5)) fledCalm = true;
    }
    expect(fledFeared).toBe(true);
    expect(fledCalm).toBe(false);
  });

  it('has a patrol of the law passing a wanted pilot report them, once a patrol, and never a pilot in good standing', () => {
    const { traffic } = setup();
    const ship = { ...parked };
    const spotted = [];
    let groups = 0;
    for (let t = 0; t < 240; t += DT) {
      if (t % 20 < DT / 2) traffic.soon('tie'); // (a patrol brought past you now and then)
      for (const e of traffic.update(DT, t, ship, { wanted: true })) if (e.type === 'spotted') spotted.push(e);
      groups = Math.max(groups, traffic.groups.length);
    }
    expect(groups).toBeGreaterThan(0);
    expect(spotted.length).toBeGreaterThan(0);
    for (const e of spotted) {
      expect(e.faction).toBe('empire');
      expect(SIDES.starwars.factions.empire.kinds.map(([k]) => k)).toContain(e.kind);
    }
    const clean = setup();
    for (let t = 0; t < 240; t += DT) {
      if (t % 20 < DT / 2) clean.traffic.soon('tie');
      for (const e of clean.traffic.update(DT, t, ship, { wanted: false })) expect(e.type).not.toBe('spotted');
    }
  });

  it('says who is near enough to witness something, the law among them, the same ship frame to frame', () => {
    const { traffic } = setup();
    const ship = { ...parked };
    let seen = null;
    let law = false;
    let civil = false;
    for (let t = 0; t < 120 && !(law && civil); t += DT) {
      if (t % 10 < DT / 2) traffic.soon(t % 20 < 10 ? 'tie' : 'freighter');
      traffic.update(DT, t, ship, {});
      const near = traffic.near(ship, 40);
      for (const n of near) {
        if (n.law) law = true;
        if (n.civil) civil = true;
        if (n.law) expect(SIDES.starwars.factions.empire.kinds.map(([k]) => k)).toContain(n.kind);
      }
      if (near.length && !seen) seen = near[0].ref;
      if (seen && near.length && near.some((n) => n.ref === seen)) expect(near.find((n) => n.ref === seen).kind).toBe(seen.kind);
    }
    expect(law).toBe(true);
    expect(civil).toBe(true);
    expect(traffic.near(ship, 0)).toEqual([]);
  });
});

describe('as bodies for ship contact', () => {
  // flies traffic past you until one of `pick` is near, and answers the bodies then
  const until = (traffic, ship, pick) => {
    for (let t = 0; t < 120; t += DT) {
      if (t % 10 < DT / 2) traffic.soon(t % 20 < 10 ? 'tie' : 'freighter');
      traffic.update(DT, t, ship, {});
      const bodies = traffic.bodies(ship, 40);
      if (bodies.some(pick)) return bodies;
    }
    return [];
  };

  it('answers the small ships near you, the law among them, as near tells them', () => {
    const { traffic } = setup();
    const ship = { ...parked };
    const law = until(traffic, ship, (b) => b.side === 'law').find((b) => b.side === 'law');
    expect(law).toBeTruthy();
    expect(law.key).toMatch(/^t:\d+:\d+$/);
    expect(SIDES.starwars.factions.empire.kinds.map(([k]) => k)).toContain(law.kind);
    expect(law.size).toBeLessThanOrEqual(2);
    for (const k of 'xyz') expect(law.at[k]).toEqual(expect.any(Number));
    const civil = until(traffic, ship, (b) => b.side === 'civil').find((b) => b.side === 'civil');
    expect(civil).toBeTruthy();
    expect(traffic.bodies(ship, 0)).toEqual([]);
  });

  it('never answers a ship too big to bring down: that is a solid', () => {
    const { traffic } = setup();
    const ship = { ...parked };
    for (let t = 0; t < 120; t += DT) {
      traffic.update(DT, t, ship, {});
      // (too big: hulls.js's solidHull, 120 m and over; it was two map units before every hull took its true length)
      for (const b of traffic.bodies(ship, 1e5)) expect(solidHull(b.kind), b.kind).toBe(false);
    }
  });

  it('takes a ram as a shot: the ship goes down, and is gone from the bodies', () => {
    const { traffic } = setup();
    const ship = { ...parked };
    const b = until(traffic, ship, (o) => o.side === 'civil').find((o) => o.side === 'civil');
    const r = b.hit(1);
    expect(r).toMatchObject({ down: true, kind: b.kind, size: b.size, civil: true });
    expect(r.at).toBeInstanceOf(THREE.Vector3);
    expect(traffic.bodies(ship, 40).some((o) => o.key === b.key)).toBe(false);
  });
});

describe('its big ships as solids', () => {
  it('answers a ship too big to bring down near you as a solid, and never a small one', () => {
    const { traffic } = setup();
    const ship = { ...parked };
    let found = null;
    for (let t = 0; t < 600 && !found; t += DT) {
      if (t % 30 < DT / 2) traffic.soon('destroyer');
      traffic.update(DT, t, ship, {});
      const solids = traffic.solids(ship, 1e5);
      const small = new Set(traffic.bodies(ship, 1e5).map((b) => b.key));
      for (const o of solids) expect(small.has(o.id)).toBe(false);
      found = solids[0] ?? null;
    }
    expect(found).toBeTruthy();
    expect(found.id).toMatch(/^t:\d+:\d+$/);
    expect(found.ship).toBe(true);
    expect(found.at).toHaveLength(3);
    expect(found.r).toBeGreaterThan(2 * 0.3);
    expect(found.reach).toBe(found.r);
    expect(traffic.solids(ship, 0)).toEqual([]);
  });
});

// The traffic among the hand-made places, as it was before the generated
// systems had traffic of their own: three seeded runs of ten minutes at 30
// frames a second with the RV's crew, the ship level at the boost 12 off the
// home planet, what's flying every ten seconds; written once from the code before
// (TRAFFIC_WRITE=1, the file missing) and never rewritten, so with no system
// round you (`here` null, or not given) it flies exactly as it did (-0 kept
// as '-0': JSON drops its sign, and toEqual tells it from 0). Taken again
// 2026-12-09, when the home system grew about its bigger sun (scale.js's
// SUN_SCALE): the same ships drawn in the same order, flying lanes laid across
// a system half again as wide, so further out and slower along them; and
// 2026-12-12, when the stations' ring moved out of the sun's glow and the
// system's edge with it (layout.js's HOME_OUT, 1.39): the same first ships,
// further out again, the later ones drawn as the longer lanes free them; and
// 2026-12-15, when every hull took its true length (src/data/hulls.js): the
// same kinds in the same order, flying wedges spaced by their new sizes; and
// 2026-12-17, when every everyday ship took one flight model (lib/flight/npcFlight.js):
// the same ships at the same times, each lead where it has flown to, its lane
// walked by its length, not by the curve's parameter; and 2026-12-19, when
// npcFlight parallel-transported upRef, smoothed bank across zero lift and
// clamped feed-forward acceleration (same ids, kinds and t; ~0.01–0.2 lead shift)
const CORE = new URL('./fixtures/traffic-core.json', import.meta.url);
const CORE_SEEDS = [11, 23, 37];
const home = PLACES.find((p) => p.id === 'home');
const byHome = { x: home.at[0] + SOLIDS.find((o) => o.id === 'home').r + 12, y: home.at[1], z: home.at[2], heading: 0.4, pitch: 0, bank: 0, speed: 12 };
const coreRun = (seed, o = {}) => {
  random.mockImplementation(seeded(seed));
  const traffic = createTraffic(new THREE.Group(), { fleet: fakeFleet() });
  traffic.setCrew('rv');
  const frames = [];
  for (let i = 0; i < 18000; i++) {
    traffic.update(1 / 30, i / 30, byHome, { fight: false, feared: false, wanted: false, ...o });
    if (i % 300 === 299) frames.push(traffic.groups.map((g) => ({ id: g.id, kind: g.kind, t: g.t, lead: g.lead })));
  }
  return frames;
};
const keepSign = (k, v) => (Object.is(v, -0) ? '-0' : v);
const readSign = (k, v) => (v === '-0' ? -0 : v);
const coreWant = () => {
  if (!existsSync(CORE) && process.env.TRAFFIC_WRITE) writeFileSync(CORE, `${JSON.stringify(CORE_SEEDS.map((seed) => coreRun(seed)), keepSign)}\n`);
  return JSON.parse(readFileSync(CORE, 'utf8'), readSign);
};

describe('with no system round you', () => {
  it.each(CORE_SEEDS.map((seed, i) => [seed, i]))('flies exactly as it did before the systems had traffic of their own (seed %i)', (seed, i) => {
    const want = coreWant();
    expect(want).toHaveLength(3);
    expect(want[i]).toHaveLength(60);
    expect(coreRun(seed)).toEqual(want[i]);
    expect(coreRun(seed, { here: null })).toEqual(want[i]);
  });
});

// Out among the generated systems the traffic is the nearest system's
// (events/life.js's trafficHere, the scene's events.life()): whose ships fly,
// how often, between which of its ports, and whose law is on you. Here,
// 50,000 over home, where nothing of the map's is.
describe('the traffic of the system round you', () => {
  const at = [0, 50000, 0];
  const out = { x: at[0], y: at[1], z: at[2], heading: 0, pitch: 0, bank: 0, speed: 5 };
  const hereOf = (o = {}) => ({ system: { id: 'S' }, side: SIDES.starwars, density: 1, gap: [1, 3], cap: 2, ports: [], law: 'empire', ...o });
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const crewed = (crew = 'rv') => {
    const fleet = fakeFleet();
    const traffic = createTraffic(new THREE.Group(), { fleet });
    traffic.setCrew(crew);
    return { fleet, traffic };
  };
  // every group that came in `secs` seconds: { id, kind, flyby, port, first, last } (first and last: where its lead was)
  const fly = (traffic, secs, o, each = () => {}) => {
    const seen = new Map();
    for (let t = 0; t < secs; t += DT) {
      traffic.update(DT, t, out, { solids: [], ...o });
      for (const g of traffic.groups) {
        if (!g.lead) continue;
        const was = seen.get(g.id);
        if (was) was.last = g.lead;
        else seen.set(g.id, { id: g.id, kind: g.kind, flyby: g.flyby, port: g.port, first: g.lead, last: g.lead });
      }
      each(t);
    }
    return [...seen.values()];
  };

  it('lets an existing civilian call for help without replacing it or moving it', () => {
    const { traffic } = crewed('xwing');
    expect(traffic.distress(out, SIDES.starwars, { passingOnly: true })).toBeNull();
    traffic.soon('freighter', false);
    const here = hereOf({ gap: [999, 999] });
    for (let t = 0; t < 8; t += DT) traffic.update(DT, t, out, { here, solids: [] });
    const before = traffic.groups;
    const prey = traffic.distress(out, SIDES.starwars, { passingOnly: true, solids: [] });
    expect(prey).toBeTruthy();
    const rescued = traffic.groups.find((g) => g.event === 'distress');
    expect(before.find((g) => g.id === rescued.id)?.lead).toEqual(prey.position.toArray().map((v) => +v.toFixed(2)));
    expect(traffic.count).toBe(before.reduce((n, g) => n + g.alive, 0));
    const was = prey.position.clone();
    traffic.update(DT, 8, out, { here, solids: [] });
    expect(prey.position.distanceTo(was)).toBeGreaterThan(0);
  });

  it('sends passing traffic along an available shipping lane', () => {
    const ports = [-1, 1].map(sign => ({ at: [out.x + sign * 400, out.y, out.z - 140], reach: 22 }));
    const { traffic } = crewed('xwing');
    const groups = fly(traffic, 120, { here: hereOf({ ports, cap: 8 }) });
    expect(groups.some((g) => g.flyby && g.port)).toBe(true);
  });

  it('flies the system’s side’s ships, whoever you fly with, and asks for their models once a side', () => {
    const { fleet, traffic } = crewed('rv');
    const want = vi.spyOn(fleet, 'want');
    const groups = fly(traffic, 300, { here: hereOf() });
    const theirs = new Set(kindsFor(SIDES.starwars));
    expect(groups.length).toBeGreaterThan(20);
    expect(groups.some((g) => g.flyby)).toBe(true);
    for (const g of groups) expect(theirs.has(g.kind), g.kind).toBe(true);
    expect(want).toHaveBeenCalledTimes(1);
    expect(want).toHaveBeenLastCalledWith(kindsFor(SIDES.starwars));
    fly(traffic, 30, { here: hereOf({ side: SIDES.rickmorty }) });
    expect(want).toHaveBeenCalledTimes(2);
    expect(want).toHaveBeenLastCalledWith(kindsFor(SIDES.rickmorty));
  });

  it('never clears what is flying when whose space it is changes over the line', () => {
    const { traffic } = crewed('rv');
    fly(traffic, 40, { here: hereOf() });
    const before = traffic.groups.filter((g) => g.lead && g.t < 0.9);
    expect(before.length).toBeGreaterThan(2);
    traffic.update(DT, 40, out, { here: hereOf({ side: SIDES.rickmorty, law: 'federation' }), solids: [] });
    const after = new Map(traffic.groups.map((g) => [g.id, g]));
    for (const g of before) {
      expect(after.has(g.id), `group ${g.id}`).toBe(true);
      expect(after.get(g.id).kind).toBe(g.kind);
      expect(len(after.get(g.id).lead, g.lead)).toBeLessThan(3);
    }
  });

  it('comes as often as the system is busy: a tenth as busy, about a tenth as many', () => {
    const everyday = (gap) => {
      random.mockImplementation(seeded(19));
      return fly(crewed('rv').traffic, 600, { here: hereOf({ gap }) }).filter((g) => !g.flyby).length;
    };
    const busy = everyday([1, 3]);
    const quiet = everyday([10, 30]);
    expect(busy).toBeGreaterThan(100);
    expect(quiet / busy).toBeGreaterThan(0.05);
    expect(quiet / busy).toBeLessThan(0.2);
  });

  it('flies between its ports, never more groups at once than the system keeps, each from where you see it to beside another port', () => {
    const ports = [
      { id: 'a', at: [at[0] - 600, at[1], at[2] - 150], reach: 40 },
      { id: 'b', at: [at[0] + 600, at[1], at[2] - 150], reach: 40 },
      { id: 'c', at: [at[0] + 120, at[1] + 40, at[2] + 700], reach: 60 },
      { id: 'd', at: [at[0] - 90, at[1] - 30, at[2] - 800], reach: 25 },
    ];
    for (const cap of [1, 2]) {
      const { traffic } = crewed('rv');
      let most = 0;
      const groups = fly(traffic, 600, { here: hereOf({ ports, cap }) }, () => {
        most = Math.max(most, traffic.groups.filter((g) => g.port).length);
      });
      const port = groups.filter((g) => g.port);
      expect(port.length, `cap ${cap}`).toBeGreaterThan(cap); // (and more come as those get there)
      expect(most, `cap ${cap}`).toBe(cap);
      for (const g of port) {
        expect(len(g.first, at)).toBeGreaterThan(PORT_NEAR[0] - 2);
        expect(len(g.first, at)).toBeLessThan(PORT_NEAR[1] + 2);
        if (traffic.groups.some((x) => x.id === g.id)) continue; // (still flying)
        expect(Math.min(...ports.map((q) => len(g.last, q.at) - q.reach))).toBeLessThan(16 + 2);
      }
      // (and the rest cross the space round you, as many again)
      expect(groups.filter((g) => !g.port && !g.flyby).length).toBeGreaterThan(port.length * 0.5);
    }
  });

  it('crosses the space round you clear of the solids it is given, a generated planet among them', () => {
    // (a planet just ahead: lanes past you on that side would go through it)
    const [fx, fz] = forward(out.heading);
    const planet = { id: 'p', at: [at[0] + fx * 60, at[1], at[2] + fz * 60], r: 30 };
    const { traffic } = crewed('rv');
    let seen = 0;
    let closest = Infinity;
    const groups = fly(traffic, 300, { here: hereOf(), solids: [planet] }, () => {
      for (const g of traffic.groups) {
        if (!g.lead) continue;
        seen += 1;
        closest = Math.min(closest, len(g.lead, planet.at));
      }
    });
    expect(groups.length).toBeGreaterThan(20);
    expect(seen).toBeGreaterThan(1000);
    expect(closest).toBeGreaterThan(planet.r);
  });

  it('has a patrol report a wanted pilot only to the law in force there, and to nobody where there is none', () => {
    const spotted = (law) => {
      const { traffic } = crewed('rv'); // (the RV's own law is the DEA's)
      const said = [];
      for (let t = 0; t < 240; t += DT) {
        if (t % 20 < DT / 2) traffic.soon('tie'); // (a TIE patrol brought past you now and then)
        for (const e of traffic.update(DT, t, out, { wanted: true, here: hereOf({ law }), solids: [] })) if (e.type === 'spotted') said.push(e);
      }
      return said;
    };
    expect(spotted(null)).toEqual([]);
    const said = spotted('empire');
    expect(said.length).toBeGreaterThan(0);
    for (const e of said) {
      expect(e.faction).toBe('empire');
      expect(SIDES.starwars.factions.empire.kinds.map(([k]) => k)).toContain(e.kind);
    }
  });
});

describe('a runner', () => {
  it('is an outlaw to shoot down, not an ordinary ship: the law’s after it', () => {
    for (const outlaw of [true, false]) {
      const { traffic } = setup();
      const path = [
        [100, 0, -50],
        [100, 0, -120],
        [100, 0, -190],
      ];
      const run = outlaw ? traffic.escort(path, 2, SIDES.starwars, { outlaw: true }) : traffic.escort(path, 2, SIDES.starwars);
      // (past where it fades in from its drop: a dot isn't there to hit)
      for (let t = DT; t < 5; t += DT) traffic.update(DT, t, { x: 300, y: 0, z: 0, heading: 0, speed: 0 });
      const { x, y, z } = run.ship.position;
      // (rammed, or seen near a crime: no witness either)
      const body = traffic.bodies(run.ship.position, 1).find((o) => o.at === run.ship.position);
      expect(body.side).toBe(outlaw ? 'foe' : 'civil');
      expect(traffic.near(run.ship.position, 1)[0].civil).toBe(!outlaw);
      const h = traffic.hit({ x: x - 2, y, z }, { x: x + 2, y, z });
      expect(h).not.toBeNull();
      expect(h.civil).toBe(!outlaw);
      expect(Boolean(h.outlaw)).toBe(outlaw);
    }
  });
});

describe('a stranded freighter', () => {
  it('is already at the beacon on its first draw, waits as long as the call lasts, then flies away', () => {
    const { traffic } = setup();
    const path = [[10, 50000, 0], [70, 50000, 0], [130, 50000, 0]];
    const run = traffic.escort(path, 0, SIDES.starwars);
    expect(run.ship.position.x).toBe(10);
    const initialSize = run.ship.scale.x;
    for (let t = 1; t <= 301; t++) traffic.update(1, t, null);
    expect(run.ship.scale.x).toBeGreaterThan(initialSize * 10);
    expect(run.ship.position.x).toBe(10);
    expect(run.present).toBe(true);
    run.depart();
    traffic.update(0.1, 301.1, null);
    expect(run.ship.position.x).toBeGreaterThan(10);
    for (let t = 302; t <= 602 && run.present; t++) traffic.update(1, t, null);
    expect(run.present).toBe(false);
    traffic.dispose();
  });
});
