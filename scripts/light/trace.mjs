// The reference renderer: a path tracer on the CPU, in Node, that draws a
// subject under the universe's actual light and nothing else. It is what the
// bench (./bench.mjs) holds every real-time path to; it never ships.
//
// The light: the nearest star as a disc of its true angular size, colour and
// irradiance (sampled by its cone, so a soft shadow's edge is the disc's, and
// met again by the surface's own draws, the two weighed by Veach's power
// heuristic); the sky round it, black or a measured radiance map; a planet,
// when there is one, as a Lambert sphere lit by the same star. The surface is
// src/lib/light/bsdf.js's. A path goes on until Russian roulette ends it
// (after three bounces), so light between a wing and the hull is all there.
// Why the CPU and not three-gpu-pathtracer: docs/decisions/2026-12-16-a-cpu-path-tracer-is-the-lights-reference.md.
//
// render(scene, { width, height, spp, workers, seed }) → Promise<{ width, height, rgb: Float32Array }>, linear
//   radiance a pixel in the site's unit, and `alpha` (0 where the eye saw only sky)
// sceneOf({ mesh, stage, env }) → a scene: `mesh` loadGlb's or meshOf's, placed on `stage` (benchScene.js's
//   stageOf), `env` an optional { w, h, data: Float32Array RGB } equirectangular radiance map, laid out as
//   three reads one (+x at the middle column), rows from the top
// joinMesh(a, b) → the two as one mesh (a ship and the plate its shadow falls on); the box stays a's
// meshOf(parts) → a mesh from code: parts [{ kind: 'sphere' | 'plate', at, size, material }] (the bench's
//   spheres and plates; a material { base, metal, rough, emissive?, f0? })

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import * as THREE from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
import { evaluate, pdfOf, sampleDir, surfaceOf } from '../../src/lib/light/bsdf.js';
import { planetRadiance, starRadiance } from '../../src/lib/light/benchScene.js';
import { sampleMap } from './glbScene.mjs';

const PI = Math.PI;

// ── code-built subjects ──
export function meshOf(parts) {
  const P = [];
  const N = [];
  const U = [];
  const M = [];
  const materials = [];
  for (const part of parts) {
    const mi = materials.length;
    materials.push({ name: part.name ?? part.kind, base: part.material.base, alpha: 1, blend: false, metal: part.material.metal, rough: part.material.rough, normalScale: 1, emissive: part.material.emissive ?? [0, 0, 0], f0: part.material.f0 });
    const [cx, cy, cz] = part.at;
    const tri = (a, b, c) => {
      for (const v of [a, b, c]) {
        P.push(v.p[0], v.p[1], v.p[2]);
        N.push(v.n[0], v.n[1], v.n[2]);
        U.push(v.uv[0], v.uv[1]);
      }
      M.push(mi);
    };
    if (part.kind === 'sphere') {
      const r = part.size;
      const S = 96;
      const R = 48;
      const vtx = (i, j) => {
        const th = (j / R) * PI;
        const ph = (i / S) * 2 * PI;
        const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        return { p: [cx + r * n[0], cy + r * n[1], cz + r * n[2]], n, uv: [i / S, j / R] };
      };
      for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
        const a = vtx(i, j);
        const b = vtx(i + 1, j);
        const c = vtx(i + 1, j + 1);
        const d = vtx(i, j + 1);
        if (j > 0) tri(a, c, b);
        if (j < R - 1) tri(a, d, c);
      }
    } else {
      // a plate facing +y (`normal` turns it), `size` its side
      const h = part.size / 2;
      const n = part.normal ?? [0, 1, 0];
      const t = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const u = norm(cross(t, n));
      const w = cross(n, u);
      const v = (a, b) => ({ p: [cx + h * (a * u[0] + b * w[0]), cy + h * (a * u[1] + b * w[1]), cz + h * (a * u[2] + b * w[2])], n, uv: [(a + 1) / 2, (b + 1) / 2] });
      tri(v(-1, -1), v(1, 1), v(1, -1));
      tri(v(-1, -1), v(-1, 1), v(1, 1));
    }
  }
  const pos = Float32Array.from(P);
  const box = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < pos.length; i += 3) for (let c = 0; c < 3; c++) {
    box[0][c] = Math.min(box[0][c], pos[i + c]);
    box[1][c] = Math.max(box[1][c], pos[i + c]);
  }
  return { tris: M.length, pos, nor: Float32Array.from(N), uv: Float32Array.from(U), tan: new Float32Array(M.length * 12), col: new Float32Array(M.length * 9).fill(1), mat: Uint16Array.from(M), materials, box };
}

