import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeWalker } from '../../middleearth/towns/walker';
import { CEILING, COLLIDERS, JIM, LEAVES, RESTROOMS, ROOMS, SEATS, WALLS, WORLD, rect, roomAt } from './layout';
import { findPath, isFree } from './paths';
import { buildRestrooms, stallsOf } from './restrooms';

const BOUNDS = { x0: -15, x1: 15, z0: -8.5, z1: 8.5 };
// the set's two helpers, keeping what they're asked to make
const builder = () => {
  const meshes = [];
  const mats = [];
  return {
    meshes,
    mats,
    mesh: (geo, material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z);
      m.castShadow = true;
      meshes.push(m);
      return m;
    },
    mat: (o) => {
      const m = new THREE.MeshStandardMaterial(o);
      mats.push(m);
      return m;
    },
  };
};

describe('the restrooms', () => {
  it('stand every fitting inside its own room, on the floor and under the ceiling', () => {
    const b = builder();
    buildRestrooms(b);
    expect(b.meshes.length).toBeGreaterThan(40);
    const rooms = RESTROOMS.map((r) => rect(ROOMS[r.id]));
    const box = new THREE.Box3();
    for (const m of b.meshes) {
      m.updateMatrixWorld(true);
      m.geometry.computeBoundingBox();
      box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
      const room = rooms.find((r) => box.min.x >= r.x && box.max.x <= r.x + r.w && box.min.z >= r.z && box.max.z <= r.z + r.d);
      expect(room, `a fitting at ${m.position.x.toFixed(2)}, ${m.position.z.toFixed(2)}`).toBeTruthy();
      expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
      expect(box.max.y).toBeLessThan(CEILING);
    }
    // (a handful of materials between the two rooms: the set's bake merges by material)
    expect(b.mats.length).toBeLessThanOrEqual(8);
  });

  it('gives each room its row of stalls, a body’s width and more each, against the back wall', () => {
    for (const r of RESTROOMS) {
      const room = rect(ROOMS[r.id]);
      const stalls = stallsOf(r);
      expect(stalls).toHaveLength(r.stalls.count);
      for (const s of stalls) {
        expect(s.w).toBeGreaterThan(0.85);
        expect(s.w).toBeLessThan(1.1);
        expect(roomAt(s.x, (s.z0 + s.z1) / 2)).toBe(r.id);
        expect(room.z + room.d - s.z1).toBeLessThan(0.12);
      }
    }
    expect(RESTROOMS.find((r) => r.id === 'men').urinal).toBeTruthy();
  });

  it('are in the walk’s way, and leave Jim a way in, up to the stalls and along the basins', () => {
    const walker = makeWalker({ radius: WORLD.radius, centre: WORLD.centre, colliders: COLLIDERS, walls: WALLS, body: JIM });
    const hall = rect(ROOMS.hallway);
    // Jim walked for `seconds` toward a point, from where he stands
    const walk = (h, to, seconds) => {
      for (let i = 0; i < seconds * 60; i++) {
        const dx = to.x - h.x;
        const dz = to.z - h.z;
        const l = Math.hypot(dx, dz);
        if (l < 0.05) break;
        h = walker.step(h, { x: dx / l, z: dz / l }, 1 / 60);
      }
      return h;
    };
    for (const r of RESTROOMS) {
      for (const c of [r.stalls, r.vanity, r.urinal].filter(Boolean)) {
        expect(COLLIDERS).toContain(c);
        expect(isFree(c.x, c.z, 0.26)).toBe(false);
      }
      // in by the door (the middle of its doorway), then to the first stall's door
      const door = LEAVES.find((l) => !l.flat && roomAt(l.x, l.z) === r.id);
      const mid = door.hinge.x + (door.away * (door.width + 0.04)) / 2;
      let h = walk({ x: mid, z: hall.cz, face: 0, speed: 0, vx: 0, vz: 0 }, { x: mid, z: door.hinge.z + 0.8 }, 4);
      expect(roomAt(h.x, h.z), r.id).toBe(r.id);
      const first = stallsOf(r)[0];
      h = walk(h, { x: first.x, z: first.z0 - 0.4 }, 4);
      expect(Math.hypot(h.x - first.x, h.z - (first.z0 - 0.4)), `${r.id}: the stalls`).toBeLessThan(0.15);
      // and he's stopped at the stall's door, not through it
      h = walk(h, { x: first.x, z: first.z1 }, 2);
      expect(h.z).toBeLessThan(first.z0 - JIM.radius + 0.02);
      // the front of the vanity
      const basin = { x: r.vanity.x + r.vanity.w / 2 + 0.4, z: r.vanity.z };
      expect(isFree(basin.x, basin.z, JIM.radius), `${r.id}: the basins`).toBe(true);
    }
  });

  it('are two rooms: no way from one to the other but by the hallway', () => {
    const men = rect(ROOMS.men);
    const women = rect(ROOMS.women);
    const way = findPath({ x: men.x + 1.2, z: men.cz }, { x: women.cx, z: women.cz - 0.6 }, { colliders: COLLIDERS, walls: WALLS, radius: 0.2, bounds: BOUNDS });
    expect(way).not.toBeNull();
    // (it goes out by the men's door: north of both rooms on the way)
    expect(Math.min(...way.map((p) => p.z))).toBeLessThan(men.z);
  });

  it('keep clear of the doors where they stand open', () => {
    for (const r of RESTROOMS)
      for (const c of [r.stalls, r.vanity, r.urinal].filter(Boolean))
        for (const l of LEAVES) {
          const apart = Math.max(Math.abs(c.x - l.x) - (c.w + l.w) / 2, Math.abs(c.z - l.z) - (c.d + l.d) / 2);
          expect(apart, `${r.id} and the door at ${l.x.toFixed(2)}, ${l.z.toFixed(2)}`).toBeGreaterThan(0.3);
        }
  });
});

describe('the desks’ chairs', () => {
  it('each stands in the room its desk is in (Ryan’s stood through his closet’s back wall, in the men’s room)', () => {
    for (const s of SEATS.filter((x) => x.who)) expect(roomAt(s.chair.x, s.chair.z), s.who).toBe(roomAt(s.x, s.z));
    const closet = rect(ROOMS.closet);
    const ryan = SEATS.find((s) => s.who === 'ryan');
    // (the chair whole, clear of the closet's walls)
    expect(ryan.chair.z + 0.32).toBeLessThan(closet.z + closet.d - 0.06);
    expect(ryan.chair.z - 0.32).toBeGreaterThan(closet.z + 0.06);
  });
});
