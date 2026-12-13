// The everyday traffic near a black hole (wellFall.js, through `wells`): carried off its
// way and in, and past the point of no return falling, its ships drawn in and out along
// their noses, then gone at the horizon. A small hole of its own at the middle (maw.js's
// wellOf, its shadow 10: its pull from 100 out, no return from 46.5), the models stand-ins
// and the fleet a fake, as traffic.pulled.test.js's.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: { starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'], rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'] },
}));

const { createTraffic } = await import('./traffic');
const { SIDES } = await import('./sides');
const { pullAt, wellOf } = await import('./maw');

let random;
beforeEach(() => {
  let seed = 5;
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

const HOLE = wellOf({ id: 'test', at: [0, 0, 0], r: 10, axis: [0, 1, 0] });
const wells = (x, y, z) => pullAt(x, y, z, HOLE);
// a lane along x, `y` off the hole's middle
const lane = (y) => [
  [-300, y, 0],
  [0, y, 0],
  [300, y, 0],
];
const SHIP = { x: 0, y: 5000, z: 0, heading: 0, speed: 0 }; // (far off: nothing it does is about you)
const fly = (traffic, secs, id, fleet = null) => {
  const seen = [];
  for (let s = 0; s < secs; s += 0.1) {
    traffic.update(0.1, s, SHIP);
    const g = traffic.groups.find((x) => x.id === id);
    if (!g) break;
    // (the lead's model as drawn now: its scale, for the fall's shape)
    const lead = fleet?.made.find((m) => m.group.parent && m.group.position.distanceTo(new THREE.Vector3(...g.lead)) < 0.01);
    seen.push({ ...g, scale: lead ? lead.group.scale.toArray() : null });
  }
  return seen;
};

describe('the traffic near a black hole', () => {
  it('flies by one well clear of its pull as it always has', () => {
    const traffic = createTraffic(new THREE.Group(), { fleet: fakeFleet(), wells });
    traffic.setCrew('xwing');
    const id = traffic.pulled(lane(400), 20, SIDES.starwars);
    const seen = fly(traffic, 12, id);
    expect(seen.length).toBeGreaterThan(50);
    expect(seen.every((g) => g.drag === 0 && !g.fell)).toBe(true);
    expect(seen.at(-1).lead[1]).toBeCloseTo(400, 0); // (its own weave aside)
  });

  it('is carried in off its way passing inside its pull, and flies on out of it', () => {
    const traffic = createTraffic(new THREE.Group(), { fleet: fakeFleet(), wells });
    traffic.setCrew('xwing');
    const id = traffic.pulled(lane(80), 40, SIDES.starwars);
    const seen = fly(traffic, 14, id);
    const last = seen.at(-1);
    expect(seen.some((g) => g.fell)).toBe(false);
    expect(last.drag).toBeGreaterThan(1);
    expect(last.lead[1]).toBeLessThan(80); // (drawn toward the middle, below its lane)
  });

  it('falls past the point of no return, drawn in and out along its nose, and is gone at the horizon', () => {
    const fleet = fakeFleet();
    const traffic = createTraffic(new THREE.Group(), { fleet, wells });
    traffic.setCrew('xwing');
    const id = traffic.pulled(lane(20), 10, SIDES.starwars);
    const seen = fly(traffic, 60, id, fleet);
    const fell = seen.findIndex((g) => g.fell);
    expect(fell).toBeGreaterThan(0);
    // (falling, it's the hole's: in to it, whatever its lane says)
    const falling = seen.slice(fell);
    expect(Math.hypot(...falling.at(-1).lead)).toBeLessThan(Math.hypot(...falling[0].lead));
    const [sx, , sz] = falling.at(-1).scale;
    expect(sz).toBeGreaterThan(sx * 1.5); // (out along its nose)
    expect(sx).toBeLessThan(seen[fell - 1].scale[0]); // (and smaller, fading at the horizon)
    // (and gone, well before its lane would have ended)
    expect(traffic.groups.find((x) => x.id === id)).toBeUndefined();
    expect(seen.length).toBeLessThan(600);
  });

  it('pulls nothing with no wells', () => {
    const traffic = createTraffic(new THREE.Group(), { fleet: fakeFleet() });
    traffic.setCrew('xwing');
    const id = traffic.pulled(lane(20), 10, SIDES.starwars);
    const seen = fly(traffic, 10, id);
    expect(seen.every((g) => g.drag === 0 && !g.fell)).toBe(true);
    expect(seen.at(-1).lead[1]).toBeCloseTo(20, 0);
  });
});
