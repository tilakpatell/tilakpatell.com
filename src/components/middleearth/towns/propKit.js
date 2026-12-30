// Shared procedural geometry, canvas and creature helpers for Middle-earth's
// towns (Cirith Ungol, Doom, Marshes, Amon Hen, Moria, Lórien, Edoras, Minas
// Tirith, Orthanc, Weathertop, Rivendell and Wraiths). Pure Three.js + paint:
// zero GLSL and zero TSL, so node-renderer worlds stay free of classic shaders.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp01, fbm, makeCanvas, makeCells, makeNoise, mix, paintPixels, smooth } from '../../../lib/paint';
import { creased } from '../../../lib/three/grain';
import { blob, parts, rng, tf } from '../shire/build';

const TAU = Math.PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (hex) => new THREE.Color(hex);
const UP = V3(0, 1, 0);

const noise3 = (n, x, y, z) => (n(x + 31.7, y + z * 0.61) + n(y + 11.3, z + x * 0.47) + n(z + 7.1, x + y * 0.53)) / 3;
const lump = (r, o = {}, { detail = 1, amp = 0.1, freq = 1.6, seed = 1 } = {}) => tf(blob(r, { detail, amp, freq, seed }), o);
const bone = (name, parent, p = [0, 0, 0]) => {
  const o = new THREE.Group();
  o.name = name;
  o.position.set(...p);
  parent.add(o);
  return o;
};

// Values along a profile of rows [t, a, b, ...] at t, by Catmull-Rom.
export function prof(rows, t) {
  const n = rows.length;
  if (t <= rows[0][0]) return rows[0].slice(1);
  if (t >= rows[n - 1][0]) return rows[n - 1].slice(1);
  let i = 0;
  while (t > rows[i + 1][0]) i++;
  const p0 = rows[Math.max(0, i - 1)];
  const p1 = rows[i];
  const p2 = rows[i + 1];
  const p3 = rows[Math.min(n - 1, i + 2)];
  const k = (t - p1[0]) / (p2[0] - p1[0]);
  const out = [];
  for (let c = 1; c < p1.length; c++) {
    const a = p0[c];
    const b = p1[c];
    const d = p2[c];
    const e = p3[c];
    out.push(0.5 * (2 * b + (-a + d) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (-a + 3 * b - 3 * d + e) * k * k * k));
  }
  return out;
}

// A colour on every vertex from fn(x, y, z, out, nx, ny, nz).
const _kc = new THREE.Color();
export function tint(geo, fn) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position;
  const nr = geo.attributes.normal;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    _kc.setRGB(1, 1, 1);
    fn(p.getX(i), p.getY(i), p.getZ(i), _kc, nr.getX(i), nr.getY(i), nr.getZ(i));
    col[i * 3] = _kc.r;
    col[i * 3 + 1] = _kc.g;
    col[i * 3 + 2] = _kc.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// A tube swept through points with an oval section: radii rows [front, side, back].
