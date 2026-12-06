// The shapes the party's festival animals are made of (./heroelephants.js's
// temple elephants, ./herodesi.js's gangireddu bulls): still parts merged a
// material at a time (one geometry each, for an instanced draw or a mesh that
// moves), rods between two points, tubes that taper (tusks, tails, horns),
// and a cloth over a back (a jhool, a bull's quilt) with its picture's u
// across it and v along it; and a painted canvas that is nothing where there's
// no canvas to paint on (under node, in a test).
//
// painted(w, h, draw) → a CanvasTexture or null
// pieces({ coarse }) → { unit(name), add(mat, geo | unitName, at), done() → [[mat, geo]] }
//   (`coarse`, for low detail: the unit shapes in about half the segments)
//   (`at`: { p, r, s, q, order } or a Matrix4; unit shapes are radius 1: 'sphere',
//   'ball', 'half' (a dome, +y), 'cyl' (a metre long), 'cone', 'rope' (a thin
//   ring in xy), 'disc' (facing +z), 'box')
// matrixOf(at) → a Matrix4; rod(P, mat, a, b, r); along(P, mat, unit, p, dir, s, from)
// taperTube(points, r0, r1, tubular, radial) → { geo, curve }
// drapeProfile({ rx, ry, y0, arc, hem, flare }) → at(s) → { x, y, nx, ny }
// drapeGeometry(at, z0, z1) → the cloth; onCloth(P, mat, at, s, z, r) → a sequin on it

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './herokit';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const UP = new THREE.Vector3(0, 1, 0);
const OUT = new THREE.Vector3(0, 0, 1);

// a picture on a canvas, or null where there's no canvas to paint on (under node)
export function painted(w, h, draw) {
  if (typeof document === 'undefined') return null;
  try {
    return paint(w, h, draw);
  } catch {
    return null;
  }
}

// ---- still parts, merged a material at a time ----
const KEEP = ['position', 'normal', 'uv'];
// Keep the shared vertices of rounded shapes and preserve authored hard edges.
export function indexedPiece(geometry) {
  const { attributes } = geometry;
  const count = attributes.position.count;
  for (const name of Object.keys(attributes)) if (!KEEP.includes(name)) geometry.deleteAttribute(name);
  if (!attributes.normal) geometry.computeVertexNormals();
  if (!attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  if (!geometry.index) {
    const IndexArray = count > 65535 ? Uint32Array : Uint16Array;
    const index = IndexArray.from({ length: count }, (_, i) => i);
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
  }
  geometry.clearGroups();
  return geometry;
}
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
export function matrixOf(at = {}) {
  if (at.isMatrix4) return at;
  const r = at.r ?? [0, 0, 0];
  const s = at.s ?? 1;
  const q = at.q ?? _q.setFromEuler(_e.set(r[0], r[1], r[2], at.order ?? 'XYZ'));
  return new THREE.Matrix4().compose(new THREE.Vector3(...(at.p ?? [0, 0, 0])), q, typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
}

// unit shapes (a metre across, or of radius 1), made once
const UNITS = {
  sphere: () => new THREE.SphereGeometry(1, 22, 16),
  ball: () => new THREE.SphereGeometry(1, 8, 6),
  half: () => new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2),
  cyl: () => new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: () => new THREE.ConeGeometry(1, 1, 10),
  rope: () => new THREE.TorusGeometry(1, 0.035, 6, 32),
  disc: () => new THREE.CircleGeometry(1, 10),
  box: () => new THREE.BoxGeometry(1, 1, 1),
};

// (and coarser, for low detail: about half the segments)
const COARSE = {
  sphere: () => new THREE.SphereGeometry(1, 12, 8),
  ball: () => new THREE.SphereGeometry(1, 6, 4),
  half: () => new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI / 2),
  cyl: () => new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: () => new THREE.ConeGeometry(1, 1, 6),
  rope: () => new THREE.TorusGeometry(1, 0.035, 4, 16),
  disc: () => new THREE.CircleGeometry(1, 8),
  box: () => new THREE.BoxGeometry(1, 1, 1),
};

