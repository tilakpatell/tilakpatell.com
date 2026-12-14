// Architecture built from pieces: boxes, cylinders and any other geometry
// placed by their coordinates in metres, each given UVs in metres over its
// material’s tile (so a painted surface has the same texels a metre on a
// rib as on a wall) and merged into one mesh a material, whatever the count
// of pieces: a room of five hundred pieces is a dozen draws. The method is
// the owner’s reference station’s (its kit.js), with one thing added: a
// box’s edges are chamfered and shaded round (chamferBox), so a rib or a
// frame catches a line of light along its edge as a made thing does, in
// forty-four triangles where a rounded box takes three hundred.
//
// Knows three and no world. Either renderer: it sets three’s own attributes.
//
//   chamferBox(w, h, d, { bevel, tile, turn }) → BufferGeometry: a box about its middle, its twelve edges cut
//     back `bevel` metres and shaded round (the faces’ own normals at their corners: a chamfer’s shade runs
//     from one face’s to the next’s). 24 vertices, 44 triangles, closed. tile: metres a tile, its UVs
//     pos / tile on each face from a shift of the box’s own (no two boxes’ seams in line); 0: one tile a face
//   plainBox(w, h, d, { tile }) → three’s BoxGeometry with the same UVs (the lightest level’s, and a
//     decal’s slab)
//   BEVEL: the chamfer a piece takes where it names none, metres
//   createBuilder(parent, { bevel?, segments? }) → {
//     box(material, w, h, d, x, y, z, o?)       a box about (x, y, z)
//     span(material, x0, x1, y0, y1, z0, z1, o?) a box from its bounds
//     tube(material, radius, length, x, y, z, o?) a cylinder about (x, y, z), upright unless turned
//     add(material, geometry, x?, y?, z?, o?)    any geometry
//     count → pieces so far;  finish() → [Mesh], one a material and a pair of shadow flags, added to parent
//   }
//     o: { rx, ry, rz (radians, applied y then x then z), s | sx, sy, sz, tile, bevel, cast, recv,
//          sides (a tube’s, 12 at least), top (a tube’s other radius), open }
//     a material’s userData says how it is laid: tile (metres), worldUV (its UVs from where it stands
//     in the world, so two pieces of it meet with no seam), cast and recv where a piece names none
//     bevel: false or 0 builds every box plain (the lightest level); segments: a tube’s sides where it names none

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BEVEL = 0.02;
const MIN_SIDES = 12; // (the house style: nothing round under twelve sides)

// the shift a box’s UVs start from: its own, by its size, so no two boxes’ tiles line up
const shiftOf = (w, h, d) => (w * 0.37 + h * 0.61 + d * 0.83) % 1;

// a face’s two in-plane axes, by its normal’s axis: (u, v)
const PLANE = [
  [2, 1], // ±x: u along z, v up
  [0, 2], // ±y: u along x, v along z
  [0, 1], // ±z: u along x, v up
];

export function chamferBox(w, h, d, { bevel = BEVEL, tile = 0 } = {}) {
  const half = [w / 2, h / 2, d / 2];
  const b = Math.max(0, Math.min(bevel, Math.min(...half) * 0.49));
  const shift = shiftOf(w, h, d);
  const pos = [];
  const nor = [];
  const uv = [];
  // 24 vertices: face (axis a, sign s) × its four corners (su, sv), each with the face’s normal
  const at = (a, s, su, sv) => (a * 2 + (s > 0 ? 0 : 1)) * 4 + (su > 0 ? 0 : 1) * 2 + (sv > 0 ? 0 : 1);
  for (let a = 0; a < 3; a++)
    for (const s of [1, -1]) {
      const [ua, va] = PLANE[a];
      for (const su of [1, -1])
        for (const sv of [1, -1]) {
          const p = [0, 0, 0];
          p[a] = s * half[a];
          p[ua] = su * (half[ua] - b);
          p[va] = sv * (half[va] - b);
          pos.push(...p);
          const n = [0, 0, 0];
          n[a] = s;
          nor.push(...n);
          // (seen from outside a face reads the right way round: u runs the other way on the far side)
          const flip = a === 1 ? 1 : a === 0 ? -s : s;
          if (tile > 0) uv.push((p[ua] * flip) / tile + shift, p[va] / tile + shift * 0.7);
          else uv.push((p[ua] * flip) / (2 * half[ua]) + 0.5, p[va] / (2 * half[va]) + 0.5);
        }
    }
  const index = [];
  const v = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  // a triangle wound so its face looks away from the box’s middle
  const tri = (i, j, k) => {
    const [A, B, C] = [v(i), v(j), v(k)];
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const out = n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]);
    if (out >= 0) index.push(i, j, k);
    else index.push(i, k, j);
  };
  const quad = (i, j, k, l) => {
    tri(i, j, k);
    tri(i, k, l);
  };
  // which of a face’s corners lies toward (axis c, sign sc)
  const corner = (a, s, signs) => {
    const [ua, va] = PLANE[a];
    return at(a, s, signs[ua], signs[va]);
  };
  // the six faces
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) quad(at(a, s, 1, 1), at(a, s, 1, -1), at(a, s, -1, -1), at(a, s, -1, 1));
  if (b > 0) {
    // the twelve edges: between the faces of two axes, along the third
    for (let c = 0; c < 3; c++) {
      const a = (c + 1) % 3;
      const e = (c + 2) % 3;
      for (const sa of [1, -1])
        for (const se of [1, -1]) {
          const lo = [0, 0, 0];
          const hi = [0, 0, 0];
          lo[a] = hi[a] = sa;
          lo[e] = hi[e] = se;
          lo[c] = -1;
          hi[c] = 1;
          quad(corner(a, sa, lo), corner(a, sa, hi), corner(e, se, hi), corner(e, se, lo));
        }
    }
    // the eight corners
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) tri(corner(0, sx, [sx, sy, sz]), corner(1, sy, [sx, sy, sz]), corner(2, sz, [sx, sy, sz]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export function plainBox(w, h, d, { tile = 0 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile > 0) {
    const uv = g.attributes.uv;
    // (BoxGeometry’s faces in order: +x, −x, +y, −y, +z, −z, four corners each)
    const span = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
    const shift = shiftOf(w, h, d);
    for (let f = 0; f < 6; f++)
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(i, (uv.getX(i) * span[f][0]) / tile + shift, (uv.getY(i) * span[f][1]) / tile + shift * 0.7);
      }
  }
  return g;
}

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const at3 = new THREE.Vector3();
const scale3 = new THREE.Vector3();
function placed(x, y, z, o) {
  euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, o.order ?? 'YXZ');
  quat.setFromEuler(euler);
  const s = o.s ?? 1;
  scale3.set(o.sx ?? s, o.sy ?? s, o.sz ?? s);
  return m4.compose(at3.set(x, y, z), quat, scale3);
}

