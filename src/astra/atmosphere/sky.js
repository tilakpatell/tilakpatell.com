// The sky, the sun and the air between, on the CPU: the new planet engine's
// twin of its GPU passes, and the tables those passes read (Hillaire, EGSR
// 2020: a transmittance table, a table of the light scattered many times,
// then each frame a sky view and an aerial-perspective volume; the tables'
// mapping is Bruneton's, 2017). Everything is per unit of the sun's
// irradiance at the top of the air, in kilometres, positions from the
// world's centre. Pure and tested (./sky.test.js).
//
//   transmittance(air, r, mu) → rgb kept from r along a ray at cos mu from the zenith to the top
//   transmittanceUV(air, r, mu) ↔ uvToTransmittance(air, u, v): the table's mapping
//   transmittanceLUT(air, w = 256, h = 64) → { w, h, data }; readTransmittance(lut, air, r, mu)
//   sunTransmittance(air, lut, r, muS) → rgb of the sun reaching height r, the world's
//     shadow across the sun's disc included
//   starExtinction(air, lut, altKm, mu) → rgb of a star's light the air lets through, ground to orbit
//   multiScatterLUT(air, lut, n = 32) → { n, data }: Ψ, what light scattered twice and more
//     adds per unit of scattering (Hillaire's isotropic infinite-order sum, 1 / (1 − f));
//     readMultiScatter(ms, air, r, muS)
//   march(air, { eye, view, sun, lut, ms, maxKm, steps }) → { glow, through, hit }
//   skyRadiance(air, { eye, view, sun, lut, ms }) → the sky's rgb along `view` (the sun's disc not in it)
//   aerial(air, { eye, view, sun, metres, lut, ms }) → { through, glow } over `metres` of air
//   sunAtGround(air, lut, r, sun) → the sun's rgb at height r (sun in the local frame, y up)
//   skyIrradiance(air, { eye, normal, sun, lut, ms }) → rgb on a face, from the whole sky
//   phaseRayleigh(nu), phaseMie(nu, g): the phase functions (Cornette–Shanks for Mie)

import { mediumAt } from './medium.js';

const { sqrt, exp, max, min, PI, abs } = Math;
const SUN_RADIUS = 0.004675;
const clamp = (v, a, b) => max(a, min(b, v));
const len = (p) => sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const phaseRayleigh = (nu) => (3 / (16 * PI)) * (1 + nu * nu);
export const phaseMie = (nu, g, kind = 'cs') => kind === 'hg'
  ? (1 - g * g) / (4 * PI * (1 + g * g - 2 * g * nu) ** 1.5)
  : ((3 / (8 * PI)) * (1 - g * g) * (1 + nu * nu)) / ((2 + g * g) * (1 + g * g - 2 * g * nu) ** 1.5);

const distanceToTop = (air, r, mu) => max(0, -r * mu + sqrt(max(0, r * r * (mu * mu - 1) + air.top * air.top)));
const distanceToBottom = (air, r, mu) => max(0, -r * mu - sqrt(max(0, r * r * (mu * mu - 1) + air.bottom * air.bottom)));
const hitsGround = (air, r, mu) => mu < 0 && r * r * (mu * mu - 1) + air.bottom * air.bottom >= 0;

export function transmittance(air, r, mu, steps = 500) {
  const d = distanceToTop(air, r, mu), dt = d / steps;
  const tau = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * dt;
    const h = sqrt(max(0, t * t + 2 * r * mu * t + r * r)) - air.bottom;
    const m = mediumAt(air, h);
    for (let k = 0; k < 3; k++) tau[k] += (m.rayleigh[k] + m.mie[k] + m.mieAbsorb[k] + m.ozone[k]) * dt;
  }
  return tau.map((x) => exp(-x));
}

export function transmittanceUV(air, r, mu) {
  const H = sqrt(air.top * air.top - air.bottom * air.bottom);
  const rho = sqrt(max(0, r * r - air.bottom * air.bottom));
  const d = distanceToTop(air, r, mu), dMin = air.top - r, dMax = rho + H;
  return [(d - dMin) / (dMax - dMin), rho / H];
}

export function uvToTransmittance(air, u, v) {
  const H = sqrt(air.top * air.top - air.bottom * air.bottom);
  const rho = H * v, r = sqrt(rho * rho + air.bottom * air.bottom);
  const dMin = air.top - r, dMax = rho + H, d = dMin + u * (dMax - dMin);
  const mu = d === 0 ? 1 : clamp((H * H - rho * rho - d * d) / (2 * r * d), -1, 1);
  return [r, mu];
}

export function transmittanceLUT(air, w = 256, h = 64) {
  const data = new Float32Array(w * h * 3);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [r, mu] = uvToTransmittance(air, (i + 0.5) / w, (j + 0.5) / h);
      data.set(transmittance(air, r, mu, 200), (j * w + i) * 3);
    }
  }
  return { w, h, data };
}