export function sweep(points, radii, { seg = 12, radial = 10, side = [0, 0, 1], caps = [true, true] } = {}) {
  const P = points.map((p) => (p.isVector3 ? p.clone() : V3(...p)));
  const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
  const n = P.length;
  const rows = radii.map((r, i) => [i / (n - 1), r[0], r[1] ?? r[0], r[2] ?? r[0]]);
  const cs = [];
  for (let k = 0; k <= seg; k++) cs.push(curve.getPoint(k / seg));
  const W = radial + 1;
  const pos = [];
  const uv = [];
  const idx = [];
  const S = V3(...side).normalize();
  const T = V3();
  const F = V3();
  const Ts = [];
  let run = 0;
  for (let k = 0; k <= seg; k++) {
    T.subVectors(cs[Math.min(seg, k + 1)], cs[Math.max(0, k - 1)]).normalize();
    Ts.push(T.clone());
    S.addScaledVector(T, -S.dot(T));
    if (S.lengthSq() < 1e-8) S.set(1, 0, 0).addScaledVector(T, -T.x);
    S.normalize();
    F.crossVectors(T, S);
    if (k) run += cs[k].distanceTo(cs[k - 1]);
    const [rf, rs, rb] = prof(rows, k / seg);
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * TAU;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const p = cs[k].clone().addScaledVector(F, c * (c >= 0 ? rf : rb)).addScaledVector(S, s * rs);
      pos.push(p.x, p.y, p.z);
      uv.push(j / radial, run);
    }
  }
  for (let k = 0; k < seg; k++) {
    for (let j = 0; j < radial; j++) {
      const a = k * W + j;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  }
  const cap = (k, dir) => {
    const [rf, rs] = prof(rows, k / seg);
    const c = cs[k].clone().addScaledVector(Ts[k], dir * Math.min(rf, rs) * 0.5);
    const ci = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    uv.push(0.5, dir < 0 ? 0 : run);
    for (let j = 0; j < radial; j++) {
      if (dir < 0) idx.push(ci, k * W + j, k * W + j + 1);
      else idx.push(ci, k * W + j + 1, k * W + j);
    }
  };
  if (caps[0]) cap(0, -1);
  if (caps[1]) cap(seg, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nr = g.attributes.normal;
  for (let k = 0; k <= seg; k++) {
    const a = k * W;
    const b = k * W + radial;
    const v = V3(nr.getX(a) + nr.getX(b), nr.getY(a) + nr.getY(b), nr.getZ(a) + nr.getZ(b)).normalize();
    nr.setXYZ(a, v.x, v.y, v.z);
    nr.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

// Superellipse swept tube with optional bump(p, out, u, v).
export function sweep3(points, radii, { seg = 16, radial = 12, side = [0, 0, 1], sq = 2, bump = null, caps = [true, true] } = {}) {
  const P = points.map((p) => (p.isVector3 ? p.clone() : V3(...p)));
  const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
  const n = P.length;
  const rows = radii.map((r, i) => [i / (n - 1), r[0], r[1], r[2] ?? r[0]]);
  const cs = [];
  for (let k = 0; k <= seg; k++) cs.push(curve.getPoint(k / seg));
  const W = radial + 1;
  const pos = [];
  const uv = [];
  const idx = [];
  const S = V3(...side).normalize();
  const T = V3();
  const F = V3();
  const Ts = [];
  let run = 0;
  const out = V3();
  for (let k = 0; k <= seg; k++) {
    T.subVectors(cs[Math.min(seg, k + 1)], cs[Math.max(0, k - 1)]).normalize();
    Ts.push(T.clone());
    S.addScaledVector(T, -S.dot(T));
    if (S.lengthSq() < 1e-8) S.set(0, 0, 1).addScaledVector(T, -T.z);
    S.normalize();
    F.crossVectors(T, S);
    if (k) run += cs[k].distanceTo(cs[k - 1]);
    const [rx, rz, rb] = prof(rows, k / seg);
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * TAU;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const ec = Math.sign(c) * Math.pow(Math.abs(c), 2 / sq);
      const es = Math.sign(s) * Math.pow(Math.abs(s), 2 / sq);
      const p = cs[k].clone().addScaledVector(F, ec * (c >= 0 ? rx : rb)).addScaledVector(S, es * rz);
      if (bump) {
        out.subVectors(p, cs[k]).normalize();
        p.addScaledVector(out, bump(p, out, j / radial, k / seg));
      }
      pos.push(p.x, p.y, p.z);
      uv.push(j / radial, run);
    }
  }
  for (let k = 0; k < seg; k++) {
    for (let j = 0; j < radial; j++) {
      const a = k * W + j;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  }
  const cap = (k, dir) => {
    const [rx, rz] = prof(rows, k / seg);
    const c = cs[k].clone().addScaledVector(Ts[k], dir * Math.min(rx, rz) * 0.55);
    const ci = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    uv.push(0.5, dir < 0 ? -0.1 : run + 0.1);
    for (let j = 0; j < radial; j++) {
      if (dir < 0) idx.push(ci, k * W + j, k * W + j + 1);
      else idx.push(ci, k * W + j + 1, k * W + j);
    }
  };
  if (caps[0]) cap(0, -1);
  if (caps[1]) cap(seg, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nr = g.attributes.normal;
  for (let k = 0; k <= seg; k++) {
    const a = k * W;
    const b = k * W + radial;
    const v = V3(nr.getX(a) + nr.getX(b), nr.getY(a) + nr.getY(b), nr.getZ(a) + nr.getZ(b)).normalize();
    nr.setXYZ(a, v.x, v.y, v.z);
    nr.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

// A tapering rod from A to B.
export function rod(A, Bv, r0, r1, radial = 6) {
  const a = A.isVector3 ? A : V3(...A);
  const b = Bv.isVector3 ? Bv : V3(...Bv);
  const d = b.clone().sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, 1, false).translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  return g.translate(a.x, a.y, a.z);
}

// A geometry turned so its +y runs along `dir`, then moved to `at`.
export function along(geo, dir, at) {
  const d = dir.isVector3 ? dir.clone() : V3(...dir);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  const p = at.isVector3 ? at : V3(...at);
  return geo.translate(p.x, p.y, p.z);
}

const spikeAt = (at, dir, len, r, sides = 4) => along(new THREE.ConeGeometry(r, len, sides).translate(0, len / 2, 0), dir, at);

// Broken rock: creased, with zero-normal sliver protection.
export function facet(geo) {
  const g = creased(geo);
  const nr = g.attributes.normal;
  for (let i = 0; i < nr.count; i++) if (nr.getX(i) ** 2 + nr.getY(i) ** 2 + nr.getZ(i) ** 2 < 1e-10) nr.setXYZ(i, 0, 1, 0);
  return g;
}

// One geometry from several for one material: unindexed, position/normal/uv/color (+ optional extra scalar attributes).
export function oneGeo(list, extra = []) {
  const keep = extra.length ? ['position', 'normal', 'uv', 'color', ...extra] : ['position', 'normal', 'uv', 'color'];
  const out = list.map((geo) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    for (const k of extra) if (!g.attributes[k]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n), 1));
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {};
    return g;
  });
  const g = mergeGeometries(out, false);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

// One vertex-coloured geometry from several: unindexed, keeping position/normal/color only.
export function oneGeoColor(list) {
  const out = list.map((geo) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const g = mergeGeometries(out, false);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export function geoOf(pos, idx, uv = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (idx) g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function gridIdx(rows, cols, flip = false, base = 0) {
  const idx = [];
  const w = cols + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = base + j * w + i;
      const b = a + 1;
      const c = a + w;
      const d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  return idx;
}

export function slab(x0, z0, x1, z1, d, y0, y1) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const g = new THREE.BoxGeometry(len, y1 - y0, d);
  g.rotateY(-Math.atan2(z1 - z0, x1 - x0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

// ── procedural noise & canvases ──

export function hash2(x, y, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function stretchNoise(seed) {
  const w = (i, p) => ((i % p) + p) % p;
  return (x, y, px, py) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const x0 = w(xi, px);
    const x1 = w(xi + 1, px);
    const y0 = w(yi, py);
    const y1 = w(yi + 1, py);
    return mix(mix(hash2(x0, y0, seed), hash2(x1, y0, seed), sx), mix(hash2(x0, y1, seed), hash2(x1, y1, seed), sx), sy);
  };
}

export function sfbm(n, x, y, px, py, octaves = 3) {
  let s = 0;
  let a = 1;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    s += n(x * f, y * f, px * f, py * f) * a;
    norm += a;
    a *= 0.5;
    f *= 2;
  }
  return s / norm;
}

export function rockCanvas(S, seed) {
  const n = makeNoise(seed);
  const cells = makeCells(seed + 5);
  const field = new Float32Array(S * S);
  const c = makeCanvas(S);
  paintPixels(c, (u, v, out, px, py) => {
    const big = fbm(n, u * 4, v * 4, { period: 4, octaves: 5 });
    const grain = n(u * 128, v * 128, 128);
    const k = cells(u * 5, v * 5, 5);
    const crack = (1 - smooth(0, 0.018, k.f2 - k.f1)) * smooth(0.58, 0.7, fbm(n, u * 3 + 7, v * 3, { period: 3, octaves: 2 }));
    const streak = (n(u * 64, 0.5, 64) - 0.5) * smooth(0.35, 0.7, fbm(n, u * 2 + 3, v * 2, { period: 2, octaves: 2 }));
    const fleck = smooth(0.82, 0.9, n(u * 96 + 5, v * 96, 96));
    field[py * S + px] = clamp01(0.3 + big * 0.5 + grain * 0.14 - crack * 0.5);
    const t = 0.74 + big * 0.3 + (grain - 0.5) * 0.18 - crack * 0.22 - streak * 0.3 + fleck * 0.12;
    out[0] = 226 * t;
    out[1] = 226 * t;
    out[2] = 222 * t;
  });
  return { c, field };
}

export function noiseCanvas(S = 128) {
  const n1 = makeNoise(3);
  const n2 = makeNoise(17);
  const n3 = makeNoise(29);
  return paintPixels(makeCanvas(S), (u, v, out) => {
    out[0] = fbm(n1, u * 4, v * 4, { period: 4, octaves: 4 }) * 255;
    out[1] = fbm(n2, u * 8, v * 8, { period: 8, octaves: 3 }) * 255;
    out[2] = fbm(n3, u * 2, v * 2, { period: 2, octaves: 5 }) * 255;
  });
}

export function rippleField(S) {
  const n = makeNoise(101);
  const field = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      field[y * S + x] = fbm(n, u * 6, v * 6, { period: 6, octaves: 4 }) * 0.7 + Math.sin((u + fbm(n, u * 3, v * 3, { period: 3 }) * 0.4) * TAU * 4) * 0.08;
    }
  }
  return field;
}

export function cardCloud(material, pts, seed = 1) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const em = new Float32Array(pts.length * 3);
  const sd = new Float32Array(pts.length * 4);
  const r = rng(seed);
  pts.forEach((p, i) => {
    em.set([p.x, p.y, p.z], i * 3);
    sd.set([r(), r(), r(), r()], i * 4);
  });
  geo.setAttribute('aEmit', new THREE.InstancedBufferAttribute(em, 3));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4));
  geo.instanceCount = pts.length;
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = material.blending === THREE.AdditiveBlending ? 6 : 5;
  return mesh;
}

export function envRoom(renderer, low, high, lamps, PMREM = THREE.PMREMGenerator) {
  const room = new THREE.Scene();
  const walls = new THREE.BoxGeometry(20, 20, 20);
  const shade = [];
  const p = walls.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = (p.getY(i) + 10) / 20;
    shade.push(low[0] + (high[0] - low[0]) * k, low[1] + (high[1] - low[1]) * k, low[2] + (high[2] - low[2]) * k);
  }
  walls.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  room.add(new THREE.Mesh(walls, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [hex, k, w, h, at] of lamps) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  }
  const pmrem = new PMREM(renderer);
  const env = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  room.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  return env;
}

// ── shared folk, horse and fell-beast builders ──

export function barrelAt(profile, x, th, off = 0) {
  let i = 0;
  while (i < profile.length - 2 && profile[i + 1][0] < x) i++;
  const a = profile[i];
  const b = profile[i + 1];
  const t = clamp01((x - a[0]) / (b[0] - a[0]));
  const top = mix(a[1], b[1], t);
  const bot = mix(a[2], b[2], t);
  const w = mix(a[3], b[3], t);
  const sn = Math.sin(th);
  const cy = (top + bot) / 2;
  const h = (top - bot) / 2;
  const ww = w * (sn > 0 ? mix(1, mix(a[4], b[4], t), sn) : mix(1, mix(a[5], b[5], t), -sn));
  return V3(x, cy + sn * (h + off), Math.cos(th) * (ww + off));
}

export function dims(look) {
  const tall = look.tall ?? 1;
  const wide = look.wide ?? 1;
  const legLen = 0.34 * tall;
  const bodyH = 0.5 * tall;
  return { tall, wide, legLen, hipY: legLen + 0.08, bodyH, armLen: 0.3 * (0.8 + 0.2 * tall), shoulderY: bodyH * 0.84 };
}

export function radiusAt(rows, y) {
  for (let i = 0; i < rows.length - 1; i++) {
    const [r0, y0] = rows[i];
    const [r1, y1] = rows[i + 1];
    if (y <= y0 && y >= y1) return mix(r0, r1, (y0 - y) / (y0 - y1));
  }
  return rows[rows.length - 1][0];
}

export function ribbons(material, list, { segs = 6, colour = [C(0xffffff), C(0xffffff)], speed = 1 } = {}) {
  const n = list.length;
  const vpr = (segs + 1) * 2;
  const pos = new Float32Array(n * vpr * 3);
  const col = new Float32Array(n * vpr * 3);
  const nor = new Float32Array(n * vpr * 3);
  const idx = [];
  const c = new THREE.Color();
  list.forEach((s, i) => {
    for (let j = 0; j < segs; j++) {
      const a = i * vpr + j * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    for (let j = 0; j <= segs; j++) {
      c.copy(colour[0]).lerp(colour[1], j / segs).multiplyScalar(s.shade ?? 1);
      for (const e of [0, 1]) {
        col.set([c.r, c.g, c.b], (i * vpr + j * 2 + e) * 3);
        nor.set([s.normal.x, s.normal.y, s.normal.z], (i * vpr + j * 2 + e) * 3);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const p = V3();
  const dv = V3();
  const sv = V3();
  const flow = (t, k) => {
    list.forEach((s, i) => {
      p.copy(s.root);
      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        sv.copy(s.side).multiplyScalar((s.width * (1 - u * 0.75)) / 2);
        const o = (i * vpr + j * 2) * 3;
        pos[o] = p.x - sv.x;
        pos[o + 1] = p.y - sv.y;
        pos[o + 2] = p.z - sv.z;
        pos[o + 3] = p.x + sv.x;
        pos[o + 4] = p.y + sv.y;
        pos[o + 5] = p.z + sv.z;
        if (j === segs) break;
        dv.copy(s.hang).lerp(s.stream, clamp01(k * (0.45 + 0.75 * u)));
        const wave = Math.sin(t * (2.2 + 9 * k) * speed - u * 5.5 + s.phase) + 0.4 * Math.sin(t * (3.1 + 13 * k) * speed - u * 9 + s.phase * 2.3);
        dv.addScaledVector(s.flutter, wave * (0.05 + 0.32 * k) * (0.3 + u));
        dv.normalize();
        p.addScaledVector(dv, s.len / segs);
      }
    });
    geo.attributes.position.needsUpdate = true;
  };
  flow(0, 0);
  return { mesh, flow };
}

export function cloakSheet(material, { cols = 9, rows = 8, top = 0.6, half = 0.19, depth = 0.13, len = 0.95, color = 0xffffff, hem = 0xffffff, trim = null } = {}) {
  const N = (cols + 1) * (rows + 1);
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const idx = [];
  const c0 = C(color);
  const c1 = C(hem);
  const ct = trim != null ? C(trim) : null;
  const c = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      c.copy(c0).lerp(c1, j / rows).multiplyScalar(0.92 + 0.08 * Math.cos((i / cols) * Math.PI * 3));
      if (ct && (j === rows || i === 0 || i === cols)) c.copy(ct);
      col.set([c.r, c.g, c.b], (j * (cols + 1) + i) * 3);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const flow = (t, k) => {
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const a = mix(-1.45, 1.45, u);
        const sx = -0.03 - Math.cos(a) * depth;
        const sz = Math.sin(a) * half;
        let x = sx - v * len * 0.3 - v * v * len * 0.26;
        let y = top - v * len;
        let z = sz * (1 + v * 1.6);
        const wave = Math.sin(t * (3 + 10 * k) - v * 6 + u * 2.2) * 0.5 + Math.sin(t * (5 + 15 * k) - v * 10 + u * 4) * 0.25;
        x = mix(x, sx - v * len * 1.35, k);
        y = mix(y, top - v * len * 0.45 + wave * 0.14 * v * k * len, k);
        z = mix(z, sz * (1 + v * 1.5) + wave * 0.07 * v * k * len, k);
        y += Math.sin(t * 1.3 + u * 3) * 0.01 * v * (1 - k);
        pos.set([x, y, z], (j * (cols + 1) + i) * 3);
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
  flow(0, 0);
  return { mesh, flow };
}

export const BEAST = { hide: C(0x2a2724), belly: C(0x433d36), back: C(0x141312), horn: C(0x5a5048), web: C(0x231e1b), vein: C(0x4a3c32), edge: C(0x3a2a24) };

export function wingParts(K, s, n) {
  const { mats } = K;
  const P = (x, y, z) => V3(x, y, z * s);
  const S = P(0.95, 0.42, 0.45);
  const E = P(0.45, 0.66, 2.4);
  const W = P(1.2, 0.62, 4.15);
  const F = [P(-0.75, 0.52, 7.6), P(-2.1, 0.44, 6.5), P(-2.95, 0.38, 5.0), P(-2.6, 0.3, 3.35)];
  const H = P(-1.5, 0.2, 0.45);
  const frame = (o, axis) => {
    const X = axis.clone().normalize();
    const Y = UP.clone().addScaledVector(X, -X.y).normalize();
    const Z = V3().crossVectors(X, Y);
    return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(o);
  };
  const Min = frame(S, S.clone().sub(H));
  const Mout = frame(W, F[3].clone().sub(W));
  const inv = (m) => m.clone().invert();
  const sgn = (axis, o, p) => Math.sign(V3().crossVectors(axis.clone().normalize(), p.clone().sub(o)).y) || 1;
  const sIn = sgn(S.clone().sub(H), S, E);
  const sOut = sgn(F[3].clone().sub(W), W, F[0]);
  const skinGrid = (L, Tr, nu, nv, { sag = 0.25, holes = 2, seed = 1 } = {}) => {
    const rr = rng(seed);
    const pos = [];
    const col = [];
    const idx = [];
    const cut = [];
    for (let j = 0; j <= nv; j++) cut.push(j === 0 || j === nv ? 0 : rr() * 0.22);
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        let u = i / nu;
        if (i === nu) u -= cut[j];
        const p = L(v).lerp(Tr(v), u);
        p.y -= sag * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        pos.push(p.x, p.y, p.z);
        const near = Math.max(1 - smooth(0, 0.12, u), 1 - smooth(0, 0.1, Math.min(v, 1 - v)));
        _kc.copy(BEAST.web).multiplyScalar(0.8 + noise3(n, p.x * 1.5, p.y, p.z * 1.5) * 0.4).lerp(BEAST.vein, near * 0.6).lerp(BEAST.edge, smooth(0.8, 1, u) * 0.5);
        col.push(_kc.r, _kc.g, _kc.b);
      }
    }
    const skip = new Set();
    for (let h = 0; h < holes; h++) skip.add((nu - 1 - Math.floor(rr() * 2)) * nv + 1 + Math.floor(rr() * (nv - 2)));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        if (skip.has(i * nv + j)) continue;
        const a = i * (nv + 1) + j;
        const b = a + nv + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  const poly = (pts) => {
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = lens[lens.length - 1];
    return (v) => {
      const d = v * total;
      let i = 1;
      while (i < pts.length - 1 && lens[i] < d) i++;
      const k = (d - lens[i - 1]) / (lens[i] - lens[i - 1] || 1);
      return pts[i - 1].clone().lerp(pts[i], k);
    };
  };
  const hideTone = (geo) => tint(geo, (x, y, z, out) => out.copy(BEAST.hide).multiplyScalar(0.8 + noise3(n, x * 3, y * 3, z * 3) * 0.4));
  const inner = parts();
  const lead = poly([S, E, W]);
  const trail = (v) => H.clone().lerp(F[3], v).lerp(lead(v), 0.16 * Math.sin(Math.PI * v));
  inner.add(mats.membrane, skinGrid(lead, trail, 6, 10, { sag: 0.3, holes: 2, seed: 11 + s }).applyMatrix4(inv(Min)));
  inner.add(mats.beastHide, hideTone(sweep([S, S.clone().lerp(E, 0.5).add(V3(0, 0.08, 0)), E], [[0.17], [0.12], [0.11]], { seg: 5, radial: 7 })).applyMatrix4(inv(Min)));
  inner.add(mats.beastHide, hideTone(sweep([E, E.clone().lerp(W, 0.5).add(V3(0, 0.04, 0)), W], [[0.11], [0.08], [0.085]], { seg: 5, radial: 7 })).applyMatrix4(inv(Min)));
  inner.add(mats.beastHide, hideTone(lump(0.13, { p: E.toArray() }, { detail: 1 })).applyMatrix4(inv(Min)));
  inner.add(mats.beastHide, hideTone(lump(0.12, { p: W.toArray() }, { detail: 1 })).applyMatrix4(inv(Min)));
  inner.add(mats.beastHorn, spikeAt(W.clone().add(V3(0.05, 0.05, 0)), V3(1, 0.3, 0.15 * s), 0.45, 0.06, 5).applyMatrix4(inv(Min)));
  const outer = parts();
  F.forEach((f, i) => outer.add(mats.beastHide, hideTone(sweep([W, W.clone().lerp(f, 0.5).add(V3(0, 0.05, 0)), f], [[i === 0 ? 0.075 : 0.06], [0.045], [0.018]], { seg: 6, radial: 5 })).applyMatrix4(inv(Mout))));
  for (let i = 0; i < 3; i++) {
    const a = F[i];
    const b = F[i + 1];
    const edge = (v) => a.clone().lerp(b, v).lerp(W, 0.24 * Math.sin(Math.PI * v));
    outer.add(mats.membrane, skinGrid(() => W.clone(), edge, 6, 7, { sag: 0.18, holes: i === 1 ? 2 : 1, seed: 31 + i * 3 + s }).applyMatrix4(inv(Mout)));
  }
  const pivot = new THREE.Group();
  pivot.name = s < 0 ? 'wingL' : 'wingR';
  Min.decompose(pivot.position, pivot.quaternion, pivot.scale);
  const flapIn = bone('flap', pivot);
  inner.build(flapIn, { shadow: false, receive: false });
  const outerPivot = new THREE.Group();
  inv(Min).multiply(Mout).decompose(outerPivot.position, outerPivot.quaternion, outerPivot.scale);
  flapIn.add(outerPivot);
  const flapOut = bone('flapOut', outerPivot);
  outer.build(flapOut, { shadow: false, receive: false });
  return { pivot, flapIn, flapOut, sIn, sOut };
}
