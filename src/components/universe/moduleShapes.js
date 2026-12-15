// The shapes the core systems that show (modules.js: cargo pods, a scanner dish) are made of, and the ways they're
// put together: geometries placed and merged into one, a pair across the
// ship's middle, a skin's texture coordinates projected from whichever way a
// face looks. In the ship's own frame (BUILT units, nose −z, x to starboard).
//
// boxUV(g, repeat): the skin's coordinates, so the panels land at one size on any shape
// merge([[geometry, position, rotation, scale], …]) → one geometry
// both(list): a list given for +x and its mirror's placings; mirrorX(g), pairOf(g)
// rounded(w, h, d, r), tube(r, len, seg), LAY: the stock pieces
// frame(pos, rot) → a matrix; moved(g, m); at3(m, p) → a point through it

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// a skin's texture coordinates, projected from whichever way each face looks,
// so the panels land at one size on any shape, as they do on the hull
export function boxUV(g, repeat) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const n = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const put = (i) => {
    const x = Math.abs(n.x);
    const y = Math.abs(n.y);
    const z = Math.abs(n.z);
    const [u, v] = x >= y && x >= z ? [p.getZ(i), p.getY(i)] : y >= z ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * repeat;
    uv[i * 2 + 1] = v * repeat;
  };
  if (g.index) {
    if (!g.attributes.normal) g.computeVertexNormals();
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(g.attributes.normal, i);
      put(i);
    }
  } else {
    for (let i = 0; i + 2 < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      n.subVectors(c, b).cross(a.sub(b));
      for (let k = 0; k < 3; k++) put(i + k);
    }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// geometries placed by [geometry, position, rotation, scale], merged into one
export function merge(list) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const geos = list.map(([geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]]) => {
    m.compose(new THREE.Vector3(...pos), q.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g.applyMatrix4(m);
  });
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  return merged;
}
// both sides of a part given for +x (each side's own geometry, so the
// mirrored side isn't wound inside out). Only the placing is mirrored: a
// geometry built where it goes (a pipe along its curve) is pairOf's.
export const both = (list) => [...list, ...list.map(([g, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], s]) => [g.clone(), [-x, y, z], [rx, -ry, -rz], s])];
export const rounded = (w, h, d, r = Math.min(w, h, d) * 0.3) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) / 2 - 1e-6));
export const tube = (r, len, seg = 32) => new THREE.CylinderGeometry(r, r, len, seg); // (stood on y)
export const LAY = [Math.PI / 2, 0, 0]; // (a CylinderGeometry laid along z, its top toward +z)
// a geometry's mirror across the ship's middle (x → −x), wound the right way out
export function mirrorX(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, -p.getX(i));
    if (n) n.setX(i, -n.getX(i));
  }
  // (flipped, each triangle's turn reverses: swap its second and third corners)
  for (const a of [p, n, uv].filter(Boolean)) {
    for (let i = 0; i + 2 < a.count; i += 3) {
      for (let k = 0; k < a.itemSize; k++) {
        const t = a.getComponent(i + 1, k);
        a.setComponent(i + 1, k, a.getComponent(i + 2, k));
        a.setComponent(i + 2, k, t);
      }
    }
  }
  return g;
}
// a geometry already placed, and its mirror, as one
export const pairOf = (geo) => {
  const g = mergeGeometries([geo, mirrorX(geo)]);
  geo.dispose();
  return g;
};
// a geometry moved by a matrix (a pod's, a fin's), for a group of pieces built in its own frame
export const moved = (geo, matrix) => geo.applyMatrix4(matrix);
export const frame = (pos, rot = [0, 0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
export const at3 = (matrix, p) => new THREE.Vector3(...p).applyMatrix4(matrix).toArray();
