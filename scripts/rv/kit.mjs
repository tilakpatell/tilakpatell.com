// The winged RV's building kit (scripts/build-rv.mjs): geometry made with
// three's own builders, each part given its place on a texture atlas as it
// is added; the atlases painted as SVG layers (colour, height, roughness,
// metal, occlusion) and rasterised by sharp; and the writer that packs both
// into a GLB (meshopt, quantised, WebP).

import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { bakeOcclusion, buildBVH, multiBounce } from '../../src/lib/three/light/aoBake.js';

// ── geometry ──

// a closed loft through rings of the same count (each ring closed); smooth
// (`skip(i, j)`: a quad left out, between ring i and the next, from point j to the next: its place is another part's.
// It is left out after the normals are taken, so the faces beside it shade as if it were there)
export function loft(rings, { capStart = false, capEnd = false, skip = null } = {}) {
  const n = rings[0].length;
  const pos = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  const idx = [];
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < n; j++) {
      const a = i * n + j;
      const b = i * n + ((j + 1) % n);
      const c = a + n;
      const d = b + n;
      idx.push(a, b, d, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (skip) {
    const kept = [];
    for (let i = 0, q = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++, q++) if (!skip(i, j)) kept.push(...idx.slice(q * 6, q * 6 + 6));
    g.setIndex(kept);
  }
  const out = [g.toNonIndexed()];
  const cap = (ring, flip) => {
    const c = ring.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / n);
    const v = [];
    for (let j = 0; j < n; j++) {
      const a = ring[j];
      const b = ring[(j + 1) % n];
      if (flip) v.push(c.x, c.y, c.z, b.x, b.y, b.z, a.x, a.y, a.z);
      else v.push(c.x, c.y, c.z, a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    cg.computeVertexNormals();
    return cg;
  };
  if (capStart) out.push(cap(rings[0], true));
  if (capEnd) out.push(cap(rings[rings.length - 1], false));
  return outward(join(out));
}

export function join(list) {
  const gs = list.map((g0) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  const n = gs.reduce((s, g) => s + g.attributes.position.count, 0);
  const hasUv = gs.every((g) => g.attributes.uv && g.userData.mapped);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of gs) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (hasUv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (hasUv) {
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.userData.mapped = true;
  }
  return g;
}

function volume(g) {
  const p = g.attributes.position.array;
  let v = 0;
  for (let i = 0; i < p.length; i += 9) v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  return v;
}
// faces turned outward (a closed, or nearly closed, shape about its own middle)
export function outward(g0) {
  const g = g0.index ? g0.toNonIndexed() : g0;
  if (!g.attributes.normal) g.computeVertexNormals();
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z);
  const v = volume(g);
  g.translate(c.x, c.y, c.z);
  return v < 0 ? flip(g) : g;
}
export function flip(g) {
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const a = g.attributes[name]?.array;
    if (!a) continue;
    for (let i = 0; i < a.length; i += size * 3)
      for (let k = 0; k < size; k++) {
        const t = a[i + size + k];
        a[i + size + k] = a[i + 2 * size + k];
        a[i + 2 * size + k] = t;
      }
    if (name === 'normal') for (let i = 0; i < a.length; i++) a[i] = -a[i];
  }
  return g;
}
// the same across the middle (z → −z), its faces still outward
export function mirrorZ(g0) {
  const g = g0.clone();
  g.userData = { ...g0.userData };
  const p = g.attributes.position.array;
  const n = g.attributes.normal.array;
  for (let i = 2; i < p.length; i += 3) {
    p[i] = -p[i];
    n[i] = -n[i];
  }
  flip(g);
  const nn = g.attributes.normal.array;
  for (let i = 0; i < nn.length; i++) nn[i] = -nn[i]; // (flip turned them: only the winding should turn)
  return g;
}

export const at = (g, x = 0, y = 0, z = 0) => g.translate(x, y, z);
export function pipe(points, r, { seg = 10, closed = false, steps = null } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.08);
  return new THREE.TubeGeometry(curve, steps ?? Math.max(8, points.length * 6), r, seg, closed);
}
export function rod(a, b, r, seg = 10) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  const m = A.add(B).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}
// a lathe about an axis: profile [[r, t], …] counter-clockwise for outward faces
export function lathe(profile, axis = 'x', seg = 48) {
  const g = new THREE.LatheGeometry(profile.map(([r, t]) => new THREE.Vector2(Math.max(r, 1e-5), t)), seg);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return smooth(outward(g.toNonIndexed()), 50);
}
// vertex normals averaged over faces that meet within `deg`
export function smooth(g, deg = 40) {
  const p = g.attributes.position.array;
  const nTri = p.length / 9;
  const fn = new Float32Array(nTri * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < nTri; t++) {
    a.fromArray(p, t * 9);
    b.fromArray(p, t * 9 + 3);
    c.fromArray(p, t * 9 + 6);
    b.sub(a);
    c.sub(a);
    b.cross(c); // (area-weighted)
    fn.set([b.x, b.y, b.z], t * 3);
  }
  const key = (i) => `${Math.round(p[i] * 2e4)},${Math.round(p[i + 1] * 2e4)},${Math.round(p[i + 2] * 2e4)}`;
  const at0 = new Map();
  for (let v = 0; v < p.length / 3; v++) {
    const k = key(v * 3);
    if (!at0.has(k)) at0.set(k, []);
    at0.get(k).push(Math.floor(v / 3));
  }
  const cos = Math.cos((deg * Math.PI) / 180);
  const out = new Float32Array(p.length);
  const f = new THREE.Vector3();
  const o = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let v = 0; v < p.length / 3; v++) {
    const t = Math.floor(v / 3);
    f.fromArray(fn, t * 3);
    const fl = f.length() || 1;
    s.set(0, 0, 0);
    for (const u of at0.get(key(v * 3))) {
      o.fromArray(fn, u * 3);
      const ol = o.length();
      if (ol > 0 && f.dot(o) / (fl * ol) >= cos) s.add(o);
    }
    s.normalize();
    out.set([s.x, s.y, s.z], v * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

// ── the atlas: where a part's faces sit on the picture ──

export const region = (R, u0, u1, v0, v1) => ({ R, X: (u) => R.x + ((u - u0) / (u1 - u0)) * R.w, Y: (v) => R.y + ((v1 - v) / (v1 - v0)) * R.h, k: R.w / (u1 - u0) });
// every vertex to one spot (a swatch of plain finish)
export const swatch = (R, size) => (g) => fill(g, () => [(R.x + R.w / 2) / size, (R.y + R.h / 2) / size]);
// each vertex by where it is: f(p, n) → [px, py]
export const mapped = (f, size) => (g) => fill(g, (p, n) => f(p, n).map((v) => v / size));
// each face by which way it looks: pick(faceNormal, centre) → f(p) → [px, py]
export const byFace = (pick, size) => (g) => {
  const p = g.attributes.position.array;
  const uv = new Float32Array((p.length / 3) * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const m = new THREE.Vector3();
  for (let t = 0; t < p.length / 9; t++) {
    a.fromArray(p, t * 9);
    b.fromArray(p, t * 9 + 3);
    c.fromArray(p, t * 9 + 6);
    m.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
    const f = pick(n, m);
    [a, b, c].forEach((q, i) => {
      const [x, y] = f(q);
      uv.set([x / size, y / size], (t * 3 + i) * 2);
    });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.userData.mapped = true;
  return g;
};
function fill(g, f) {
  const p = g.attributes.position.array;
  const nr = g.attributes.normal.array;
  const uv = new Float32Array((p.length / 3) * 2);
  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  for (let i = 0; i < p.length / 3; i++) uv.set(f(P.fromArray(p, i * 3), N.fromArray(nr, i * 3)), i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.userData.mapped = true;
  return g;
}
export function prep(g0, uv) {
  const g = g0.index ? g0.toNonIndexed() : g0;
  if (!g.attributes.normal) g.computeVertexNormals();
  return uv(g);
}

// ── light: occlusion ray-traced into the atlas ──

// How open each texel of an atlas is to the sky (1 open, 0 shut): every texel
// the `mapped` parts cover is found on its surface, and rays over its
// hemisphere are cast against the `scene` (every part, both wings), a hit
// within `reach` metres shutting one (src/lib/three/light/aoBake.js, the
// map's own baker). A grid `grid` a side; the paint multiplies its own
// occlusion layer by it. Texels nothing covers take their neighbours', so a
// map's filtering never pulls in an unbaked one.
export function bakeTexels({ mapped: parts, scene, grid, rays = 32, reach = 0.9 }) {
  const total = scene.reduce((n, g) => n + g.attributes.position.array.length, 0);
  const tris = new Float32Array(total);
  let o = 0;
  for (const g of scene) {
    tris.set(g.attributes.position.array, o);
    o += g.attributes.position.array.length;
  }
  const bvh = buildBVH(tris);
  const at = new Int32Array(grid * grid).fill(-1);
  const pts = [];
  const nrs = [];
  for (const g of parts) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const uv = g.attributes.uv.array;
    for (let t = 0; t < p.length / 9; t++) {
      const u = [0, 1, 2].map((k) => uv[(t * 3 + k) * 2] * grid - 0.5);
      const v = [0, 1, 2].map((k) => uv[(t * 3 + k) * 2 + 1] * grid - 0.5);
      const den = (v[1] - v[2]) * (u[0] - u[2]) + (u[2] - u[1]) * (v[0] - v[2]);
      if (Math.abs(den) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(...u)));
      const x1 = Math.min(grid - 1, Math.ceil(Math.max(...u)));
      const y0 = Math.max(0, Math.floor(Math.min(...v)));
      const y1 = Math.min(grid - 1, Math.ceil(Math.max(...v)));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          if (at[y * grid + x] >= 0) continue;
          const a = ((v[1] - v[2]) * (x - u[2]) + (u[2] - u[1]) * (y - v[2])) / den;
          const b = ((v[2] - v[0]) * (x - u[2]) + (u[0] - u[2]) * (y - v[2])) / den;
          const c = 1 - a - b;
          if (a < -0.02 || b < -0.02 || c < -0.02) continue; // (a hair over the edge: the seam's texels are baked too)
          at[y * grid + x] = pts.length / 3;
          for (let k = 0; k < 3; k++) {
            pts.push(a * p[t * 9 + k] + b * p[t * 9 + 3 + k] + c * p[t * 9 + 6 + k]);
            nrs.push(a * n[t * 9 + k] + b * n[t * 9 + 3 + k] + c * n[t * 9 + 6 + k]);
          }
        }
    }
  }
  const shut = bakeOcclusion({ tris, bvh, points: Float32Array.from(pts), normals: Float32Array.from(nrs), rays, reach, lift: 0.006 });
  let open = new Float32Array(grid * grid).fill(-1);
  for (let i = 0; i < at.length; i++) if (at[i] >= 0) open[i] = multiBounce(1 - shut[at[i]], 0.6);
  // unbaked texels take the mean of their baked neighbours, six texels out
  for (let pass = 0; pass < 6; pass++) {
    const next = open.slice();
    for (let y = 0; y < grid; y++)
      for (let x = 0; x < grid; x++) {
        if (open[y * grid + x] >= 0) continue;
        let s = 0;
        let k = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const v = open[Math.min(grid - 1, Math.max(0, y + dy)) * grid + Math.min(grid - 1, Math.max(0, x + dx))];
          if (v >= 0) {
            s += v;
            k++;
          }
        }
        if (k) next[y * grid + x] = s / k;
      }
    open = next;
  }
  for (let i = 0; i < open.length; i++) if (open[i] < 0) open[i] = 1;
  return { grid, open, texels: pts.length / 3, rays };
}

// ── painting: SVG layers, rasterised ──

const grey = (v) => {
  const k = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${k},${k},${k})`;
};
export function painter(size) {
  const L = { c: [], cs: [], h: [], r: [], m: [], a: [] };
  const defs = [];
  let ids = 0;
  let clip = '';
  const api = {
    size,
    // a shape on the layers named: c (a colour), h (height, 0.5 flat), r, m, a (0 to 1); o: the colour's opacity; blur: px
    put(tag, attrs, { c, h, r, m, a, o = 1, blur = 0, stroke = 0, oh = 1 } = {}) {
      // (fill-opacity, not opacity: an element with opacity is drawn on a surface of its own, the whole picture's size)
      const paint = (v, op = 1) => (stroke ? `fill="none" stroke="${v}" stroke-width="${stroke}" stroke-opacity="${op}"` : `fill="${v}" fill-opacity="${op}"`);
      // (a blurred shape goes to the soft layers, blurred whole by sharp: an SVG filter is a surface of its own for each element)
      attrs += clip;
      if (c != null) (blur ? L.cs : L.c).push(`<${tag} ${attrs} ${paint(c, o)}/>`);
      if (h != null) L.h.push(`<${tag} ${attrs} ${paint(grey(h), oh)}/>`);
      if (r != null) L.r.push(`<${tag} ${attrs} ${paint(grey(r))}/>`);
      if (m != null) L.m.push(`<${tag} ${attrs} ${paint(grey(m))}/>`);
      if (a != null) L.a.push(`<${tag} ${attrs} ${paint(grey(a), o)}/>`);
    },
    // everything painted from here on stays inside R (a region of the atlas), or anywhere with none
    clip(R = null) {
      if (!R) return (clip = '');
      defs.push(`<clipPath id="k${ids}"><rect x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}"/></clipPath>`);
      clip = ` clip-path="url(#k${ids++})"`;
    },
    rect(x, y, w, h, look, rx = 0) {
      api.put('rect', `x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${rx}"`, look);
    },
    line(x1, y1, x2, y2, w, look) {
      api.put('line', `x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke-linecap="round"`, { ...look, stroke: w });
    },
    circle(x, y, r, look) {
      api.put('circle', `cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}"`, look);
    },
    path(d, look) {
      api.put('path', `d="${d}"`, look);
    },
    // a row of rivets from a to b
    rivets(x1, y1, x2, y2, every, r = 2.2) {
      const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / every));
      for (let i = 0; i <= n; i++) {
        const x = x1 + ((x2 - x1) * i) / n;
        const y = y1 + ((y2 - y1) * i) / n;
        api.circle(x, y, r, { h: 0.72, c: '#3a3226', o: 0.18 });
      }
    },
    // a seam between panels: a groove, a faint dark line
    seam(x1, y1, x2, y2, w = 2.5) {
      api.line(x1, y1, x2, y2, w, { h: 0.2, c: '#2a241b', o: 0.45, r: 0.8 });
    },
    gradient(stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) {
      const id = `g${ids++}`;
      defs.push(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`);
      return `url(#${id})`;
    },
    // the maps, every one `up` times the size the atlas is laid out at (the shapes are vectors: nothing is enlarged)
    // `traced`: bakeTexels' grid, multiplied into the occlusion (the painted layer keeps what is finer than it)
    async render(up = 1, traced = null) {
      const px = size * up;
      const doc = (body, bg) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${size} ${size}"><defs>${defs.join('')}</defs><rect width="${size}" height="${size}" fill="${bg}"/>${body.join('')}</svg>`);
      // one channel of a grey layer; all of a colour one
      const raw = async (body, bg, { soft = 0, alpha = false, grey1 = true } = {}) => {
        let im = sharp(doc(body, bg), { limitInputPixels: false, unlimited: true });
        if (!alpha) im = im.removeAlpha();
        if (soft) im = im.blur(soft);
        if (grey1) im = im.extractChannel(0);
        else im = im.toColourspace('srgb');
        return (await im.raw().toBuffer()).slice();
      };
      const k = px / 4096;
      const c = await raw(L.c, '#808080', { grey1: false });
      const soft = await raw(L.cs, 'none', { soft: 7 * k, alpha: true, grey1: false });
      for (let i = 0, j = 0; i < c.length; i += 3, j += 4) {
        const al = soft[j + 3] / 255;
        if (al <= 0) continue;
        c[i] += (soft[j] - c[i]) * al;
        c[i + 1] += (soft[j + 1] - c[i + 1]) * al;
        c[i + 2] += (soft[j + 2] - c[i + 2]) * al;
      }
      const h = await raw(L.h, grey(0.5), { soft: 0.7 * up });
      const r = await raw(L.r, grey(0.6));
      const m = await raw(L.m, grey(0));
      const a = await raw(L.a, grey(1), { soft: 9 * k });
      if (traced) {
        // (softened a texel and a half first: thirty-two rays leave a grain)
        const t = await sharp(Buffer.from(Uint8Array.from(traced.open, (v) => Math.round(v * 255))), { raw: { width: traced.grid, height: traced.grid, channels: 1 } }).blur(1.2).resize(px, px, { kernel: 'cubic' }).raw().toBuffer();
        for (let i = 0; i < a.length; i++) a[i] = (a[i] * t[i]) / 255;
      }
      return finish(size, up, c, h, r, m, a);
    },
  };
  return api;
}

