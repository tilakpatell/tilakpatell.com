// Pole-free 3D procedural noise, ridged multifractal, domain warping, curl
// advection, analytic ring-on-planet shadow striations, and normalized
// cube-sphere geometry for the Universal Pure-TSL Photoreal Planet Engine.
//
// All laid-out TSL Fn() helpers take `seed` explicitly (never closing over a
// uniform node) so Three.js WebGPU caches each function cleanly across multiple
// planet materials without missing uniform declarations.

import * as THREE from 'three';
import {
  Break, Fn, If, Loop, abs, clamp, cos, cross, dot, exp, float, floor,
  fwidth, length, mat3, max, min, mix, normalize, select, sign, sin, smoothstep, vec2, vec3, vec4,
} from 'three/tsl';
import { M3, M3T, noiseWith } from '../../lib/three/noiseNodes.js';

/** Build a normalized 3D cube-sphere (zero UV pole pinching, uniform density). */
export function createCubeSphereGeometry(radius = 1, segments = 64) {
  const seg = Math.max(4, Math.round(segments));
  const geo = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    // Spherified cube mapping (Philip Nowell) for even area & crisp poles.
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const x2 = x * x;
    const y2 = y * y;
    const z2 = z * z;
    v.set(
      x * Math.sqrt(Math.max(0, 1 - y2 * 0.5 - z2 * 0.5 + (y2 * z2) / 3)),
      y * Math.sqrt(Math.max(0, 1 - z2 * 0.5 - x2 * 0.5 + (z2 * x2) / 3)),
      z * Math.sqrt(Math.max(0, 1 - x2 * 0.5 - y2 * 0.5 + (x2 * y2) / 3)),
    ).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
    pos.setXYZ(i, v.x * radius, v.y * radius, v.z * radius);
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** Rotate vector p around the Y axis by angle a (radians). */
export const spinYNode = (p, a) => {
  const c = cos(a);
  const s = sin(a);
  return vec3(c.mul(p.x).sub(s.mul(p.z)), p.y, s.mul(p.x).add(c.mul(p.z)));
};

/** Rodrigues vortex swirl around unit axis c on the sphere (radius w, twist k). */
export const planetVortex = (p, c, w, k) => {
  const d = float(1.0).sub(clamp(dot(p, c), -1.0, 1.0));
  const a = float(k).mul(exp(d.negate().div(max(w, 1e-4))));
  const par = c.mul(dot(p, c));
  const perp = p.sub(par);
  return par.add(perp.mul(cos(a))).add(cross(c, perp).mul(sin(a)));
};

/** Smoothstep derivative (d/dx smoothstep(a, b, x)). */
export const smoothstepDeriv = (a, b, x) => {
  const ba = float(b).sub(a);
  const t = clamp(float(x).sub(a).div(max(abs(ba), 1e-5)), 0.0, 1.0);
  return float(6.0).mul(t).mul(t.oneMinus()).div(ba);
};

/** Safe decreasing smoothstep (defined identically on WGSL & GLSL). */
export const revSmooth = (hi, lo, x) => smoothstep(lo, hi, x).oneMinus();

/** Thin anti-aliasable crack mask: 1 on a Voronoi boundary (d = F2 - F1), 0 past `width`. */
export const crackEdge = (d, width = 0.05) => revSmooth(float(width), float(width).mul(0.2), d);

/** Cap a perturbation gradient so stacked relief never blackens the lit side. */
export const limitSlope = (g, most) => g.mul(min(1.0, float(most).div(max(length(g), 1e-4))));

/**
 * Two scales of angular Voronoi rock: `grad` (unit strength, footprint-faded)
 * for the normal and `crack` (0..1) for the joints between blocks.
 */
export function cragRelief(n, qa, fa, qb, fb, fade) {
  const a = n.crag(qa).toVar();
  const b = n.crag(qb).toVar();
  const wa = fade(float(fa).mul(1.5));
  const wb = fade(float(fb).mul(1.5));
  return {
    grad: a.yzw.mul(wa).add(b.yzw.mul(wb).mul(0.6)),
    crack: max(crackEdge(a.x, 0.11).mul(wa), crackEdge(b.x, 0.11).mul(wb).mul(0.7)),
  };
}

/** Erosion gullies, height -(1 - |noise|)^4: V-shaped channels with an analytic gradient. */
export function gullyRelief(n, q, weight) {
  const c = n.noised2(q).toVar();
  const r = max(float(1.0).sub(abs(c.x)), 0.0).toVar();
  const r3 = r.mul(r).mul(r);
  return {
    depth: r3.mul(r).mul(weight),
    grad: c.yzw.mul(sign(c.x)).mul(r3.mul(4.0)).mul(weight),
  };
}

/** Extend noiseWith() with ridged multifractal, curl warp, and multi-pass domain warp. */
export function createPlanetNoise(uSeed, { octaves = 8 } = {}) {
  const n = noiseWith(uSeed, { octaves });
  const { noised, noise } = n.raw;

  // Musgrave-style ridged multifractal in ~[0, 1] with analytical gradient in .yzw
  const ridgedRaw = Fn(
    ([p0, oct, seed]) => {
      const p = vec3(p0).toVar();
      const amp = float(0.55).toVar();
      const weight = float(1.0).toVar();
      const sum = float(0.0).toVar();
      const norm = float(0.0).toVar();
      const grad = vec3(0.0).toVar();
      const J = mat3(new THREE.Matrix3()).toVar();
      Loop(8, ({ i }) => {
        const fi = float(i);
        If(fi.greaterThanEqual(oct), () => { Break(); });
        const fade = clamp(oct.sub(fi), 0.0, 1.0).toVar();
        const k = noised(p, seed).toVar();
        const ridge = float(1.0).sub(abs(k.x)).toVar();
        const sgn = select(k.x.greaterThanEqual(0.0), float(-1.0), float(1.0));
        const r2 = ridge.mul(ridge).mul(weight).toVar();
        const w = amp.mul(fade).toVar();
        sum.addAssign(r2.mul(w));
        norm.addAssign(w);
        grad.addAssign(J.mul(k.yzw).mul(sgn.mul(2.0).mul(ridge).mul(weight).mul(w)));
        weight.assign(clamp(r2.mul(1.9), 0.15, 1.0));
        p.assign(M3.mul(p).mul(2.07));
        J.assign(J.mul(M3T).mul(2.07));
        amp.mulAssign(0.5);
      });
      const inv = float(1.0).div(max(norm, 1e-4));
      return vec4(sum.mul(inv), grad.mul(inv));
    },
    { p: 'vec3', oct: 'float', seed: 'vec3', return: 'vec4' },
  );

  // 2x2x2 (8-cell) Voronoi: x = F2 - F1 (>= 0, zero on cell boundaries),
  // yzw = its gradient, pointing away from the boundary into the cell.
  const cragRaw = Fn(
    ([p0, seed]) => {
      const p = vec3(p0).toVar();
      const base = floor(p.sub(0.5)).toVar();
      const d1 = float(64.0).toVar();
      const d2 = float(64.0).toVar();
      const v1 = vec3(0.0).toVar();
      const v2 = vec3(0.0).toVar();
      for (let k = 0; k < 8; k++) {
        const cell = base.add(vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1)).toVar();
        const v = p.sub(cell.add(0.5).add(n.raw.hash33(cell, seed).sub(0.5).mul(0.8))).toVar();
        const d = dot(v, v).toVar();
        If(d.lessThan(d1), () => {
          d2.assign(d1);
          v2.assign(v1);
          d1.assign(d);
          v1.assign(v);
        }).ElseIf(d.lessThan(d2), () => {
          d2.assign(d);
          v2.assign(v);
        });
      }
      const l1 = length(v1).toVar();
      const l2 = length(v2).toVar();
      const grad = v2.div(max(l2, 1e-4)).sub(v1.div(max(l1, 1e-4)));
      return vec4(max(l2.sub(l1), 0.0), grad);
    },
    { p: 'vec3', seed: 'vec3', return: 'vec4' },
  );

  // Tangent-projected curl-like advection vector on the unit sphere (swirls without poles)
  const curlRaw = Fn(
    ([p, freq, seed]) => {
      const q = p.mul(freq).toVar();
      const a = noised(q.add(vec3(1.7, 9.2, 4.4)), seed).toVar();
      const b = noised(q.add(vec3(8.3, 2.8, 11.6)), seed).toVar();
      const flow = cross(a.yzw, b.yzw).toVar();
      // project strictly tangent to unit sphere direction p
      return flow.sub(p.mul(dot(flow, p)));
    },
    { p: 'vec3', freq: 'float', seed: 'vec3', return: 'vec3' },
  );

  // 2-pass domain-warped fbm returning float in roughly [-1, 1]
  const warpFbmRaw = Fn(
    ([p, oct, amp, seed]) => {
      const q = vec3(
        noise(p.add(vec3(1.7, 3.1, 5.2)), seed),
        noise(p.add(vec3(7.4, 2.3, 9.8)), seed),
        noise(p.add(vec3(4.1, 8.9, 1.5)), seed),
      ).toVar();
      const r = vec3(
        noise(p.mul(1.8).add(q.mul(amp)).add(vec3(11.2, 4.7, 2.9)), seed),
        noise(p.mul(1.8).add(q.mul(amp)).add(vec3(3.6, 13.1, 6.4)), seed),
        noise(p.mul(1.8).add(q.mul(amp)).add(vec3(9.3, 5.5, 14.2)), seed),
      ).toVar();
      return n.raw.fbm(p.add(r.mul(amp)), oct, seed);
    },
    { p: 'vec3', oct: 'float', amp: 'float', seed: 'vec3', return: 'float' },
  );

  return {
    ...n,
    raw: { ...n.raw, crag: cragRaw, ridged: ridgedRaw, curl: curlRaw, warpFbm: warpFbmRaw },
    crag: (p) => cragRaw(p, uSeed),
    ridged: (p, oct) => ridgedRaw(p, oct, uSeed),
    curl: (p, freq) => curlRaw(p, freq, uSeed),
    warpFbm: (p, oct, amp) => warpFbmRaw(p, oct, amp, uSeed),
  };
}

