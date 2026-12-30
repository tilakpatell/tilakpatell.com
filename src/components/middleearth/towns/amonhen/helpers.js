// Amon Hen’s small helpers, shared by its builders: colour by a field,
// merged and swept geometry, rods, grids. Moved out of props.js as they were.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, makeCanvas, makeNoise, mix, paintPixels, smooth } from '../../../../lib/paint';
import { boxUV } from '../../shire/build';
import { geoOf, gridIdx, prof, rod, sweep3, tint } from '../propKit';

export { geoOf, gridIdx, prof, rod, sweep3, tint };

export const TAU = Math.PI * 2;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = (hex) => new THREE.Color(hex);
export const UP = V3(0, 1, 0);

// Three dimensions of lumps from the two-dimensional noise.
export const noise3 = (n, x, y, z) => (n(x + 31.7, y + z * 0.61) + n(y + 11.3, z + x * 0.47) + n(z + 7.1, x + y * 0.53)) / 3;

export const _kc = new THREE.Color();
export const _kd = new THREE.Color();

// One geometry, coloured in its vertices, from several, for instancing:
// unindexed, each part keeping its own normals; texture coordinates too
// when `uv` (for a textured material).
export function oneGeo(list, { uv = false } = {}) {
  const keep = uv ? ['position', 'normal', 'color', 'uv'] : ['position', 'normal', 'color'];
  const out = list.map((geo) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (uv && !g.attributes.uv) boxUV(g, 0.5);
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    return g;
  });
  const g = mergeGeometries(out, false);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export const shapeOf = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
export const ext = (shape, depth, bevel = 0, curve = 6) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, curveSegments: curve });

export const _pv = V3();
export const _nv = V3();

// Only those triangles of a geometry whose middle passes test(centre).
export function keepTris(geo, test) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  const keep = [];
  const c = V3();
  for (let i = 0; i < p.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(_pv.fromBufferAttribute(p, i + k));
    if (test(c.multiplyScalar(1 / 3))) keep.push(i);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const n = attr.itemSize;
    const arr = new Float32Array(keep.length * 3 * n);
    keep.forEach((i, j) => arr.set(attr.array.subarray(i * n, (i + 3) * n), j * 3 * n));
    out.setAttribute(name, new THREE.BufferAttribute(arr, n));
  }
  return out;
}

// A point and the way along at s (0..1) on a curve, for setting rings round
// a horn or a log.
export const _zAxis = V3(0, 0, 1);
export function ringAt(curve, s, geo) {
  const p = curve.getPointAt(s);
  const t = curve.getTangentAt(s);
  return geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_zAxis, t)).translate(p.x, p.y, p.z);
}

// The light of the woods for metal and polished wood to catch, mapped round
// a sphere: a pale warm sky, the sun gold and low, the dark of the trees
// round the horizon and the brown floor below.
export function envCanvas() {
  const n = makeNoise(5);
  const c = makeCanvas(128, 64);
  paintPixels(c, (u, v, out) => {
    const up = 1 - v * 2;
    const sky = smooth(0, 0.8, up);
    const sun = Math.exp(-(((u - 0.62) / 0.07) ** 2) - ((up - 0.22) / 0.1) ** 2);
    const edge = 0.1 + (fbm(n, u * 16, 0.5, { period: 16, octaves: 3 }) - 0.5) * 0.3;
    const tree = 1 - smooth(edge - 0.03, edge + 0.03, up);
    const floor = smooth(0, -0.3, up);
    out[0] = mix(mix(mix(mix(236, 140, sky), 255, sun), 58, tree), 74, floor);
    out[1] = mix(mix(mix(mix(214, 170, sky), 222, sun), 70, tree), 60, floor);
    out[2] = mix(mix(mix(mix(168, 204, sky), 150, sun), 40, tree), 38, floor);
  });
  return c;
}