function bilinear({ data }, w, h, u, v) {
  const x = clamp(u * w - 0.5, 0, w - 1), y = clamp(v * h - 0.5, 0, h - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = min(w - 1, x0 + 1), y1 = min(h - 1, y0 + 1), fx = x - x0, fy = y - y0;
  const at = (i, j, k) => data[(j * w + i) * 3 + k];
  return [0, 1, 2].map((k) => (at(x0, y0, k) * (1 - fx) + at(x1, y0, k) * fx) * (1 - fy) + (at(x0, y1, k) * (1 - fx) + at(x1, y1, k) * fx) * fy);
}

export function readTransmittance(lut, air, r, mu) {
  const [u, v] = transmittanceUV(air, clamp(r, air.bottom, air.top), mu);
  return bilinear(lut, lut.w, lut.h, u, v);
}

export function sunTransmittance(air, lut, r, muS) {
  const sinH = air.bottom / max(r, air.bottom), cosH = -sqrt(max(0, 1 - sinH * sinH));
  const seen = smoothstep(-sinH * SUN_RADIUS, sinH * SUN_RADIUS, muS - cosH);
  if (seen <= 0) return [0, 0, 0];
  return readTransmittance(lut, air, r, muS).map((t) => t * seen);
}

// What the air lets through of a star (a point) seen at cos mu from the zenith, altKm up: from the
// ground to orbit, one continuous number a channel, 0 behind the world. Above the air a ray that dips
// into it crosses the chord at its closest approach, both halves of the horizontal path there.
export function starExtinction(air, lut, altKm, mu) {
  const r = air.bottom + max(0, altKm), m = clamp(mu, -1, 1);
  const sinH = air.bottom / r, cosH = -sqrt(max(0, 1 - sinH * sinH));
  const seen = smoothstep(-sinH * SUN_RADIUS, sinH * SUN_RADIUS, m - cosH);
  if (seen <= 0) return [0, 0, 0];
  if (r <= air.top && m >= 0) return readTransmittance(lut, air, r, m).map((t) => t * seen);
  const tangent = r * sqrt(max(0, 1 - m * m));
  if (r > air.top && (m >= 0 || tangent >= air.top)) return [seen, seen, seen];
  const half = readTransmittance(lut, air, tangent, 0);
  const chord = half.map((t) => t * t);
  if (r > air.top) return chord.map((t) => t * seen);
  const back = readTransmittance(lut, air, r, -m);
  return chord.map((t, k) => min(1, t / max(back[k], 1e-7)) * seen);
}

export function readMultiScatter(ms, air, r, muS) {
  return bilinear(ms, ms.n, ms.n, clamp(muS * 0.5 + 0.5, 0, 1), clamp((r - air.bottom) / (air.top - air.bottom), 0, 1));
}

// One ray of Hillaire's many-times-scattered table: what an isotropic first bounce sends back along it (L),
// and the share of light it would scatter again (f), from p toward d, the sun along s.
function msRay(air, lut, r, d, sun, steps) {
  const p = [0, r, 0];
  const mu = d[1];
  const ground = hitsGround(air, r, mu);
  const D = ground ? distanceToBottom(air, r, mu) : distanceToTop(air, r, mu), dt = D / steps;
  const L = [0, 0, 0], f = [0, 0, 0], T = [1, 1, 1];
  const iso = 1 / (4 * PI);
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.3) * dt;
    const q = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t], rq = len(q);
    const m = mediumAt(air, rq - air.bottom);
    const Ts = sunTransmittance(air, lut, rq, dot(q, sun) / rq);
    for (let k = 0; k < 3; k++) {
      const ss = m.rayleigh[k] + m.mie[k], st = ss + m.mieAbsorb[k] + m.ozone[k];
      const step = exp(-st * dt), share = st > 0 ? (1 - step) / st : dt;
      L[k] += T[k] * ss * Ts[k] * iso * share;
      f[k] += T[k] * ss * share;
      T[k] *= step;
    }
  }
  if (ground) {
    const q = [d[0] * D, r + d[1] * D, d[2] * D], rq = len(q), muS = dot(q, sun) / rq;
    const Ts = sunTransmittance(air, lut, rq, muS);
    for (let k = 0; k < 3; k++) L[k] += T[k] * Ts[k] * max(0, muS) * (air.groundAlbedo / PI);
  }
  return { L, f };
}