export function joinMesh(a, b) {
  const cat = (x, y) => {
    const out = new x.constructor(x.length + y.length);
    out.set(x, 0);
    out.set(y, x.length);
    return out;
  };
  const colOf = (m) => m.col ?? new Float32Array(m.tris * 9).fill(1);
  return { tris: a.tris + b.tris, pos: cat(a.pos, b.pos), nor: cat(a.nor, b.nor), uv: cat(a.uv, b.uv), tan: cat(a.tan, b.tan), col: cat(colOf(a), colOf(b)), mat: cat(a.mat, b.mat.map((i) => i + a.materials.length)), materials: [...a.materials, ...b.materials], box: a.box };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const shared = (a) => {
  const s = new a.constructor(new SharedArrayBuffer(a.byteLength));
  s.set(a);
  return s;
};

export function sceneOf({ mesh, stage, env = null }) {
  const pos = new Float32Array(mesh.pos.length);
  for (let i = 0; i < pos.length; i += 3) for (let c = 0; c < 3; c++) pos[i + c] = (mesh.pos[i + c] - stage.centre[c]) * stage.scale;
  const share = (m) => (m ? { w: m.w, h: m.h, data: shared(m.data) } : null);
  const materials = mesh.materials.map((m) => ({ ...m, baseMap: share(m.baseMap), mrMap: share(m.mrMap), normalMap: share(m.normalMap), emissiveMap: share(m.emissiveMap) }));
  return { pos: shared(pos), nor: shared(mesh.nor), uv: shared(mesh.uv), tan: shared(mesh.tan), col: shared(mesh.col ?? new Float32Array(mesh.tris * 9).fill(1)), mat: shared(mesh.mat), materials, stage, env: env ? { w: env.w, h: env.h, data: shared(env.data) } : null };
}

// ── the tracer, in a worker ──
function tracer(scene) {
  const { stage } = scene;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(scene.pos, 3));
  const bvh = new MeshBVH(geo, { strategy: SAH, maxLeafTris: 4 });
  const star = stage.star;
  const Lstar = starRadiance(star);
  const cosMax = Math.cos(star.radius);
  const omega = 2 * PI * (1 - cosMax);
  const sdir = star.dir;
  // (a frame round the star's direction, for drawing in its cone)
  const st = norm(cross(Math.abs(sdir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], sdir));
  const sb = cross(sdir, st);
  const planet = stage.planet;
  const ray = new THREE.Ray();
  const tmp = new Float32Array(4);
  const P = scene.pos;
  const Nn = scene.nor;
  const UV = scene.uv;
  const TAN = scene.tan;

  function hitMesh(o, d, far = Infinity) {
    ray.origin.set(o[0], o[1], o[2]);
    ray.direction.set(d[0], d[1], d[2]);
    const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, far);
    if (!h) return null;
    return { t: h.distance, tri: Math.floor(h.face.a / 3), p: [h.point.x, h.point.y, h.point.z] };
  }
  function hitPlanet(o, d) {
    if (!planet) return Infinity;
    const oc = [o[0] - planet.centre[0], o[1] - planet.centre[1], o[2] - planet.centre[2]];
    const b = dot(oc, d);
    const c = dot(oc, oc) - planet.radius * planet.radius;
    const disc = b * b - c;
    if (disc < 0) return Infinity;
    const t = -b - Math.sqrt(disc);
    return t > 1e-4 ? t : Infinity;
  }
  // the sky's radiance along d: an equirectangular map looked up as three looks one up (equirectUv: +x at the
  // middle column, −z a quarter turn before it), its rows from the top (+y first, as an .hdr has them),
  // bilinear, wrapping round
  function sky(d) {
    if (!scene.env) return [0, 0, 0];
    const { w, h, data } = scene.env;
    const x = (0.5 + Math.atan2(d[2], d[0]) / (2 * PI)) * w - 0.5;
    const y = Math.min(h - 1, Math.max(0, (0.5 - Math.asin(Math.max(-1, Math.min(1, d[1]))) / PI) * h - 0.5));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const xa = ((x0 % w) + w) % w;
    const xb = (xa + 1) % w;
    const yb = Math.min(h - 1, y0 + 1);
    const out = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const a = data[(y0 * w + xa) * 3 + c] * (1 - fx) + data[(y0 * w + xb) * 3 + c] * fx;
      const b = data[(yb * w + xa) * 3 + c] * (1 - fx) + data[(yb * w + xb) * 3 + c] * fx;
      out[c] = a * (1 - fy) + b * fy;
    }
    return out;
  }

  // what a surface is at a hit: its frame and its reflectance
  function shade(hit, d) {
    const t = hit.tri;
    const a = t * 9;
    const A = [P[a], P[a + 1], P[a + 2]];
    const e1 = [P[a + 3] - A[0], P[a + 4] - A[1], P[a + 5] - A[2]];
    const e2 = [P[a + 6] - A[0], P[a + 7] - A[1], P[a + 8] - A[2]];
    let ng = norm(cross(e1, e2));
    // barycentrics of the hit
    const q = [hit.p[0] - A[0], hit.p[1] - A[1], hit.p[2] - A[2]];
    const d00 = dot(e1, e1);
    const d01 = dot(e1, e2);
    const d11 = dot(e2, e2);
    const d20 = dot(q, e1);
    const d21 = dot(q, e2);
    const den = d00 * d11 - d01 * d01 || 1;
    const v = (d11 * d20 - d01 * d21) / den;
    const w = (d00 * d21 - d01 * d20) / den;
    const u = 1 - v - w;
    let n = [0, 1, 2].map((c) => u * Nn[a + c] + v * Nn[a + 3 + c] + w * Nn[a + 6 + c]);
    if (!(n[0] || n[1] || n[2])) n = ng;
    n = norm(n);
    const b = t * 6;
    const tu = u * UV[b] + v * UV[b + 2] + w * UV[b + 4];
    const tv = u * UV[b + 1] + v * UV[b + 3] + w * UV[b + 5];
    const m = scene.materials[scene.mat[t]];
    // (both sides: a shell's inside faces the eye as often as its outside)
    if (dot(ng, d) > 0) ng = ng.map((x) => -x);
    if (dot(n, ng) < 0) n = n.map((x) => -x);
    const COL = scene.col;
    let base = [0, 1, 2].map((c) => m.base[c] * (u * COL[a + c] + v * COL[a + 3 + c] + w * COL[a + 6 + c]));
    let alpha = m.alpha ?? 1;
    if (m.baseMap) {
      sampleMap(m.baseMap, tu, tv, tmp);
      base = [base[0] * tmp[0], base[1] * tmp[1], base[2] * tmp[2]];
      alpha *= tmp[3];
    }
    let metal = m.metal;
    let rough = m.rough;
    if (m.mrMap) {
      sampleMap(m.mrMap, tu, tv, tmp);
      rough *= tmp[1];
      metal *= tmp[2];
    }
    let emissive = m.emissive ?? [0, 0, 0];
    if (m.emissiveMap) {
      sampleMap(m.emissiveMap, tu, tv, tmp);
      emissive = [emissive[0] * tmp[0], emissive[1] * tmp[1], emissive[2] * tmp[2]];
    }
    if (m.normalMap) {
      sampleMap(m.normalMap, tu, tv, tmp);
      const c = t * 12;
      let T;
      let sign = 1;
      if (TAN[c + 3] !== 0) {
        T = [u * TAN[c] + v * TAN[c + 4] + w * TAN[c + 8], u * TAN[c + 1] + v * TAN[c + 5] + w * TAN[c + 9], u * TAN[c + 2] + v * TAN[c + 6] + w * TAN[c + 10]];
        sign = TAN[c + 3];
      } else {
        // (the face's own tangent from its UVs, as three derives one when a file has none)
        const du1 = UV[b + 2] - UV[b];
        const dv1 = UV[b + 3] - UV[b + 1];
        const du2 = UV[b + 4] - UV[b];
        const dv2 = UV[b + 5] - UV[b + 1];
        const r = du1 * dv2 - du2 * dv1 || 1e-9;
        T = [(e1[0] * dv2 - e2[0] * dv1) / r, (e1[1] * dv2 - e2[1] * dv1) / r, (e1[2] * dv2 - e2[2] * dv1) / r];
        const Bv = [(e2[0] * du1 - e1[0] * du2) / r, (e2[1] * du1 - e1[1] * du2) / r, (e2[2] * du1 - e1[2] * du2) / r];
        sign = dot(cross(n, T), Bv) < 0 ? -1 : 1;
      }
      T = norm(T.map((x, i) => x - n[i] * dot(n, T)));
      const B = cross(n, T).map((x) => x * sign);
      const s = m.normalScale ?? 1;
      const x = (tmp[0] * 2 - 1) * s;
      const y = (tmp[1] * 2 - 1) * s;
      const z = tmp[2] * 2 - 1;
      const mapped = norm([T[0] * x + B[0] * y + n[0] * z, T[1] * x + B[1] * y + n[1] * z, T[2] * x + B[2] * y + n[2] * z]);
      if (Number.isFinite(mapped[0])) n = mapped;
    }
    return { n, ng, surf: surfaceOf({ base, metal, rough, f0: m.f0 ?? 0.04 }), alpha: m.blend ? alpha : 1, emissive };
  }

  // a direction in the surface's frame, and back
  function frame(n) {
    const t = norm(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n));
    return { t, b: cross(n, t), n };
  }
  const toLocal = (f, d) => [dot(d, f.t), dot(d, f.b), dot(d, f.n)];
  const toWorld = (f, l) => [f.t[0] * l[0] + f.b[0] * l[1] + f.n[0] * l[2], f.t[1] * l[0] + f.b[1] * l[1] + f.n[1] * l[2], f.t[2] * l[0] + f.b[2] * l[1] + f.n[2] * l[2]];
  const offset = (p, n, s = 1) => [p[0] + n[0] * 1e-4 * s, p[1] + n[1] * 1e-4 * s, p[2] + n[2] * 1e-4 * s];
  const mis = (a, b) => (a * a) / (a * a + b * b);
  const inStar = (d) => dot(d, sdir) >= cosMax;

  // whether the star's light along d reaches o: stopped by the planet and by any face, but for a canopy's
  // coverage, which lets it by as often as it lets the eye by
  function open(o, d, rnd) {
    if (hitPlanet(o, d) !== Infinity) return false;
    for (let pass = 0; pass < 16; pass++) {
      const hit = hitMesh(o, d);
      if (!hit) return true;
      if (!scene.materials[scene.mat[hit.tri]].blend) return false;
      if (rnd() <= shade(hit, d).alpha) return false;
      o = offset(hit.p, d, 1);
    }
    return false;
  }

  function radiance(o, d, rnd) {
    const L = [0, 0, 0];
    const thr = [1, 1, 1];
    let lastPdf = 0; // (0: the eye's ray, which sees the disc whole)
    let seen = 0;
    for (let depth = 0, passes = 0; depth < 64 && passes < 16; ) {
      const hit = hitMesh(o, d);
      const tp = hitPlanet(o, d);
      if (!hit && tp === Infinity) {
        const s = sky(d);
        let k = [s[0], s[1], s[2]];
        if (inStar(d)) {
          const w = lastPdf > 0 ? mis(lastPdf, 1 / omega) : 1;
          k = [k[0] + Lstar[0] * w, k[1] + Lstar[1] * w, k[2] + Lstar[2] * w];
        }
        for (let c = 0; c < 3; c++) L[c] += thr[c] * k[c];
        break;
      }
      if (!hit || tp < hit.t) {
        const p = [o[0] + d[0] * tp, o[1] + d[1] * tp, o[2] + d[2] * tp];
        const pn = norm([p[0] - planet.centre[0], p[1] - planet.centre[1], p[2] - planet.centre[2]]);
        const k = planetRadiance(planet, star, pn);
        for (let c = 0; c < 3; c++) L[c] += thr[c] * k[c];
        break;
      }
      if (depth === 0) seen = 1;
      const s = shade(hit, d);
      if (s.alpha < 1 && rnd() > s.alpha) {
        // (what a canopy's coverage lets by goes on through)
        o = offset(hit.p, d, 1);
        passes++;
        continue;
      }
      for (let c = 0; c < 3; c++) L[c] += thr[c] * s.emissive[c];
      const f = frame(s.n);
      let wo = toLocal(f, d.map((x) => -x));
      if (wo[2] <= 1e-4) {
        // (a bumped normal turned from the eye: the face's own)
        const g = frame(s.ng);
        Object.assign(f, g);
        wo = toLocal(f, d.map((x) => -x));
        if (wo[2] <= 1e-4) break;
      }
      const po = offset(hit.p, s.ng);
      // the star: a point drawn in its cone, then a shadow ray
      {
        const u1 = rnd();
        const u2 = rnd();
        const ct = 1 - u1 * (1 - cosMax);
        const sn = Math.sqrt(Math.max(0, 1 - ct * ct));
        const ph = 2 * PI * u2;
        const ld = [0, 1, 2].map((i) => st[i] * sn * Math.cos(ph) + sb[i] * sn * Math.sin(ph) + sdir[i] * ct);
        const wi = toLocal(f, ld);
        if (wi[2] > 0 && dot(ld, s.ng) > 0 && open(po, ld, rnd)) {
          const fe = evaluate(s.surf, wo, wi);
          const w = mis(1 / omega, pdfOf(s.surf, wo, wi));
          for (let c = 0; c < 3; c++) L[c] += (thr[c] * fe[c] * Lstar[c] * omega * w);
        }
      }
      // the surface's own draw: the next ray
      const { wi, pdf } = sampleDir(s.surf, wo, rnd(), rnd(), rnd());
      if (!(pdf > 0) || wi[2] <= 0) break;
      const fe = evaluate(s.surf, wo, wi);
      for (let c = 0; c < 3; c++) thr[c] *= fe[c] / pdf;
      const nd = toWorld(f, wi);
      if (dot(nd, s.ng) <= 0) break;
      o = po;
      d = nd;
      lastPdf = pdf;
      depth++;
      if (depth >= 3) {
        const q = Math.min(0.95, Math.max(thr[0], thr[1], thr[2]));
        if (rnd() > q) break;
        for (let c = 0; c < 3; c++) thr[c] /= q;
      }
    }
    return { L, seen };
  }

  return function renderRows({ width, height, spp, seed, rows }) {
    const eye = stage.eye;
    const fwd = norm(stage.target.map((x, i) => x - eye[i]));
    const right = norm(cross(fwd, stage.up));
    const up = cross(right, fwd);
    const th = Math.tan((stage.fov * PI) / 360);
    const out = new Float32Array(rows.length * width * 4);
    rows.forEach((y, r) => {
      for (let x = 0; x < width; x++) {
        let h = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ Math.imul(seed + 1, 0xc2b2ae35)) >>> 0;
        const rnd = () => {
          // (a pixel's own stream: splitmix32)
          h = (h + 0x9e3779b9) >>> 0;
          let z = h;
          z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
          z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
          return ((z ^ (z >>> 16)) >>> 0) / 4294967296;
        };
        const acc = [0, 0, 0];
        let seen = 0;
        for (let s = 0; s < spp; s++) {
          const sx = ((x + rnd()) / width) * 2 - 1;
          const sy = 1 - ((y + rnd()) / height) * 2;
          const d = norm([0, 1, 2].map((i) => fwd[i] + right[i] * sx * th * stage.aspect + up[i] * sy * th));
          const res = radiance(eye, d, rnd);
          for (let c = 0; c < 3; c++) acc[c] += Number.isFinite(res.L[c]) ? res.L[c] : 0;
          seen += res.seen;
        }
        const o = (r * width + x) * 4;
        out[o] = acc[0] / spp;
        out[o + 1] = acc[1] / spp;
        out[o + 2] = acc[2] / spp;
        out[o + 3] = seen / spp;
      }
    });
    return out;
  };
}

export async function render(scene, { width = 320, height = 180, spp = 64, workers = Math.max(1, availableParallelism() - 1), seed = 1 } = {}) {
  const rgb = new Float32Array(width * height * 3);
  const alpha = new Float32Array(width * height);
  const n = Math.max(1, Math.min(workers, height));
  await Promise.all(
    Array.from({ length: n }, (_, k) => {
      const rows = [];
      for (let y = k; y < height; y += n) rows.push(y);
      return new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { scene, job: { width, height, spp, seed, rows } } });
        w.once('message', (out) => {
          rows.forEach((y, r) => {
            for (let x = 0; x < width; x++) {
              const i = y * width + x;
              const o = (r * width + x) * 4;
              rgb[i * 3] = out[o];
              rgb[i * 3 + 1] = out[o + 1];
              rgb[i * 3 + 2] = out[o + 2];
              alpha[i] = out[o + 3];
            }
          });
          w.terminate();
          resolve();
        });
        w.once('error', reject);
      });
    }),
  );
  return { width, height, rgb, alpha };
}

if (!isMainThread && workerData?.scene) {
  const run = tracer(workerData.scene);
  parentPort.postMessage(run(workerData.job));
}
