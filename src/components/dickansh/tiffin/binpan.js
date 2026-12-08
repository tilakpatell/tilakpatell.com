// A bin's pan, its inside: a hotel pan as a make-line has them, its rim rolled over
// the rail's edge, its walls coming in a little toward the floor and meeting it in
// a round cove, never a crease. Darker the deeper it goes (the light that gets down
// there is less), painted into its vertices; the floor shades from its edge.
//
// panGeo() → the inside, one mesh (vertex colours); outline(hw, hd, r) → a rounded
// rectangle's points, a corner's circle the same count of them whatever r;
// insetAt(y) → how far in the wall is at height y; holeOf(grow) → the rail's hole round it.
// The physics bake collides with panGeo() (scripts/lib/tiffin-binbake.mjs).

import * as THREE from 'three';
import { D, FLOOR, H, W, WALL } from './binlooks';

export const CORNER = 0.018; // the inside's corners at the rim, round
export const TAPER = 0.0025; // how far the walls come in by the floor
export const COVE = 0.008; // the round where wall meets floor
const ARC = 3; // a corner's quarter in this many steps (a pan is a few centimetres on the screen)
const TOP = H - 0.0008; // where the rim's round sits
const OUT = -WALL - 0.0012; // the rim's outer edge, past the pan's wall, under the rail's
const LIP = -OUT / 2; // the rolled rim's round
const A = W / 2 - WALL; // the inside's half-width at the rim
const B = D / 2 - WALL; // and its half-depth

// a rounded rectangle round (0, 0): CCW in (x, z), four quarter circles of ARC steps
export function outline(hw, hd, r, n = ARC) {
  const pts = [];
  [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].forEach(([sx, sz], q) => {
    const [cx, cz] = [sx * (hw - r), sz * (hd - r)];
    for (let k = 0; k <= n; k++) {
      const a = (q + k / n) * (Math.PI / 2);
      pts.push(new THREE.Vector2(cx + r * Math.cos(a), cz + r * Math.sin(a)));
    }
  });
  return pts;
}

const ring = (i) => outline(A - i, B - i, Math.max(CORNER - i, 0));

// the rail's hole: the rim's outline, grown by grow
export const holeOf = (grow) => new THREE.Shape(outline(A - OUT + grow, B - OUT + grow, CORNER - OUT + grow));

export function insetAt(y) {
  if (y >= FLOOR + COVE) return (TAPER * (TOP - Math.min(y, TOP))) / (TOP - FLOOR - COVE);
  const a = Math.asin(Math.min(1, (FLOOR + COVE - y) / COVE));
  return TAPER + COVE - COVE * Math.cos(a);
}

// the profile, from the rim's outer edge down the wall and across the floor: [inset, height, shade]
function profile() {
  const p = [[OUT, TOP - 0.004, 1]];
  const cx = OUT / 2;
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI * (1 - k / 8);
    p.push([cx + LIP * Math.cos(a), TOP + LIP * Math.sin(a), 1]);
  }
  // (down the wall: darker toward the floor)
  for (let k = 1; k <= 10; k++) {
    const t = k / 10;
    const y = TOP + (FLOOR + COVE - TOP) * t;
    p.push([TAPER * t, y, shade(y)]);
  }
  for (let k = 1; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2);
    const y = FLOOR + COVE - COVE * Math.sin(a);
    p.push([TAPER + COVE - COVE * Math.cos(a), y, shade(y) * (1 - 0.12 * Math.sin(a))]);
  }
  // (across the floor: its edge darkest, lighter toward the middle)
  for (const d of [0.006, 0.014, 0.024, 0.036]) p.push([TAPER + COVE + d, FLOOR, 0.5 + 0.2 * Math.min(1, d / 0.03)]);
  return p;
}
const shade = (y) => 0.56 + 0.44 * Math.min(1, Math.max(0, (y - FLOOR) / (H * 0.8))) ** 0.7;

export function panGeo() {
  const prof = profile();
  const pos = [];
  const col = [];
  const idx = [];
  let n = 0;
  for (const [i, y, s] of prof) {
    const pts = ring(i);
    n = pts.length;
    for (const v of pts) {
      pos.push(v.x, y, v.y);
      col.push(s, s, s);
    }
  }
  // (each band between one ring and the next, facing in and up)
  for (let j = 0; j < prof.length - 1; j++) {
    for (let k = 0; k < n; k++) {
      const [a, b] = [j * n + k, j * n + ((k + 1) % n)];
      idx.push(a, b + n, b, a, a + n, b + n);
    }
  }
  // (and the floor's middle, a fan from its centre)
  const last = (prof.length - 1) * n;
  const mid = pos.length / 3;
  const s = prof[prof.length - 1][2] + 0.04;
  pos.push(0, FLOOR, 0);
  col.push(s, s, s);
  for (let k = 0; k < n; k++) idx.push(mid, last + ((k + 1) % n), last + k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // (the floor's flat: its corners' points meet in one, so its normals are set, not summed)
  const [ps, ns] = [g.attributes.position, g.attributes.normal];
  for (let i = 0; i < ps.count; i++) if (ps.getY(i) <= FLOOR + 1e-6) ns.setXYZ(i, 0, 1, 0);
  return g;
}