/**
 * Analytic ray-plane ring shadow cast onto a unit sphere surface.
 * Matches mieRingNode.js's C/B/Cassini/A/Encke radial bands so ringed giants
 * display crisp Cassini striated shadows across their cloud tops.
 * Returns transmittance in [0..1] (1 = fully sunlit, 0.08 = dense B-ring umbra).
 */
export function ringShadowNode(posLocal, sunDirLocal, ringInner, ringOuter, ringNormal, ringOpacity, ringLut = null, hasRingLut = null) {
  const denom = dot(sunDirLocal, ringNormal);
  const t = dot(posLocal, ringNormal).negate().div(select(abs(denom).greaterThan(1e-4), denom, float(1e-4)));
  const hit = posLocal.add(sunDirLocal.mul(t));
  const r = length(hit);
  const span = max(ringOuter.sub(ringInner), 1e-4);
  const u = r.sub(ringInner).div(span);
  const inside = t.greaterThan(0.0).and(u.greaterThan(0.0)).and(u.lessThan(1.0)).and(ringOpacity.greaterThan(0.005));

  // Saturn-like analytic optical depth profile (C, B, Cassini, A, Encke)
  const band = (a, b) => smoothstep(a - 0.008, a + 0.008, u).mul(smoothstep(b - 0.008, b + 0.008, u).oneMinus());
  let tau = band(0.015, 0.265).mul(0.18)
    .add(band(0.265, 0.64).mul(1.65))
    .add(band(0.64, 0.715).mul(0.08))
    .add(band(0.715, 0.945).mul(0.68))
    .add(band(0.975, 0.992).mul(0.3));
  const ripples = sin(u.mul(180.0)).mul(0.18).add(sin(u.mul(470.0).add(1.3)).mul(0.1)).add(1.0);
  tau = tau.mul(ripples);
  const encke = band(0.885, 0.90);
  tau = mix(tau, float(0.04), encke).mul(ringOpacity);
  const analyticTrans = max(exp(tau.negate().div(max(abs(denom), 0.14))), 0.06);

  if (ringLut && hasRingLut) {
    const fw = fwidth(u);
    const aSum = float(0.0).toVar();
    for (let i = -2; i <= 2; i++) {
      const ui = clamp(u.add(fw.mul(i * 0.22)), 0.001, 0.999);
      aSum.addAssign(ringLut.sample(vec2(ui, 0.25)).a.mul(0.2));
    }
    const slantPow = max(abs(denom), 0.24).reciprocal().min(3.2).mul(0.92).mul(ringOpacity);
    const lutTrans = max(float(0.0), float(1.0).sub(clamp(aSum, 0.0, 0.995))).pow(slantPow);
    return select(inside, mix(analyticTrans, lutTrans, hasRingLut), float(1.0));
  }
  return select(inside, analyticTrans, float(1.0));
}

