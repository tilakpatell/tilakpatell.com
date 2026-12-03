// The traffic on the nav map (where().traffic): each group by its lead, the
// first of it still flying, light enough to ask four times a second. In
// Node, the models stand-ins and the fleet a fake, as traffic.test.js's.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: { starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'], rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'] },
}));

const { createTraffic } = await import('./traffic');
const { PLACES } = await import('./deep');
const { dockable } = await import('./lanes');

let random;
beforeEach(() => {
  let seed = 11;
  random = vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  });
});
afterEach(() => random.mockRestore());

const fakeFleet = () => ({
  has: () => true,
  loaded: () => false,
  want() {},
  make: (kind) => ({ kind, group: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), update() {}, dispose() {} }),
});
const DT = 0.1;
const planet = PLACES.find((p) => p.kind === 'planet' && dockable(p));
const parked = { x: planet.at[0] + planet.reach + 5, y: planet.at[1], z: planet.at[2], heading: 0, speed: 0 };
const setup = () => {
  const traffic = createTraffic(new THREE.Group(), { fleet: fakeFleet() });
  traffic.setCrew('xwing');
  return { traffic };
};

describe('the chart’s traffic', () => {
  it('is each group still flying at its lead, in the map’s frame, and nothing more', () => {
    const { traffic } = setup();
    traffic.soon();
    for (let i = 1; i <= 60; i++) traffic.update(DT, i * DT, parked);
    const live = traffic.groups.filter((g) => g.alive > 0);
    expect(live.length).toBeGreaterThan(0);
    const chart = traffic.chart;
    expect(chart.map((e) => e.id)).toEqual(live.map((g) => g.id));
    for (const e of chart) {
      const g = live.find((x) => x.id === e.id);
      expect(Object.keys(e).sort()).toEqual(['id', 'kind', 'x', 'y', 'z']);
      expect(e.kind).toBe(g.kind);
      expect([e.x, e.y, e.z].map((v) => +v.toFixed(2))).toEqual(g.lead);
    }
  });

  it('is empty before anything flies', () => {
    expect(setup().traffic.chart).toEqual([]);
  });
});
