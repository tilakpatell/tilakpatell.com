// A column across the arrival (lane 4c): traffic's cross, on a lane it is
// given, whoever the crew; how far along it is, and ended on its own. In
// Node, the models stand-ins and the fleet a fake, as traffic.test.js's.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: { starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'], rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'] },
}));

const { createTraffic } = await import('./traffic');
const { SIDES } = await import('./sides');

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
// (`crew` 'never' for traffic whose crew was never set)
const setup = (crew = 'xwing') => {
  const fleet = fakeFleet();
  const traffic = createTraffic(new THREE.Group(), { fleet });
  if (crew !== 'never') traffic.setCrew(crew);
  return { fleet, traffic };
};
// 50,000 over home, where nothing of the map's is: a level lane 100 long, and a ship by it for the convoy
const Y = 50000;
const PTS = [
  [-50, Y, -100],
  [0, Y, -100],
  [50, Y, -100],
];
const SHIP = { x: 0, y: Y, z: 0, heading: 0, speed: 0 };
const MAX = 18; // (traffic.js's groups at once, not on a phone)
const DT = 0.1;
const ALL_CIVIL = Object.values(SIDES).flatMap((s) => s.civil);
const groupOf = (traffic, id) => traffic.groups.find((g) => g.id === id);

describe('a column across the arrival', () => {
  it('flies the crew’s ordinary ships in a column, its escort in the middle, on the lane at the speed it is given, past the cap', () => {
    const { fleet, traffic } = setup('xwing');
    for (let i = 0; i < MAX; i++) expect(traffic.convoy(SHIP, SIDES.starwars, { solids: [] })).toBe(true);
    const before = fleet.made.length;
    const id = traffic.cross(PTS, { speed: 3.6 });
    expect(typeof id).toBe('number');
    expect(traffic.groups).toHaveLength(MAX + 1);
    const g = groupOf(traffic, id);
    expect(g.event).toBe('arrival');
    expect(g.alive).toBe(4);
    const kinds = fleet.made.slice(before).map((m) => m.kind);
    expect(kinds).toHaveLength(4);
    const { civil, convoy } = SIDES.starwars;
    expect(civil).toContain(kinds[0]); // (ordinary ships at either end)
    expect(civil).toContain(kinds[3]);
    expect(kinds.filter((k) => k === convoy.escort)).toHaveLength(1);
    expect([1, 2]).toContain(kinds.indexOf(convoy.escort)); // (and its escort among them)
    expect(kinds.filter((k) => civil.includes(k))).toHaveLength(3);
    // on the lane, at 3.6 a second: the lead along it, level with it
    traffic.update(DT, DT, null);
    const a = groupOf(traffic, id).lead;
    for (let i = 0; i < 10; i++) traffic.update(DT, (i + 2) * DT, null);
    const b = groupOf(traffic, id).lead;
    expect(b[0] - a[0]).toBeCloseTo(3.6, 1);
    expect(b[2]).toBeCloseTo(-100, 6);
    expect(Math.abs(b[1] - Y)).toBeLessThan(0.5); // (its weave: at most 0.15 of the biggest ordinary ship's length, 3.2)
  });

  it('with no crew, or a ship of no side, flies four of every side’s ordinary ships and no escort, so it never waits on the crew', () => {
    for (const crew of ['never', null, 'nobody']) {
      const { fleet, traffic } = setup(crew);
      const id = traffic.cross(PTS, { speed: 3.6 });
      expect(typeof id, String(crew)).toBe('number');
      const kinds = fleet.made.map((m) => m.kind);
      expect(kinds, String(crew)).toHaveLength(4);
      for (const k of kinds) expect(ALL_CIVIL, String(crew)).toContain(k);
      expect(groupOf(traffic, id)).toMatchObject({ event: 'arrival', alive: 4 });
    }
  });

  it('flies nothing with no lane', () => {
    const { fleet, traffic } = setup();
    expect(traffic.cross(null)).toBeNull();
    expect(traffic.cross(undefined, { speed: 3.6 })).toBeNull();
    expect(traffic.groups).toEqual([]);
    expect(fleet.made).toEqual([]);
  });

  it('says how far along it is, 0 to 1 and half at the lane’s middle, and nothing once it has gone', () => {
    const { traffic } = setup();
    const id = traffic.cross(PTS, { speed: 3.6 });
    expect(traffic.progress(id)).toBe(0);
    let last = 0;
    let half = null;
    let t = 0;
    while (traffic.progress(id) !== null && t < 120) {
      t += DT;
      traffic.update(DT, t, null);
      const k = traffic.progress(id);
      if (k === null) break;
      expect(k).toBeGreaterThan(last);
      expect(k).toBeLessThanOrEqual(1);
      if (half === null && k >= 0.5) half = groupOf(traffic, id).lead;
      last = k;
    }
    expect(traffic.progress(id)).toBeNull();
    expect(t).toBeLessThan(120);
    expect(Math.abs(half[0])).toBeLessThan(0.5); // (halfway along is in the middle of its lane: in front of what it crosses)
    expect(traffic.progress(12345)).toBeNull();
    expect(traffic.progress(null)).toBeNull();
  });

  it('is cleared by a change of crew to another side, as every group is', () => {
    const { traffic } = setup('xwing');
    const id = traffic.cross(PTS, { speed: 3.6 });
    traffic.setCrew('falcon'); // (the same side: nothing cleared)
    expect(traffic.progress(id)).toBe(0);
    traffic.setCrew('cruiser');
    expect(traffic.progress(id)).toBeNull();
  });

  it('ends on its own, its ships back in the pool, leaving a convoy beside it flying as it was', () => {
    const { fleet, traffic } = setup('xwing');
    expect(traffic.convoy(SHIP, SIDES.starwars, { solids: [] })).toBe(true);
    const from = fleet.made.length;
    const id = traffic.cross(PTS, { speed: 3.6 });
    const ships = fleet.made.slice(from);
    for (let i = 1; i <= 5; i++) traffic.update(DT, i * DT, null);
    const rest = traffic.groups.filter((g) => g.id !== id);
    expect(rest.some((g) => g.event === 'convoy')).toBe(true);
    const count = traffic.count;
    expect(traffic.end(id)).toBe(true);
    expect(groupOf(traffic, id)).toBeUndefined();
    expect(traffic.groups).toEqual(rest);
    expect(traffic.count).toBe(count - 4);
    for (const m of ships) expect(m.group.parent).toBeNull();
    expect(traffic.progress(id)).toBeNull();
    expect(traffic.end(id)).toBe(false);
    expect(traffic.end(12345)).toBe(false);
  });

  it('is on the nav map’s chart by its lead while it flies, and gone from it once ended', () => {
    const { traffic } = setup();
    const id = traffic.cross(PTS, { speed: 3.6 });
    traffic.update(DT, DT, null);
    const row = traffic.chart.find((e) => e.id === id);
    expect(row).toBeDefined();
    expect([row.x, row.y, row.z].map((v) => +v.toFixed(2))).toEqual(groupOf(traffic, id).lead);
    traffic.end(id);
    expect(traffic.chart.find((e) => e.id === id)).toBeUndefined();
  });
});