// a value noise, tiling at `size`
function noise(size, cell, seed) {
  const n = Math.ceil(size / cell);
  const g = new Float32Array(n * n);
  let s = seed >>> 0;
  for (let i = 0; i < g.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    g[i] = s / 4294967296;
  }
  return (x, y) => {
    const fx = x / cell;
    const fy = y / cell;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const v = (i, j) => g[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    return (v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx) * (1 - sy) + (v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx) * sy;
  };
}

// the layers as the three maps a material reads: colour (worn a little),
// the normal from the height, and occlusion, roughness and metal in one.
// The wear is laid out in the atlas's own pixels, so it is the same grime at any `up`.
async function finish(size, up, c, h, r, m, a) {
  const big = noise(size, 190, 7);
  const mid = noise(size, 37, 19);
  const fine = noise(size, 5, 41);
  const grain = noise(size, 1.7, 77);
  const B = size * up;
  const N = B * B;
  const hf = new Float32Array(N);
  const orm = Buffer.alloc(N * 3);
  for (let Y = 0, i = 0; Y < B; Y++)
    for (let X = 0; X < B; X++, i++) {
      const x = X / up;
      const y = Y / up;
      const metal = m[i] / 255;
      const f = fine(x, y);
      const md = mid(x, y);
      const wear = 0.6 * big(x, y) + 0.3 * md + 0.1 * f; // 0 … 1
      const g = grain(x, y) - 0.5;
      const k = 1 - 0.13 * (1 - metal * 0.5) * (wear - 0.35) - 0.03 * (fine(x + 91, y + 17) - 0.5) - 0.025 * g;
      // (grime is warm: the blue falls a little faster)
      c[i * 3] = Math.max(0, Math.min(255, c[i * 3] * k));
      c[i * 3 + 1] = Math.max(0, Math.min(255, c[i * 3 + 1] * (k - 0.006 * wear)));
      c[i * 3 + 2] = Math.max(0, Math.min(255, c[i * 3 + 2] * (k - 0.03 * wear)));
      hf[i] = h[i] / 255 + 0.012 * (f - 0.5) + 0.02 * (md - 0.5) + 0.006 * g;
      orm[i * 3] = a[i];
      orm[i * 3 + 1] = Math.max(8, Math.min(255, r[i] + 46 * (wear - 0.45) + 14 * (f - 0.5) + 10 * g));
      orm[i * 3 + 2] = m[i];
    }
  const nrm = Buffer.alloc(N * 3);
  const K = 5.5 * up;
  for (let y = 0, i = 0; y < B; y++) {
    const y0 = Math.max(0, y - 1) * B;
    const y1 = y * B;
    const y2 = Math.min(B - 1, y + 1) * B;
    for (let x = 0; x < B; x++, i++) {
      const xl = Math.max(0, x - 1);
      const xr = Math.min(B - 1, x + 1);
      const dx = (hf[y0 + xr] + 2 * hf[y1 + xr] + hf[y2 + xr] - hf[y0 + xl] - 2 * hf[y1 + xl] - hf[y2 + xl]) * K;
      const dy = (hf[y2 + xl] + 2 * hf[y2 + x] + hf[y2 + xr] - hf[y0 + xl] - 2 * hf[y0 + x] - hf[y0 + xr]) * K;
      const l = 1 / Math.hypot(dx, dy, 1);
      nrm[i * 3] = Math.round((-dx * l * 0.5 + 0.5) * 255);
      nrm[i * 3 + 1] = Math.round((dy * l * 0.5 + 0.5) * 255);
      nrm[i * 3 + 2] = Math.round((l * 0.5 + 0.5) * 255);
    }
  }
  const img = (buf) => sharp(buf, { raw: { width: B, height: B, channels: 3 }, limitInputPixels: false });
  return { size: B, colour: img(c), normal: img(nrm), orm: img(orm) };
}

// the maps as WebP: at the size they were painted, or brought down to `px` a side (the level below the finest)
export async function webp(maps, px = maps.size) {
  // (the whole RV has to stay under the host's 25 MiB a file: six maps at 8,192 leave each about 3.5 MB)
  const one = (im, q) => (px === maps.size ? im.clone() : im.clone().resize(px, px, { kernel: 'lanczos3' })).webp({ quality: q, effort: 5, smartSubsample: true }).toBuffer();
  const out = { colour: await one(maps.colour, 93), normal: await one(maps.normal, 80), orm: await one(maps.orm, 76) };
  console.log('maps', px, Object.entries(out).map(([k, b]) => `${k} ${(b.length / 2 ** 20).toFixed(2)} MiB`).join(', '));
  return out;
}

// ── the GLB ──

// sets: [{ name, geometry (position, normal, uv; not indexed), maps: { colour, normal, orm } (WebP bytes) }]
export async function writeGlb(file, name, sets) {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const doc = new Document();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const buffer = doc.createBuffer();
  const mesh = doc.createMesh(name);
  const seen = new Map();
  for (const s of sets) {
    if (!seen.has(s.maps)) {
      const tex = (k) => doc.createTexture(`${s.name}_${k}`).setImage(s.maps[k]).setMimeType('image/webp');
      const orm = tex('orm');
      const mat = doc.createMaterial(s.name).setBaseColorTexture(tex('colour')).setMetallicRoughnessTexture(orm).setRoughnessFactor(1).setMetallicFactor(1);
      // (glass: blended, no relief; everything else takes its normal map and its occlusion)
      if (s.glass) mat.setAlphaMode('BLEND').setDoubleSided(false);
      else mat.setNormalTexture(tex('normal')).setOcclusionTexture(orm);
      seen.set(s.maps, mat);
    }
    const g = s.geometry;
    const acc = (attr, type) => doc.createAccessor().setType(type).setArray(new Float32Array(g.attributes[attr].array)).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', acc('position', 'VEC3')).setAttribute('NORMAL', acc('normal', 'VEC3')).setAttribute('TEXCOORD_0', acc('uv', 'VEC2')).setMaterial(seen.get(s.maps)));
  }
  doc.createScene(name).addChild(doc.createNode(name).setMesh(mesh));
  await doc.transform(weld(), dedup(), prune({ keepSolidTextures: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  await io.write(file, doc);
}

// Tinted glass's two little maps: its colour and how much of what is behind it shows, and a smooth, unworn
// finish (a map, so the hull's profile leaves its roughness alone: lib/three/gltf.js's tune)
export async function glassMaps({ tint = [14, 22, 28], alpha = 0.62, rough = 0.03 } = {}) {
  const px = 16;
  const flat = (rgba) => sharp({ create: { width: px, height: px, channels: rgba.length, background: rgba.length === 4 ? { r: rgba[0], g: rgba[1], b: rgba[2], alpha: rgba[3] } : { r: rgba[0], g: rgba[1], b: rgba[2] } } }).webp({ lossless: true }).toBuffer();
  return { colour: await flat([...tint, alpha]), orm: await flat([255, Math.round(rough * 255), 0]) };
}
