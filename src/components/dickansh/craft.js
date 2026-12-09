// The stations' joinery: the few shapes the towel area, the picture hall and
// the net centre are built from, each with its UVs in metres (so a scan or a
// painted weave lies on it at its real size, whatever the part's own size),
// and a bench to gather them on: every part of one surface in a station is
// one merged mesh, coloured corner by corner.
//
// box(w, h, d, x, y, z, seg?) · rbox(w, h, d, x, y, z, r) → a box, its middle there
// cyl(r0, r1, h, x, y, z, seg) → a cylinder, its foot there
// rod(a, b, r, seg) → a cylinder from point a to point b ([x, y, z] each)
// tube(points, r, seg, per) → a tube through the points (Vector3s)
// lathe(profile, x, y, z, seg) → [radius, height] pairs turned round y
// bamboo(a, b, r) → a cane from a to b, a node every hand or two
// turned(geo, { rx, ry, rz, at }) → the geometry turned, then moved
// weld(geometries) → one geometry of them all
// bench() → { add(surface, colour, ...geometries), mesh(surface, material, keep, { indexed }),
//   surfaces() }: the parts by surface, and each surface's one mesh

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// a box's faces come px, nx, py, ny, pz, nz, four corners each: each face's
// UVs stretched to its own two sides, in metres
function boxUV(geo, w, h, d) {
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const [su, sv] = ax > 0.9 ? [d, h] : ay > 0.9 ? [w, d] : [w, h];
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  return geo;
}

export const box = (w, h, d, x = 0, y = 0, z = 0, seg = [1, 1, 1]) => boxUV(new THREE.BoxGeometry(w, h, d, ...seg), w, h, d).translate(x, y, z);

export const rbox = (w, h, d, x = 0, y = 0, z = 0, r = 0.04, seg = 1) => {
  const geo = new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));
  // (its corners turn its faces' normals: a corner's UVs go with the side it mostly faces)
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  const pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const [ax, ay, az] = [Math.abs(nrm.getX(i)), Math.abs(nrm.getY(i)), Math.abs(nrm.getZ(i))];
    if (ax >= ay && ax >= az) uv.setXY(i, pos.getZ(i), pos.getY(i));
    else if (ay >= az) uv.setXY(i, pos.getX(i), pos.getZ(i));
    else uv.setXY(i, pos.getX(i), pos.getY(i));
  }
  return geo.translate(x, y, z);
};

export function cyl(r0, r1, h, x = 0, y = 0, z = 0, seg = 10) {
  const geo = new THREE.CylinderGeometry(r0, r1, h, seg);
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  const r = Math.max(r0, r1);
  for (let i = 0; i < uv.count; i++) {
    // (the side goes round and up, the ends are discs)
    if (Math.abs(nrm.getY(i)) < 0.9) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r, uv.getY(i) * h);
    else uv.setXY(i, uv.getX(i) * 2 * r, uv.getY(i) * 2 * r);
  }
  return geo.translate(x, y + h / 2, z);
}

const UP = new THREE.Vector3(0, 1, 0);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);

// stood along y from its foot, laid from a to b
function lay(geo, a, b) {
  va.set(...a);
  vb.set(...b).sub(va);
  q.setFromUnitVectors(UP, vb.clone().normalize());
  return geo.applyMatrix4(m4.compose(va, q, one));
}

export const rod = (a, b, r = 0.03, seg = 8, r1 = r) => lay(cyl(r1, r, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0, 0, 0, seg), a, b);

// (`per`: lengths of it a metre: a slack string wants few, a tangled cable more)
export function tube(points, r = 0.02, seg = 5, per = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const len = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, Math.max(4, Math.round(len * per)), r, seg, false);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * 2 * Math.PI * r);
  return geo;
}

export function lathe(profile, x = 0, y = 0, z = 0, seg = 16) {
  const geo = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg);
  const top = Math.max(...profile.map((p) => p[1]));
  const wide = Math.max(...profile.map((p) => p[0]));
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * wide, uv.getY(i) * top);
  geo.computeVertexNormals();
  return geo.translate(x, y, z);
}

