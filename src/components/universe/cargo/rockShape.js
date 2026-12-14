// A shot against a rock as it's drawn, not the ball round it: a field's rock or shard (things/shapes.js's `rocks` and
// `shards`, turned and sized as things/drawers.js puts them: the stone at the low tier, Meshy's asteroid or ice
// fitted to it above, meshyProps.js's upgradePart) and a lone rock or ice shard of the lattice (its shape and turn,
// expanse/shared/loneShape.js). The guns' hit test (rockGrid.js's gridHit, through rocks.js's meetRock) takes the
// rock's outer ball first (the furthest its lumps stand out, read off the geometry it's drawn with), and only a shot
// that crosses it is met here, by a ray against that one rock's triangles in its own frame.
//
// OUTER: { field, icefield, rock, ice } → how far each kind's own shape's furthest lump stands from its middle, in
//   its drawn radii (the stone's; a field drawn with Meshy's model reads its own: outerOf)
// outerOf(geometry) → the same for a geometry (cached by it)
// fieldTurn(r, t) → [ex, ey, ez]: a field rock's Euler as drawers.js turns it at time t (spaceTime's seconds),
//   from fieldRocks' own row (r.x, r.y, r.z, r.shape)
// shapeHit(rock, from, u, far, t) → { t, normal } | null: the first face of `rock` ({ shape, at, drawn, turn | lone,
//   geometry? }: the geometry it's drawn with, else its kind's own) along the ray from `from`, unit way `u`, within
//   `far`, at time t
// counts → { narrow, triangles, ms }: how many rays and triangle tests, and their time, for the checks

import * as THREE from 'three';
import { stone } from '../../../lib/three/stone';
import { loneShape, loneTurn } from '../../expanse/shared/loneShape';

const makers = {
  field: () => stone(7),
  icefield: () => stone(19, { ice: true }),
  rock: () => loneShape('rock'),
  ice: () => loneShape('ice'),
};

const own = new Map(); // (each kind's own shape, made once)
const filed = new WeakMap(); // (a geometry's triangles and its furthest corner, read once)
function trianglesOf(geo) {
  let s = filed.get(geo);
  if (s) return s;
  const pos = geo.attributes.position;
  const index = geo.index;
  const count = index ? index.count / 3 : pos.count / 3;
  const tri = new Float64Array(count * 9);
  let most = 0;
  for (let i = 0; i < count * 3; i++) {
    const v = index ? index.getX(i) : i;
    tri.set([pos.getX(v), pos.getY(v), pos.getZ(v)], i * 3);
    most = Math.max(most, Math.hypot(pos.getX(v), pos.getY(v), pos.getZ(v)));
  }
  filed.set(geo, (s = { tri, count, outer: most }));
  return s;
}
const ownOf = (kind) => {
  let g = own.get(kind);
  if (!g) own.set(kind, (g = makers[kind]()));
  return g;
};
const shapeOf = (rock) => trianglesOf(rock.geometry ?? ownOf(rock.shape));

export const outerOf = (geometry) => trianglesOf(geometry).outer;
export const OUTER = Object.freeze(Object.fromEntries(Object.keys(makers).map((k) => [k, outerOf(ownOf(k))])));

export const fieldTurn = (r, t) => [r.x, r.y + t * 0.01 * (r.shape - 1), r.z];

export const counts = { narrow: 0, triangles: 0, ms: 0 };

const q = new THREE.Quaternion();
const e = new THREE.Euler();
const o = new THREE.Vector3();
const d = new THREE.Vector3();
const nrm = new THREE.Vector3();
export function shapeHit(rock, from, u, far, t) {
  const t0 = performance.now();
  const h = meet(rock, from, u, far, t);
  counts.ms += performance.now() - t0;
  return h;
}

function meet(rock, from, u, far, t) {
  const { tri, count } = shapeOf(rock);
  // (into its own frame, a unit of it its drawn radius: turned back, and scaled down)
  if (rock.lone) loneTurn(rock.at, t, q);
  else q.setFromEuler(e.set(...fieldTurn(rock.turn, t)));
  q.invert();
  const s = rock.drawn;
  o.set((from[0] - rock.at[0]) / s, (from[1] - rock.at[1]) / s, (from[2] - rock.at[2]) / s).applyQuaternion(q);
  d.set(u[0], u[1], u[2]).applyQuaternion(q);
  const reach = far / s;
  counts.narrow++;
  counts.triangles += count;
  let near = Infinity;
  let at = -1;
  for (let i = 0; i < count; i++) {
    // (Möller–Trumbore, either side)
    const b = i * 9;
    const e1x = tri[b + 3] - tri[b];
    const e1y = tri[b + 4] - tri[b + 1];
    const e1z = tri[b + 5] - tri[b + 2];
    const e2x = tri[b + 6] - tri[b];
    const e2y = tri[b + 7] - tri[b + 1];
    const e2z = tri[b + 8] - tri[b + 2];
    const px = d.y * e2z - d.z * e2y;
    const py = d.z * e2x - d.x * e2z;
    const pz = d.x * e2y - d.y * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = o.x - tri[b];
    const sy = o.y - tri[b + 1];
    const sz = o.z - tri[b + 2];
    const uu = (sx * px + sy * py + sz * pz) * inv;
    if (uu < 0 || uu > 1) continue;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const vv = (d.x * qx + d.y * qy + d.z * qz) * inv;
    if (vv < 0 || uu + vv > 1) continue;
    const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (dist >= 0 && dist <= reach && dist < near) {
      near = dist;
      at = i;
    }
  }
  if (at < 0) return null;
  // (the face's normal, the side the shot came from, back in the map's frame)
  const b = at * 9;
  const [ax, ay, az] = [tri[b + 3] - tri[b], tri[b + 4] - tri[b + 1], tri[b + 5] - tri[b + 2]];
  const [bx, by, bz] = [tri[b + 6] - tri[b], tri[b + 7] - tri[b + 1], tri[b + 8] - tri[b + 2]];
  nrm.set(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx).normalize();
  if (nrm.dot(d) > 0) nrm.negate();
  nrm.applyQuaternion(q.invert());
  return { t: near * s, normal: [nrm.x, nrm.y, nrm.z] };
}