export function multiScatterLUT(air, lut, n = 32, dirs = 8, steps = 20) {
  const data = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    const r = air.bottom + ((j + 0.5) / n) * (air.top - air.bottom);
    for (let i = 0; i < n; i++) {
      const muS = ((i + 0.5) / n) * 2 - 1, sun = [sqrt(max(0, 1 - muS * muS)), muS, 0];
      const L2 = [0, 0, 0], F = [0, 0, 0];
      for (let a = 0; a < dirs; a++) {
        for (let b = 0; b < dirs; b++) {
          // equal-area directions over the sphere
          const cosT = 1 - (2 * (a + 0.5)) / dirs, sinT = sqrt(max(0, 1 - cosT * cosT)), ph = (2 * PI * (b + 0.5)) / dirs;
          const { L, f } = msRay(air, lut, r, [sinT * Math.cos(ph), cosT, sinT * Math.sin(ph)], sun, steps);
          for (let k = 0; k < 3; k++) { L2[k] += L[k]; F[k] += f[k]; }
        }
      }
      const N = dirs * dirs;
      for (let k = 0; k < 3; k++) data[(j * n + i) * 3 + k] = L2[k] / N / (1 - min(0.999, F[k] / N));
    }
  }
  return { n, data };
}

export function march(air, { eye, view, sun, lut, ms, maxKm = Infinity, steps = 96 }) {
  let p = eye, r = len(p);
  let mu = dot(p, view) / r;
  const glow = [0, 0, 0], through = [1, 1, 1];
  if (r > air.top) {
    // enter the air from space, or miss it
    const b = dot(p, view), q = b * b - r * r + air.top * air.top;
    if (q <= 0 || b > 0) return { glow, through, hit: false };
    const t = -b - sqrt(q);
    p = [p[0] + view[0] * t, p[1] + view[1] * t, p[2] + view[2] * t];
    maxKm -= t;
    r = air.top;
    mu = dot(p, view) / r;
  }
  if (maxKm <= 0) return { glow, through, hit: false };
  const ground = hitsGround(air, r, mu);
  const D = min(maxKm, ground ? distanceToBottom(air, r, mu) : distanceToTop(air, r, mu));
  const nu = dot(view, sun), pr = phaseRayleigh(nu), pm = phaseMie(nu, air.g, air.phase);
  // denser steps near the eye, where the air is thick and a near thing's tint is decided
  let last = 0;
  for (let i = 0; i < steps; i++) {
    const s0 = (i / steps) ** 2, s1 = ((i + 1) / steps) ** 2;
    const t0 = s0 * D, t1 = s1 * D, dt = t1 - t0, t = t0 + 0.5 * dt;
    const q = [p[0] + view[0] * t, p[1] + view[1] * t, p[2] + view[2] * t], rq = len(q);
    const m = mediumAt(air, rq - air.bottom);
    const muS = dot(q, sun) / rq;
    const Ts = sunTransmittance(air, lut, rq, muS);
    const psi = ms ? readMultiScatter(ms, air, rq, muS) : [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const st = m.rayleigh[k] + m.mie[k] + m.mieAbsorb[k] + m.ozone[k];
      const S = (m.rayleigh[k] * pr + m.mie[k] * pm) * Ts[k] + (m.rayleigh[k] + m.mie[k]) * psi[k];
      const step = exp(-st * dt);
      glow[k] += through[k] * S * (st > 0 ? (1 - step) / st : dt);
      through[k] *= step;
    }
    last = t1;
  }
  return { glow, through, hit: ground && last >= D - 1e-9 && D < maxKm };
}

export const skyRadiance = (air, o) => march(air, o).glow;

export function aerial(air, { eye, view, sun, metres, lut, ms, steps = 64 }) {
  const { glow, through } = march(air, { eye, view, sun, lut, ms, maxKm: metres / 1000, steps });
  return { glow, through };
}

export function sunAtGround(air, lut, r, sun) {
  return sunTransmittance(air, lut, r, sun[1] / len(sun));
}

export function skyIrradiance(air, { eye, normal, sun, lut, ms, rings = 8, around = 16 }) {
  // cosine-weighted directions about the normal (Malley's method on a stratified disc)
  const n = normal, a = abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
  let u = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
  const lu = len(u); u = u.map((x) => x / lu);
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const E = [0, 0, 0];
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const rr = sqrt((i + 0.5) / rings), ph = (2 * PI * (j + 0.5)) / around;
      const x = rr * Math.cos(ph), y = rr * Math.sin(ph), z = sqrt(max(0, 1 - x * x - y * y));
      const d = [0, 1, 2].map((k) => u[k] * x + v[k] * y + n[k] * z);
      const L = march(air, { eye, view: d, sun, lut, ms, steps: 32 }).glow;
      for (let k = 0; k < 3; k++) E[k] += L[k];
    }
  }
  // E = ∫ L cos dω = π · mean of L over cosine-weighted directions
  return E.map((e) => (PI * e) / (rings * around));
}
