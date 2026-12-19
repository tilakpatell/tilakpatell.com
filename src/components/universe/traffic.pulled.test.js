// A ship dragged in by a black hole's tide (events/playSweeps.js): one of
// the side's ordinary ships on the lane it's handed, fading into sight where
// it starts and shrinking away at its end as one coming in to land does.
// In Node, the models stand-ins and the fleet a fake, as traffic.test.js's.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: { starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'], rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'] },
}));

const { createTraffic } = await import('./traffic');
const { SIDES } = await import('./sides');

let random;
beforeEach(() => {
  let seed = 11;
  random = vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  });
});
afterEach(() => random.mockRestore());

const fakeFleet = () => {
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
};

describe('a ship dragged in', () => {
  it('flies the lane it’s handed at its speed, one of the side’s own, and shrinks away at its end', () => {
    const fleet = fakeFleet();
    const traffic = createTraffic(new THREE.Group(), { fleet });
    traffic.setCrew('xwing');
    const lane = [
      [1e5, 0, 0],
      [1e5 + 200, 0, 0],
      [1e5 + 400, 0, 0],
    ];
    const id = traffic.pulled(lane, 10, SIDES.starwars);
    expect(id).toBeGreaterThan(0); // (its group's id: a rift's feed follows it, riftFeed.js)
    const ship = { x: 1e5, y: 0, z: 30, heading: 0, speed: 0 };
    traffic.update(0.1, 0.1, ship);
    const [g] = traffic.groups.filter((x) => x.event === 'tidal');
    expect(g.id).toBe(id);
    expect(g).toMatchObject({ kind: SIDES.starwars.distress.civil, dock: 'in', alive: 1 });
    // Just after dropping in, the ship is pulled back and stretched along its lane
    const arriving = fleet.made.find((m) => m.group.parent);
    expect(arriving.group.scale.z).toBeGreaterThan(arriving.group.scale.x * 2);
    expect(g.lead[0]).toBeLessThan(1e5 + 1);
    // (half its way in 20 s, full size; near its end, small; then gone)
    for (let s = 0; s < 20; s += 0.1) traffic.update(0.1, 0.1, ship);
    const mid = traffic.groups.find((x) => x.id === g.id);
    expect(mid.lead[0]).toBeCloseTo(1e5 + 200, -1);
    const drawn = fleet.made.find((m) => m.group.parent && Math.abs(m.group.position.x - mid.lead[0]) < 0.05);
    const full = drawn.group.scale.x;
    expect(full).toBeGreaterThan(0);
    const model = (id) => traffic.groups.find((x) => x.id === id);
    for (let s = 0; s < 18.5; s += 0.1) traffic.update(0.1, 0.1, ship);
    expect(model(g.id)).toBeTruthy();
    expect(drawn.group.scale.x).toBeLessThan(full / 2);
    for (let s = 0; s < 2; s += 0.1) traffic.update(0.1, 0.1, ship);
    expect(model(g.id)).toBeUndefined();
  });

  it('is nobody’s with no side', () => {
    const traffic = createTraffic(new THREE.Group(), { fleet: fakeFleet() });
    expect(traffic.pulled([[0, 0, 0], [1, 0, 0], [2, 0, 0]], 10, null)).toBe(false);
  });
});
