// Shapes for the arrival’s sets (and the village’s street, which lends
// them): a room kit’s boxes are placed by their foot and turned about it,
// which suits walls and tables; an engine’s rods, a lamp’s frame and a
// window’s glazing bars are easier said by their middle, their axis or
// their two ends. Each shape here goes into the kit’s buckets, so it is
// merged with the rest of the set, one mesh a material.
//
//   shapes(kit, { at: [x, y, z], round }) → {   (round: 1, or less for a phone’s set: fewer sides to every round thing)
//     box(mat, cx, cy, cz, w, h, d, { rx, ry, rz })     a box by its middle
//     cyl(mat, cx, cy, cz, r0, r1, len, axis, { seg, open, from, arc })  a cylinder by its middle, along 'x' | 'y' | 'z' (r0 at the + end)
//     rod(mat, a, b, r, { seg, r1 })                     a cylinder from point a to point b
//     ring(mat, cx, cy, cz, R, r, axis, { seg, tube, arc })  a torus about an axis
//     ball(mat, cx, cy, cz, r, { sx, sy, sz, seg, top })  a sphere (top: its upper half only)
//     cone(mat, cx, cy, cz, r, h, { seg, ry })           a cone, its foot at cy
//     plate(mat, shape, depth, { at, rx, ry, rz })       a THREE.Shape (holes and all) with a thickness
//     quad(mat, cx, cy, cz, w, d, { ry })                a flat card lying on the ground, its uv 0…1
//     geo(mat, geometry, { at, rx, ry, rz, s })          any geometry
//     at(x, y, z) → the same shapes about another origin
//   }
//   release(root) → every mesh under it told it is gone (the renderer keeps a mesh’s render objects,
//     its shadow pass’s too, until the mesh itself says so: freeing its geometry and material is not enough)

import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const AXIS = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] };

export function shapes(kit, { at: origin = [0, 0, 0], round = 1 } = {}) {
  const [ox, oy, oz] = origin;
  // (round: how round a round thing is, of what its builder asked: a phone’s set is the same shapes
  // turned from fewer sides, never fewer than a pentagon’s)
  const n = (seg, least = 5) => (round === 1 ? seg : Math.max(Math.min(seg, least), Math.round(seg * round)));
  const put = (mat, g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x + ox, y + oy, z + oz);
    if (Array.isArray(s)) _s.set(...s);
    else _s.set(s, s, s);
    g.applyMatrix4(_m.compose(_p, _q, _s));
    kit.add(mat, g);
  };
  const S = {
    box(mat, cx, cy, cz, w, h, d, { rx = 0, ry = 0, rz = 0 } = {}) {
      put(mat, new THREE.BoxGeometry(w, h, d), cx, cy, cz, rx, ry, rz);
    },
    cyl(mat, cx, cy, cz, r0, r1, len, axis = 'y', { seg = 12, open = false, from = 0, arc = Math.PI * 2 } = {}) {
      const [rx, ry, rz] = AXIS[axis];
      put(mat, new THREE.CylinderGeometry(r0, r1, len, n(seg), 1, open, from, arc), cx, cy, cz, rx, ry, rz);
    },
    rod(mat, a, b, r, { seg = 6, r1 = r } = {}) {
      _a.set(...a);
      _b.set(...b);
      const len = _a.distanceTo(_b);
      if (len < 1e-5) return;
      const g = new THREE.CylinderGeometry(r1, r, len, n(seg, 4), 1);
      _q.setFromUnitVectors(UP, _b.clone().sub(_a).divideScalar(len));
      _p.copy(_a).add(_b).multiplyScalar(0.5);
      _p.x += ox;
      _p.y += oy;
      _p.z += oz;
      g.applyMatrix4(_m.compose(_p, _q, _s.set(1, 1, 1)));
      kit.add(mat, g);
    },
    ring(mat, cx, cy, cz, R, r, axis = 'y', { seg = 24, tube = 6, arc = Math.PI * 2, turn = 0 } = {}) {
      // (a torus lies in xy, about z)
      const g = new THREE.TorusGeometry(R, r, n(tube, 4), n(seg, 8), arc);
      if (turn) g.rotateZ(turn);
      const rot = { x: [0, Math.PI / 2, 0], y: [Math.PI / 2, 0, 0], z: [0, 0, 0] }[axis];
      put(mat, g, cx, cy, cz, ...rot);
    },
    ball(mat, cx, cy, cz, r, { sx = 1, sy = 1, sz = 1, seg = 12, top = false, rx = 0, ry = 0, rz = 0 } = {}) {
      const g = new THREE.SphereGeometry(r, n(seg), Math.max(3, Math.round(n(seg) * (top ? 0.4 : 0.7))), 0, Math.PI * 2, 0, top ? Math.PI / 2 : Math.PI);
      put(mat, g, cx, cy, cz, rx, ry, rz, [sx, sy, sz]);
    },
    cone(mat, cx, cy, cz, r, h, { seg = 8, ry = 0, rx = 0, rz = 0 } = {}) {
      const g = new THREE.ConeGeometry(r, h, n(seg, 4));
      g.translate(0, h / 2, 0);
      put(mat, g, cx, cy, cz, rx, ry, rz);
    },
    plate(mat, shape, depth, { at = [0, 0, 0], rx = 0, ry = 0, rz = 0 } = {}) {
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
      g.translate(0, 0, -depth / 2);
      put(mat, g, at[0], at[1], at[2], rx, ry, rz);
    },
    quad(mat, cx, cy, cz, w, d, { ry = 0 } = {}) {
      const g = new THREE.PlaneGeometry(w, d);
      put(mat, g, cx, cy, cz, -Math.PI / 2, ry, 0);
    },
    geo(mat, g, { at = [0, 0, 0], rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
      put(mat, g, at[0], at[1], at[2], rx, ry, rz, s);
    },
    at: (x, y, z) => shapes(kit, { at: [ox + x, oy + y, oz + z], round }),
  };
  return S;
}

// a rectangle with rectangular holes, in xy: a wall’s face with its windows cut out
export function pierced(w, h, holes = [], { round = 0 } = {}) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  for (const [x, y, hw, hh, arch = round] of holes) {
    const p = new THREE.Path();
    p.moveTo(x - hw / 2, y);
    p.lineTo(x + hw / 2, y);
    if (arch > 0) {
      p.lineTo(x + hw / 2, y + hh - arch);
      p.absellipse(x, y + hh - arch, hw / 2, arch, 0, Math.PI, false);
    } else {
      p.lineTo(x + hw / 2, y + hh);
      p.lineTo(x - hw / 2, y + hh);
    }
    p.closePath();
    s.holes.push(p);
  }
  return s;
}

// a seeded 0…1, so a set is the same set every visit
export function seeded(seed = 1) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const GONE = { type: 'dispose' };
export function release(root) {
  root?.traverse?.((o) => {
    if (o.isMesh) o.dispatchEvent(GONE);
  });
}