export function pieces({ coarse = false } = {}) {
  const lists = new Map();
  const units = {};
  const P = {
    unit: (name) => (units[name] ??= (coarse ? COARSE : UNITS)[name]()),
    add(mat, geo, at) {
      const source = typeof geo === 'string' ? P.unit(geo) : geo;
      const g = indexedPiece(source.clone()).applyMatrix4(matrixOf(at));
      if (!lists.has(mat)) lists.set(mat, []);
      lists.get(mat).push(g);
      if (typeof geo !== 'string') geo.dispose();
    },
    // [[material, merged geometry]], and the units let go
    done() {
      const out = [];
      for (const [mat, list] of lists) {
        const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
        out.push([mat, merged]);
        for (const g of list) if (g !== merged) g.dispose();
      }
      lists.clear();
      for (const k of Object.keys(units)) units[k].dispose();
      return out;
    },
  };
  return P;
}

// a rod of radius r from a to b ([x, y, z]s)
export function rod(P, mat, a, b, r, shape = 'cyl') {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(A);
  const len = d.length();
  P.add(mat, shape, { p: A.addScaledVector(d, 0.5).toArray(), q: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), s: [r, len, r] });
}
// something unit-sized, its +y (or `from`) turned along `dir`
export const along = (P, mat, shape, p, dir, s, from = UP) => P.add(mat, shape, { p, q: new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(...dir).normalize()), s });

// a tube through points, thinning from r0 to r1
export function taperTube(points, r0, r1, tubular = 18, radial = 9) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const pos = g.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    curve.getPointAt(i / tubular, c);
    const r = lerp(r0, r1, i / tubular);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return { geo: g, curve };
}

// a cloth over a back, seen end on: over the top an arc of an ellipse (rx,
// ry round y0, `arc` either side of the top), then straight down each side,
// flaring a little, to the hem. at(s) → { x, y, nx, ny }, s 0 (left hem) to 1 (right)
export function drapeProfile({ rx, ry, y0, arc = 1.66, hem, flare = 0.08 }) {
  const top = (phi) => [rx * Math.sin(phi), y0 + ry * Math.cos(phi)];
  let arcLen = 0;
  let prev = top(-arc);
  for (let i = 1; i <= 64; i++) {
    const q = top(-arc + (2 * arc * i) / 64);
    arcLen += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
    prev = q;
  }
  const [ex, ey] = top(arc);
  const side = Math.hypot(flare, ey - hem);
  const total = side * 2 + arcLen;
  return (s) => {
    let L = clamp(s, 0, 1) * total;
    if (L < side) {
      const k = 1 - L / side;
      return { x: -(ex + flare * k), y: ey - (ey - hem) * k, nx: -1, ny: 0 };
    }
    L -= side;
    if (L <= arcLen) {
      const phi = -arc + (2 * arc * L) / arcLen;
      const nx = Math.sin(phi) / rx;
      const ny = Math.cos(phi) / ry;
      const n = Math.hypot(nx, ny);
      return { x: rx * Math.sin(phi), y: y0 + ry * Math.cos(phi), nx: nx / n, ny: ny / n };
    }
    const k = (L - arcLen) / side;
    return { x: ex + flare * k, y: ey - (ey - hem) * k, nx: 1, ny: 0 };
  };
}

// the cloth itself, from z0 to z1: its picture's u across it, v along
export function drapeGeometry(at, z0, z1, nu = 40, nv = 8) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const p = at(i / nu);
      pos.push(p.x, p.y, lerp(z0, z1, j / nv));
      uv.push(i / nu, j / nv);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// a flat thing (a sequin, a disc) laid on a cloth at s, z, facing out of it
export const onCloth = (P, mat, at, s, z, r, shape = 'disc', lift = 0.012) => {
  const p = at(s);
  P.add(mat, shape, { p: [p.x + p.nx * lift, p.y + p.ny * lift, z], q: new THREE.Quaternion().setFromUnitVectors(OUT, new THREE.Vector3(p.nx, p.ny, 0)), s: r });
};