/** CPU twin of cube-sphere / ring-shadow transmittance for deterministic unit tests. */
export function ringShadowCpu(posLocal, sunDirLocal, { inner = 1.28, outer = 2.34, normal = [0, 1, 0], opacity = 1.0 } = {}) {
  if (!(opacity > 0.005) || outer <= inner) return 1;
  const denom = sunDirLocal[0] * normal[0] + sunDirLocal[1] * normal[1] + sunDirLocal[2] * normal[2];
  if (Math.abs(denom) <= 1e-4) return 1;
  const pn = posLocal[0] * normal[0] + posLocal[1] * normal[1] + posLocal[2] * normal[2];
  const t = -pn / denom;
  if (t <= 0) return 1;
  const hx = posLocal[0] + sunDirLocal[0] * t;
  const hy = posLocal[1] + sunDirLocal[1] * t;
  const hz = posLocal[2] + sunDirLocal[2] * t;
  const u = (Math.hypot(hx, hy, hz) - inner) / (outer - inner);
  if (u <= 0 || u >= 1) return 1;
  const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const band = (a, b) => sm(a - 0.008, a + 0.008, u) * (1 - sm(b - 0.008, b + 0.008, u));
  let tau = band(0.015, 0.265) * 0.18 + band(0.265, 0.64) * 1.65 + band(0.64, 0.715) * 0.08 + band(0.715, 0.945) * 0.68 + band(0.975, 0.992) * 0.3;
  tau *= 1 + 0.18 * Math.sin(u * 180) + 0.1 * Math.sin(u * 470 + 1.3);
  const encke = band(0.885, 0.9);
  tau = (tau + (0.04 - tau) * encke) * opacity;
  return Math.max(Math.exp(-tau / Math.max(Math.abs(denom), 0.14)), 0.06);
}