// a cane: a little wider at each node, narrower toward its top
export function bamboo(a, b, r = 0.06, every = 0.5) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const profile = [[r * 1.02, 0]];
  const nodes = Math.max(1, Math.round(len / every));
  for (let i = 1; i <= nodes; i++) {
    const h = (i / nodes) * len;
    const taper = r * (1 - 0.22 * (h / len));
    if (i < nodes) profile.push([taper * 0.96, h - 0.03], [taper * 1.17, h], [taper * 0.97, h + 0.03]);
  }
  profile.push([r * 0.76, len]);
  return lay(lathe(profile, 0, 0, 0, 7), a, b);
}

export function turned(geo, { rx = 0, ry = 0, rz = 0, at = [0, 0, 0] } = {}) {
  if (rx) geo.rotateX(rx);
  if (rz) geo.rotateZ(rz);
  if (ry) geo.rotateY(ry);
  return geo.translate(at[0], at[1], at[2]);
}

// every corner one colour (for a merged mesh of many); `shade(x, y, z)` may
// darken or lighten each corner from where it is
export function tint(geo, hex, shade = null) {
  const c = new THREE.Color(hex);
  const pos = geo.attributes.position;
  const a = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = shade ? shade(pos.getX(i), pos.getY(i), pos.getZ(i)) : 1;
    a.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// what a merged mesh needs every part to have, and nothing else
function plain(geo, per) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  if (per !== 1) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / per, uv.getY(i) / per);
  }
  return g;
}

// many parts as one geometry, whatever each was made as (the parts are let go)
export function weld(geos) {
  const flat = geos.map((g) => plain(g, 1));
  const out = mergeGeometries(flat);
  flat.forEach((g) => g.dispose());
  return out;
}

// `sizes`: surface → the metres one repeat of its picture covers. A surface
// named 'paint:fine' is paint's small things, a mesh of their own (for the
// station to leave out from far off: ./terrace.js's nearOnly)
export function bench(sizes = {}) {
  const parts = new Map();
  return {
    add(surface, hex, ...geos) {
      if (!parts.has(surface)) parts.set(surface, []);
      for (const geo of geos.flat()) parts.get(surface).push(plain(geo.attributes.color ? geo : tint(geo, hex), sizes[surface.split(':')[0]] ?? 1));
      return this;
    },
    surfaces: () => [...parts.keys()],
    // the group moved as one (a kiosk built at the origin, then stood where it goes)
    count: (surface) => parts.get(surface)?.length ?? 0,
    move(from, matrix) {
      for (const [surface, list] of parts) for (let i = from[surface] ?? 0; i < list.length; i++) list[i].applyMatrix4(matrix);
    },
    marks() {
      return Object.fromEntries([...parts].map(([surface, list]) => [surface, list.length]));
    },
    // (`indexed`: the corners every part shares, colour, UV and normal alike,
    // made one, so the chip shades each once and not once a triangle; a hard
    // edge stays hard, its two sides' normals differing)
    mesh(surface, material, keep = (x) => x, { indexed = false } = {}) {
      const list = parts.get(surface);
      if (!list?.length) return null;
      let geo = mergeGeometries(list);
      if (indexed) {
        const shared = mergeVertices(geo, 1e-4);
        geo.dispose();
        geo = shared;
      }
      const mesh = new THREE.Mesh(keep(geo), material);
      list.forEach((g) => g.dispose());
      parts.delete(surface);
      return mesh;
    },
  };
}

// a thing built about the origin, then stood at (x, z) and turned: what's
// added to the bench inside `make` is moved together
export function stood(b, { x = 0, y = 0, z = 0, turn = 0 }, make) {
  const from = b.marks();
  make();
  b.move(from, m4.compose(va.set(x, y, z), q.setFromAxisAngle(UP, turn), one));
}

// a cloth as a grid of corners: `at(u, v)` → [x, y, z, shade?] for u across
// and v down it (each 0 to 1); its UVs are u and v times `uv`
export function sheet(across, down, at, { hex = 0xffffff, uv = [1, 1] } = {}) {
  const c = new THREE.Color(hex);
  const pos = [];
  const uvs = [];
  const col = [];
  const idx = [];
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      const [x, y, z, k = 1] = at(i / across, j / down);
      pos.push(x, y, z);
      uvs.push((i / across) * uv[0], (1 - j / down) * uv[1]);
      col.push(c.r * k, c.g * k, c.b * k);
    }
  const w = across + 1;
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) idx.push(j * w + i, (j + 1) * w + i, j * w + i + 1, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
