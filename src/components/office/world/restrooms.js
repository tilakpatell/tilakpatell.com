// The restrooms' fittings, where ./layout.js's RESTROOMS has them: a row of
// stalls along the back wall (laminate partitions on steel feet, a door each
// and a toilet behind it), a vanity along the west wall (two basins, their
// taps, a mirror the length of it, a towel dispenser and a bin), and in the
// men's a urinal beside the stalls. Both rooms were four bare walls. Built
// from boxes and cylinders in six materials between the two rooms, so the
// set's bake (./batch.js) merges them into a handful of draws.
//
// buildRestrooms({ mesh, mat }, rooms = RESTROOMS) → nothing: `mesh(geometry,
//   material, x, y, z)` adds a mesh to the set and returns it, `mat(options)`
//   makes a material the set keeps (./set.js's own two)
// stallsOf(room) → [{ x, z0, z1, w }…]: each stall's middle, its front and
//   back, and its width (metres), west to east

import * as THREE from 'three';
import { RESTROOMS } from './layout';

const PANEL = 0.03; // a partition's thickness
const FOOT = 0.28; // the gap under the partitions and the doors
const HEAD = 1.85; // their tops
const POST = 2.02; // the pilasters' tops, and the rail along them
const DOOR = 0.62; // a stall's door

export function stallsOf(room) {
  const b = room.stalls;
  const w = b.w / b.count;
  return Array.from({ length: b.count }, (_, i) => ({ x: b.x - b.w / 2 + w * (i + 0.5), z0: b.z - b.d / 2, z1: b.z + b.d / 2, w }));
}

export function buildRestrooms({ mesh, mat }, rooms = RESTROOMS) {
  const laminate = mat({ color: 0xb8b2a2, roughness: 0.7 });
  const door = mat({ color: 0x8f9aa0, roughness: 0.6 });
  const porcelain = mat({ color: 0xf3f2ec, roughness: 0.22 });
  const steel = mat({ color: 0xcfd2d4, roughness: 0.25, metalness: 1 });
  const stone = mat({ color: 0x8c8478, roughness: 0.35 });
  const glass = mat({ color: 0xdce4e8, roughness: 0.05, metalness: 1 });
  const dark = mat({ color: 0x2a2c30, roughness: 0.6 });
  const small = (m) => {
    m.castShadow = false;
    return m;
  };

  for (const room of rooms) {
    // ── the stalls ──
    const stalls = stallsOf(room);
    const { z0, z1 } = stalls[0];
    const depth = z1 - z0;
    const tall = HEAD - FOOT;
    for (const s of stalls) {
      // the partition on its west side (the last stall's east side is the wall)
      mesh(new THREE.BoxGeometry(PANEL, tall, depth), laminate, s.x - s.w / 2, FOOT + tall / 2, z0 + depth / 2);
      // the front: a pilaster either side of the door, to the floor and up to the rail
      const side = (s.w - DOOR) / 2;
      for (const k of [-1, 1]) mesh(new THREE.BoxGeometry(side, POST, PANEL), laminate, s.x + k * (DOOR / 2 + side / 2), POST / 2, z0);
      mesh(new THREE.BoxGeometry(DOOR - 0.012, tall, PANEL * 0.8), door, s.x, FOOT + tall / 2, z0 + 0.004);
      // its latch, and the coat hook's side of it
      small(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), steel, s.x + DOOR / 2 - 0.07, 1.02, z0 - 0.02));
      // the toilet: the tank on the wall, the bowl before it, the seat
      mesh(new THREE.BoxGeometry(0.4, 0.36, 0.18), porcelain, s.x, 0.78, z1 - 0.1);
      small(mesh(new THREE.BoxGeometry(0.42, 0.03, 0.2), porcelain, s.x, 0.975, z1 - 0.1));
      const bowl = mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 20), porcelain, s.x, 0.2, z1 - 0.46);
      bowl.scale.z = 1.25;
      const seat = small(mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.025, 20), porcelain, s.x, 0.41, z1 - 0.46));
      seat.scale.z = 1.25;
      small(mesh(new THREE.BoxGeometry(0.03, 0.05, 0.02), steel, s.x - 0.16, 0.84, z1 - 0.2)); // the flush
      // the roll, on the partition
      const roll = small(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 14), porcelain, s.x - s.w / 2 + PANEL / 2 + 0.07, 0.72, z1 - 0.62));
      roll.rotation.z = Math.PI / 2;
    }
    // the rail along the pilasters' tops, wall to wall of the row
    small(mesh(new THREE.BoxGeometry(room.stalls.w, 0.04, 0.04), steel, room.stalls.x, POST, z0));

    // ── the vanity, along the west wall ──
    const v = room.vanity;
    const wall = v.x - v.w / 2;
    mesh(new THREE.BoxGeometry(v.w, 0.05, v.d), stone, v.x, 0.865, v.z);
    mesh(new THREE.BoxGeometry(v.w - 0.06, 0.16, v.d - 0.04), laminate, v.x - 0.03, 0.76, v.z);
    for (const k of [-1, 1]) {
      const z = v.z + (k * v.d) / 4;
      // a basin sunk in the top, and the tap behind it
      const basin = small(mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.03, 20), porcelain, v.x + 0.03, 0.88, z));
      basin.scale.x = 0.8;
      small(mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.14, 10), steel, wall + 0.09, 0.96, z));
      const spout = small(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.13, 8), steel, wall + 0.15, 1.02, z));
      spout.rotation.z = Math.PI / 2;
      // the soap, on the wall beside it
      small(mesh(new THREE.BoxGeometry(0.07, 0.16, 0.09), dark, wall + 0.045, 1.14, z + k * 0.3));
    }
    // the mirror the length of it, in a thin frame
    small(mesh(new THREE.BoxGeometry(0.02, 0.86, v.d - 0.1), steel, wall + 0.012, 1.58, v.z));
    small(mesh(new THREE.BoxGeometry(0.012, 0.8, v.d - 0.16), glass, wall + 0.024, 1.58, v.z));
    // paper towels on the wall past the counter's door end, and the bin under them
    const towels = v.z - v.d / 2 - 0.34;
    small(mesh(new THREE.BoxGeometry(0.12, 0.34, 0.28), steel, wall + 0.07, 1.36, towels));
    small(mesh(new THREE.BoxGeometry(0.02, 0.05, 0.2), porcelain, wall + 0.14, 1.18, towels));
    mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.5, 16), dark, wall + 0.2, 0.25, towels);

    // ── the urinal, on the back wall ──
    if (room.urinal) {
      const u = room.urinal;
      const back = u.z + u.d / 2;
      mesh(new THREE.BoxGeometry(0.36, 0.62, 0.3), porcelain, u.x, 0.75, back - 0.15);
      small(mesh(new THREE.BoxGeometry(0.3, 0.42, 0.02), dark, u.x, 0.8, back - 0.305)); // (its hollow, as a shadow)
      small(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10), steel, u.x, 1.17, back - 0.06));
      small(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.06), steel, u.x, 1.28, back - 0.06));
      // the screen between it and the stalls
      mesh(new THREE.BoxGeometry(PANEL, 1.0, 0.42), laminate, u.x + 0.34, 0.95, back - 0.21);
    }
  }
}
