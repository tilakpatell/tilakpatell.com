// The traffic hit on its own shapes (traffic.test.js's stand-ins, each with
// a mesh to make a hull of): a shot meets the ship drawn, where it's drawn.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawnHull } from '../../lib/three/drawnHull';
import { createKeepOut } from '../../lib/combat/keepOut';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: { starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'], rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'] },
}));

const { createTraffic } = await import('./traffic');
const { PLACES } = await import('./deep');
const { dockable } = await import('./lanes');

const seeded = (seed = 7) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
let random;
beforeEach(() => {
  random = vi.spyOn(Math, 'random').mockImplementation(seeded(11));
});
afterEach(() => random.mockRestore());

// every ship a flat wedge: 0.6 wide, 0.04 thick, 1 long (a ball round its middle is mostly empty)
const wedge = () => new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 1), new THREE.MeshStandardMaterial());
function fakeFleet() {
  const made = [];
  return {
    made,
    has: () => true,
    loaded: () => false,
    want() {},
    make(kind) {
      const group = new THREE.Group();
      group.add(wedge());
      const m = { kind, group, size: new THREE.Vector3(0.6, 0.04, 1), fit: 1, update() {}, dispose() {} };
      made.push(m);
      return m;
    },
  };
}
const HULL = (() => {
  const g = new THREE.Group();
  g.add(wedge());
  return drawnHull(g);
})();
const DT = 0.1;
const planet = PLACES.find((p) => p.kind === 'planet' && dockable(p));
const parked = { x: planet.at[0] + planet.reach + 5, y: planet.at[1], z: planet.at[2], heading: 0, speed: 0 };

// a destroyer in flight near you, with or without hulls: { traffic, model, solid }
function withDestroyer(hulls) {
  const fleet = fakeFleet();
  const traffic = createTraffic(new THREE.Group(), { fleet, hulls });
  traffic.setCrew('xwing');
  const ship = { ...parked };
  for (let t = 0; t < 600; t += DT) {
    if (t % 30 < DT / 2) traffic.soon('destroyer');
    traffic.update(DT, t, ship, {});
    const solid = traffic.solids(ship, 1e5)[0];
    if (!solid) continue;
    const model = fleet.made.find((m) => m.kind === 'destroyer' && m.group.parent && m.group.position.distanceTo(new THREE.Vector3(...solid.at)) < 1e-6);
    // (full size: not landing, launching or fading)
    if (model && model.group.scale.x > 10) return { traffic, model, solid, ship, fleet, t };
  }
  throw new Error('no destroyer came');
}
// a point of the ship's own frame (shares of its length) where it's drawn
const on = (model, x, y, z) => {
  model.group.updateMatrix();
  return new THREE.Vector3(x, y, z).applyMatrix4(model.group.matrix);
};
// a shot through that point, along the ship's own up
const through = (traffic, model, x, z, reach = 0.4) => traffic.hit(on(model, x, reach, z), on(model, x, -reach, z));
const hulls = { want() {}, get: () => HULL };

describe('the traffic on its own shapes', () => {
  it('changes a passing Destroyer to its finished hull as soon as it is prepared', () => {
    const { traffic, fleet, model, ship, t } = withDestroyer(hulls);
    const lane = model.group.parent;
    fleet.loaded = (kind) => kind === 'destroyer';
    traffic.update(DT, t + DT, ship);
    expect(model.group.parent).toBeNull();
    expect(fleet.made.some((m) => m.kind === 'destroyer' && m.group.parent === lane)).toBe(true);
    traffic.dispose();
  });

  it('a shot onto a big ship’s wing lands on its plating, and says where and which way it faces', () => {
    const { traffic, model } = withDestroyer(hulls);
    const hit = through(traffic, model, 0.25, 0.3);
    expect(hit).toMatchObject({ kind: 'destroyer', glance: true });
    expect(hit.on).toBe(model.group);
    // on its top face: 0.02 of its length above its middle, along its own up
    const top = on(model, 0.25, 0.02, 0.3);
    expect(hit.at.distanceTo(top)).toBeLessThan(1e-3);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(model.group.quaternion);
    expect(hit.normal.dot(up)).toBeCloseTo(1, 4);
  });

  it('a shot past its wing’s edge, or over its back, misses, where its ball was hit', () => {
    const { traffic, model } = withDestroyer(hulls);
    expect(through(traffic, model, 0.35, 0.3)).toBeNull(); // (0.05 past the wing's edge)
    // level over its back, 0.1 of its length up: inside the old ball (0.3 of its length round the middle)
    expect(traffic.hit(on(model, -1, 0.1, 0), on(model, 1, 0.1, 0))).toBeNull();
    const plain = withDestroyer(null);
    expect(plain.traffic.hit(on(plain.model, -1, 0.1, 0), on(plain.model, 1, 0.1, 0))).toMatchObject({ glance: true });
  });

  it('without a hull a glance lands where the shot came nearest, not at the ship’s middle', () => {
    const { traffic, model } = withDestroyer(null);
    const hit = traffic.hit(on(model, -1, 0.1, 0), on(model, 1, 0.1, 0));
    expect(hit.at.distanceTo(on(model, 0, 0.1, 0))).toBeLessThan(1e-3);
    expect(hit.on).toBeUndefined();
  });

  it('a kind whose hull isn’t made yet keeps its ball', () => {
    const { traffic, model } = withDestroyer({ want() {}, get: () => null });
    expect(traffic.hit(on(model, -1, 0.1, 0), on(model, 1, 0.1, 0))).toMatchObject({ glance: true });
  });

  it('asks for the hull of every kind it flies', () => {
    const asked = new Set();
    withDestroyer({ want: (kinds) => kinds.forEach((k) => asked.add(k)), get: () => null });
    expect(asked.has('destroyer')).toBe(true);
  });

  it('hands its big ships over as their hulls, by their solids’ ids, for the ship to be kept out of', () => {
    const { traffic, model, solid, ship } = withDestroyer(hulls);
    const shapes = traffic.shapes(ship, 1e5);
    const s = shapes.find((o) => o.id === solid.id);
    expect(s).toBeTruthy();
    expect(s.hull).toBe(HULL);
    expect(s.reach).toBeCloseTo(HULL.radius * model.group.scale.x, 6);
    expect(traffic.shapes(ship, 0)).toEqual([]);
    expect(withDestroyer(null).traffic.shapes(ship, 1e5)).toEqual([]);
    // a ship flown down onto the wing stops on it; the same way down beside the wing goes by
    const keep = createKeepOut({ radius: 0.15, crash: 2.4, velocity: (sh, out) => out.splice(0, 3, 0, -1, 0) });
    const fall = (x) => {
      const a = on(model, x, 0.2, 0.3);
      const b = on(model, x, -0.2, 0.3);
      const after = { x: b.x, y: b.y, z: b.z, speed: 1 };
      return keep({ x: a.x, y: a.y, z: a.z }, after, shapes, []) !== after;
    };
    expect(fall(0.25)).toBe(true);
    expect(fall(0.4)).toBe(false);
  });
});