// a piece ready to merge: position, normal and uv alone, indexed, where it stands
function bare(geometry, matrix) {
  const g = geometry.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  g.applyMatrix4(matrix);
  // (a piece mirrored by its scale is wound the other way: turned back, so its faces still look out)
  if (matrix.determinant() < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  }
  return g;
}

// UVs from where each vertex stands: the plane its normal faces most, in metres over the tile
function worldUVs(g, tile) {
  const P = g.attributes.position;
  const N = g.attributes.normal;
  const U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const ax = Math.abs(N.getX(i));
    const ay = Math.abs(N.getY(i));
    const az = Math.abs(N.getZ(i));
    if (ay > ax && ay > az) U.setXY(i, P.getX(i) / tile, P.getZ(i) / tile);
    else if (ax > az) U.setXY(i, P.getZ(i) / tile, P.getY(i) / tile);
    else U.setXY(i, P.getX(i) / tile, P.getY(i) / tile);
  }
}

export function createBuilder(parent, { bevel = BEVEL, segments = 24 } = {}) {
  const buckets = new Map();
  let count = 0;
  const push = (geometry, material, matrix, o = {}) => {
    const g = bare(geometry, matrix);
    geometry.dispose();
    const laid = material.userData ?? {};
    if (laid.worldUV) worldUVs(g, laid.tile || 2);
    const lit = !material.isMeshBasicMaterial;
    const cast = o.cast ?? laid.cast ?? lit;
    const recv = o.recv ?? laid.recv ?? lit;
    const key = `${material.uuid}${cast ? 'c' : ''}${recv ? 'r' : ''}`;
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, (bucket = { material, cast, recv, list: [] }));
    bucket.list.push(g);
    count += 1;
  };
  const tileOf = (material, o) => o.tile ?? material.userData?.tile ?? 0;
  const b = {
    get count() {
      return count;
    },
    box(material, w, h, d, x, y, z, o = {}) {
      const cut = o.bevel ?? bevel;
      // (a slab thinner than twice its chamfer, a decal’s or a strip of light’s, is a plain box)
      const geometry = cut > 0 && Math.min(w, h, d) > cut * 4 ? chamferBox(w, h, d, { bevel: cut, tile: tileOf(material, o) }) : plainBox(w, h, d, { tile: tileOf(material, o) });
      push(geometry, material, placed(x, y, z, o), o);
      return b;
    },
    span(material, x0, x1, y0, y1, z0, z1, o = {}) {
      return b.box(material, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o);
    },
    tube(material, radius, length, x, y, z, o = {}) {
      const g = new THREE.CylinderGeometry(o.top ?? radius, radius, length, Math.max(MIN_SIDES, o.sides ?? segments), 1, Boolean(o.open));
      const tile = tileOf(material, o);
      if (tile > 0) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * Math.PI * 2 * radius) / tile, (uv.getY(i) * length) / tile);
      }
      push(g, material, placed(x, y, z, o), o);
      return b;
    },
    add(material, geometry, x = 0, y = 0, z = 0, o = {}) {
      push(geometry, material, placed(x, y, z, o), o);
      return b;
    },
    finish() {
      const made = [];
      for (const bucket of buckets.values()) {
        const g = mergeGeometries(bucket.list, false);
        for (const piece of bucket.list) piece.dispose();
        if (!g) continue;
        const mesh = new THREE.Mesh(g, bucket.material);
        mesh.castShadow = bucket.cast;
        mesh.receiveShadow = bucket.recv;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        parent?.add(mesh);
        made.push(mesh);
      }
      buckets.clear();
      return made;
    },
  };
  return b;
}
