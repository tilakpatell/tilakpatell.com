// Architecture built from pieces: boxes, cylinders and any other geometry
// placed by their coordinates in metres, each given UVs in metres over its
// material’s tile (so a painted surface has the same texels a metre on a
// rib as on a wall) and merged into one mesh a material, whatever the count
// of pieces: a room of five hundred pieces is a dozen draws. The owner’s
// reference station’s builder (its kit.js), call for call, so a room written
// for it builds here unchanged.
//
// Knows three and no world. Either renderer: it sets three’s own attributes.
//
//   boxGeo(w, h, d, tile = 0, round = 0) → a box about its middle. tile: metres a tile, its UVs
//     metres / tile on each face from a shift of the box’s own (no two boxes’ seams in line); 0: one tile a
//     face. round: its edges’ radius, metres (three’s RoundedBoxGeometry, its own UVs)
//   createBuilder(parent) → {
//     box(material, w, h, d, x, y, z, o?)        a box about (x, y, z)
//     bb(material, x0, x1, y0, y1, z0, z1, o?)   a box from its bounds
//     cyl(material, radius, height, x, y, z, o?) a cylinder about (x, y, z), upright unless turned
//     geo(material, geometry, x?, y?, z?, o?)    any geometry
//     count → pieces so far;  finish() → [Mesh], one a material and a pair of shadow flags, added to parent
//   }
//     o: { rx, ry, rz (radians, applied y then x then z), s | sx, sy, sz, tile, round, cast, recv,
//          seg (a cylinder’s sides: 12 at least, the house style), r2 (its top’s radius), open }
//     a material’s userData says how it is laid: tile (metres), worldUV (its UVs from where it stands
//     in the world, so two pieces of it meet with no seam)
//   mesh(parent, geometry, material, x?, y?, z?, o?) → a mesh of its own (what moves, what is seen through)

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MIN_SIDES = 12; // (the house style: nothing round under twelve sides)

export function boxGeo(w, h, d, tile = 0, round = 0) {
  const g = round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d);
  if (tile && !round) {
    const uv = g.attributes.uv;
    // (BoxGeometry’s faces in order: +x, −x, +y, −y, +z, −z, four corners each)
    const dims = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
    const off = (w * 0.37 + h * 0.61 + d * 0.83) % 1;
    for (let f = 0; f < 6; f++)
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile + off, (uv.getY(i) * dims[f][1]) / tile + off * 0.7);
      }
  }
  return g;
}

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const at3 = new THREE.Vector3();
const scale3 = new THREE.Vector3();
function placed(x, y, z, o = {}) {
  euler.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ');
  quat.setFromEuler(euler);
  const s = o.s ?? 1;
  scale3.set(o.sx ?? s, o.sy ?? s, o.sz ?? s);
  return m4.compose(at3.set(x, y, z), quat, scale3).clone();
}

export function createBuilder(parent) {
  const buckets = new Map();
  let count = 0;
  const push = (geometry, material, matrix, o = {}) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.applyMatrix4(matrix);
    if (material.userData.worldUV && g.attributes.uv) {
      const P = g.attributes.position;
      const N = g.attributes.normal;
      const U = g.attributes.uv;
      const t = material.userData.tile || 2;
      for (let i = 0; i < P.count; i++) {
        const ax = Math.abs(N.getX(i));
        const ay = Math.abs(N.getY(i));
        const az = Math.abs(N.getZ(i));
        if (ay > ax && ay > az) U.setXY(i, P.getX(i) / t, P.getZ(i) / t);
        else if (ax > az) U.setXY(i, P.getZ(i) / t, P.getY(i) / t);
        else U.setXY(i, P.getX(i) / t, P.getY(i) / t);
      }
    }
    const cast = o.cast ?? !material.isMeshBasicMaterial;
    const recv = o.recv ?? !material.isMeshBasicMaterial;
    const key = material.uuid + (cast ? 'c' : '') + (recv ? 'r' : '');
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, (bucket = { material, cast, recv, list: [] }));
    bucket.list.push(g);
    count += 1;
    return b;
  };
  const b = {
    get count() {
      return count;
    },
    box: (material, w, h, d, x, y, z, o = {}) => push(boxGeo(w, h, d, o.tile ?? material.userData.tile ?? 0, o.round || 0), material, placed(x, y, z, o), o),
    bb: (material, x0, x1, y0, y1, z0, z1, o = {}) => b.box(material, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o),
    cyl(material, r, h, x, y, z, o = {}) {
      const g = new THREE.CylinderGeometry(o.r2 ?? r, r, h, Math.max(MIN_SIDES, o.seg || 24), 1, Boolean(o.open));
      const tile = o.tile ?? material.userData.tile ?? 0;
      if (tile) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 6.283 * r) / tile, (uv.getY(i) * h) / tile);
      }
      return push(g, material, placed(x, y, z, o), o);
    },
    geo: (material, g, x = 0, y = 0, z = 0, o = {}) => push(g, material, placed(x, y, z, o), o),
    finish() {
      const made = [];
      for (const bucket of buckets.values()) {
        const g = mergeGeometries(bucket.list, false);
        for (const piece of bucket.list) piece.dispose();
        if (!g) continue;
        const m = new THREE.Mesh(g, bucket.material);
        m.castShadow = bucket.cast;
        m.receiveShadow = bucket.recv;
        parent?.add(m);
        made.push(m);
      }
      buckets.clear();
      return made;
    },
  };
  return b;
}

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
  if (o.s) m.scale.setScalar(o.s);
  m.castShadow = o.cast ?? !material.isMeshBasicMaterial;
  m.receiveShadow = o.recv ?? !material.isMeshBasicMaterial;
  parent.add(m);
  return m;
}
