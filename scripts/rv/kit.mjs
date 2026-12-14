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

// ── geometry ──

// a closed loft through rings of the same count (each ring closed); smooth
export function loft(rings, { capStart = false, capEnd = false } = {}) {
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
    // the maps: the colour `up` times the size the rest are painted at
    async render(up = 1) {
      const doc = (body, bg, px) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${size} ${size}"><defs>${defs.join('')}</defs><rect width="${size}" height="${size}" fill="${bg}"/>${body.join('')}</svg>`);
      const raw = async (body, bg, { soft = 0, alpha = false, px = size } = {}) => {
        let im = sharp(doc(body, bg, px), { limitInputPixels: false, unlimited: true });
        if (!alpha) im = im.removeAlpha();
        if (soft) im = im.blur(soft);
        return (await im.toColourspace('srgb').raw().toBuffer()).slice();
      };
      const k = size / 4096;
      const big = size * up;
      const c = await raw(L.c, '#808080', { px: big });
      const soft = await raw(L.cs, 'none', { soft: 7 * k * up, alpha: true, px: big });
      for (let i = 0, j = 0; i < c.length; i += 3, j += 4) {
        const al = soft[j + 3] / 255;
        if (al <= 0) continue;
        c[i] += (soft[j] - c[i]) * al;
        c[i + 1] += (soft[j + 1] - c[i + 1]) * al;
        c[i + 2] += (soft[j + 2] - c[i + 2]) * al;
      }
      const h = await raw(L.h, grey(0.5), { soft: 0.7 });
      const r = await raw(L.r, grey(0.6));
      const m = await raw(L.m, grey(0));
      const a = await raw(L.a, grey(1), { soft: 9 * k });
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
// the normal from the height, and occlusion, roughness and metal in one
async function finish(size, up, c, h, r, m, a) {
  const big = noise(size, 190, 7);
  const mid = noise(size, 37, 19);
  const fine = noise(size, 5, 41);
  const grain = noise(size, 1.7, 77);
  const N = size * size;
  const hf = new Float32Array(N);
  const orm = Buffer.alloc(N * 3);
  const wearAt = (x, y) => 0.6 * big(x, y) + 0.3 * mid(x, y) + 0.1 * fine(x, y); // 0 … 1
  const B = size * up;
  for (let Y = 0, i = 0; Y < B; Y++)
    for (let X = 0; X < B; X++, i++) {
      const x = X / up;
      const y = Y / up;
      const metal = m[(Math.floor(y) * size + Math.floor(x)) * 3] / 255;
      const wear = wearAt(x, y);
      const k = 1 - 0.13 * (1 - metal * 0.5) * (wear - 0.35) - 0.03 * (fine(x + 91, y + 17) - 0.5) - 0.025 * (grain(x, y) - 0.5);
      // (grime is warm: the blue falls a little faster)
      c[i * 3] = Math.max(0, Math.min(255, c[i * 3] * k));
      c[i * 3 + 1] = Math.max(0, Math.min(255, c[i * 3 + 1] * (k - 0.006 * wear)));
      c[i * 3 + 2] = Math.max(0, Math.min(255, c[i * 3 + 2] * (k - 0.03 * wear)));
    }
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const wear = wearAt(x, y);
      hf[i] = h[i * 3] / 255 + 0.012 * (fine(x + 3, y + 57) - 0.5) + 0.02 * (mid(x + 11, y + 5) - 0.5);
      orm[i * 3] = a[i * 3];
      orm[i * 3 + 1] = Math.max(8, Math.min(255, r[i * 3] + 46 * (wear - 0.45) + 14 * (fine(x, y + 200) - 0.5)));
      orm[i * 3 + 2] = m[i * 3];
    }
  const nrm = Buffer.alloc(N * 3);
  const K = 5.5 * (size / 4096);
  const H = (x, y) => hf[Math.max(0, Math.min(size - 1, y)) * size + Math.max(0, Math.min(size - 1, x))];
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * K;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * K;
      const l = 1 / Math.hypot(dx, dy, 1);
      nrm[i * 3] = Math.round((-dx * l * 0.5 + 0.5) * 255);
      nrm[i * 3 + 1] = Math.round((dy * l * 0.5 + 0.5) * 255);
      nrm[i * 3 + 2] = Math.round((l * 0.5 + 0.5) * 255);
    }
  const img = (buf, px) => sharp(buf, { raw: { width: px, height: px, channels: 3 }, limitInputPixels: false });
  return { size, colour: img(c, B), normal: img(nrm, size), orm: img(orm, size) };
}

// the maps as WebP: the colour at `colour` px a side, the others at `rest`
export async function webp(maps, colour, rest = colour) {
  const one = (im, px, q) => im.clone().resize(px, px, { kernel: 'lanczos3' }).webp({ quality: q, effort: 5, smartSubsample: true }).toBuffer();
  return { colour: await one(maps.colour, colour, 88), normal: await one(maps.normal, rest, 92), orm: await one(maps.orm, rest, 86) };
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
      seen.set(s.maps, doc.createMaterial(s.name).setBaseColorTexture(tex('colour')).setNormalTexture(tex('normal')).setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setRoughnessFactor(1).setMetallicFactor(1));
    }
    const g = s.geometry;
    const acc = (attr, type) => doc.createAccessor().setType(type).setArray(new Float32Array(g.attributes[attr].array)).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', acc('position', 'VEC3')).setAttribute('NORMAL', acc('normal', 'VEC3')).setAttribute('TEXCOORD_0', acc('uv', 'VEC2')).setMaterial(seen.get(s.maps)));
  }
  doc.createScene(name).addChild(doc.createNode(name).setMesh(mesh));
  await doc.transform(weld(), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  await io.write(file, doc);
}
