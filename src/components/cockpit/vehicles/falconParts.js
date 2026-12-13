// What the Falcon's finer parts are made with (./falconYoke.js, ./falconCabin.js,
// ./falconHull.js): shapes placed in the cockpit's space and merged a
// material at a time, so a console of plates is one draw however many there
// are; hex bolts stood on a surface, all of them one draw; and the little
// canvases a part wears (worn grips, quilted leather, label strips), each
// drawn once at load.
//
//   merged(parts) → BufferGeometry: the parts (already placed) as one,
//     position, normal and uv kept (a part with no uv gets zeros)
//   placed(geo, at, turn, scale) → geo, moved there (turn: a Quaternion or an Euler)
//   creasedBox(w, h, d, r) → a bevelled box with sharp edges and smooth bevels
//   lathe(profile, segs) → a turned part from [[r, y], …] (up its +y)
//   boltField(spots, mat, { radius }) → InstancedMesh of hex heads: spots
//     [{ at, n, s }], n out of the surface, s its size (1 the radius's)
//   inward(geo) → geo turned inside out (its faces and normals), for a wall seen from within
//   along(a, b, pitch, inset) → points from a to b every `pitch` (the ends kept in by `inset`)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased } from '../../../lib/three/grain';
import { roundedBox } from '../kit';

const KEEP = ['position', 'normal', 'uv'];

export function merged(parts) {
  const flat = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (g !== p) p.dispose();
    for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  });
  const out = mergeGeometries(flat);
  for (const g of flat) g.dispose();
  return out;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
export function placed(geo, at = [0, 0, 0], turn = null, scale = 1) {
  if (turn?.isEuler) _q.setFromEuler(turn);
  else if (turn?.isQuaternion) _q.copy(turn);
  else _q.identity();
  _s.setScalar(1);
  if (Array.isArray(scale)) _s.set(...scale);
  else _s.setScalar(scale);
  return geo.applyMatrix4(_m.compose(Array.isArray(at) ? new THREE.Vector3(...at) : at, _q, _s));
}

export function creasedBox(w, h, d, r = 0.006) {
  return creased(roundedBox(w, h, d, r, 1), 0.6);
}

export function lathe(profile, segs = 16) {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segs,
  );
}

const Y = new THREE.Vector3(0, 1, 0);
export function boltField(spots, mat, { radius = 0.0045 } = {}) {
  const head = new THREE.CylinderGeometry(radius, radius * 1.05, radius * 0.7, 6, 1, false).translate(0, radius * 0.35, 0);
  const washer = new THREE.CylinderGeometry(radius * 1.45, radius * 1.5, radius * 0.25, 8, 1, true).translate(0, radius * 0.12, 0);
  const geo = merged([head, washer]);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  spots.forEach((sp, i) => {
    q.setFromUnitVectors(Y, sp.n.clone().normalize());
    spin.setFromAxisAngle(Y, (i * 1.7) % (Math.PI / 3));
    mesh.setMatrixAt(i, _m.compose(sp.at, q.multiply(spin), _s.setScalar(sp.s ?? 1)));
  });
  mesh.count = spots.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function along(a, b, pitch, inset = 0) {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.floor((len - inset * 2) / pitch));
  const out = [];
  for (let i = 0; i <= n; i++) out.push(a.clone().lerp(b, (inset + ((len - inset * 2) * i) / n) / len));
  return out;
}

export function inward(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name];
    for (let i = 0; i < a.count; i += 3)
      for (let c = 0; c < a.itemSize; c++) {
        const t = a.array[(i + 1) * a.itemSize + c];
        a.array[(i + 1) * a.itemSize + c] = a.array[(i + 2) * a.itemSize + c];
        a.array[(i + 2) * a.itemSize + c] = t;
      }
  }
  const n = g.attributes.normal;
  if (n) for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
  return g;
}
