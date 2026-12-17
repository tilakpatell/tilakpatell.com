// Light from the world round a ship in space, as nine spherical-harmonic
// coefficients a channel: what three's LightProbe takes (radiance SH in
// three's order and basis, SphericalHarmonics3.getBasisAt), turned to
// irradiance in its shader (shGetIrradianceAt). Pure: arrays in, arrays out,
// no three, so the map's light (components/universe/spaceLight.js) and its
// tests share it. The design: docs/superpowers/specs/2026-12-11-space-light-design.md (A).
//
// An SH here is [[r, g, b] × 9].
//
//   shBasis(x, y, z, out?)            the nine basis values toward a unit direction
//   shZero(), shAdd(a, b, k), shScale(sh, k[3])
//   shIrradiance(sh, x, y, z)         [r, g, b] on a face turned that way, as three's shader has it
//   shMean(sh)                        the irradiance averaged over every way a face can turn (the DC's)
//   projectSky(px, w, h)              a sky picture (RGBA bytes, sRGB, a sphere's UVs upright) as SH
//   planetSH({ toCentre, R, sun, albedo, E })   a lit world's light at a point: the cap of it seen from there
//   shDominant(sh)                    the light as one way and one irradiance ({ dir, E }), null for light from all round
//   planetShine(worlds)               a capital ship's planet-shine at its own place: the worlds near it, as one way
//   shWindow(sh, k?)                 bands 1 and 2 softened, so light mostly from one side never rings below black
//   rotateY(sh, angle)                the light turned about +y (the map's yaw), exactly
//   levelTo(sh, mean)                 scaled per channel so its mean irradiance is `mean`

import { toLinear } from '../../colour';

export const SH_C = [0.282095, 0.488603, 1.092548, 0.315392, 0.546274];
// (three's irradiance constants: the cosine lobe's convolution, π·A_l·Y_l folded in)
const IRR = [0.886227, 1.023328, 0.858086, 0.743125, 0.247708, 0.429043];

export function shBasis(x, y, z, out = new Float64Array(9)) {
  out[0] = SH_C[0];
  out[1] = SH_C[1] * y;
  out[2] = SH_C[1] * z;
  out[3] = SH_C[1] * x;
  out[4] = SH_C[2] * x * y;
  out[5] = SH_C[2] * y * z;
  out[6] = SH_C[3] * (3 * z * z - 1);
  out[7] = SH_C[2] * x * z;
  out[8] = SH_C[4] * (x * x - y * y);
  return out;
}

export const shZero = () => Array.from({ length: 9 }, () => [0, 0, 0]);

export function shAdd(a, b, k = 1) {
  for (let i = 0; i < 9; i++) for (let c = 0; c < 3; c++) a[i][c] += k * b[i][c];
  return a;
}

export function shScale(sh, k) {
  for (let i = 0; i < 9; i++) for (let c = 0; c < 3; c++) sh[i][c] *= k[c];
  return sh;
}

export function shIrradiance(sh, x, y, z) {
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++)
    out[c] =
      sh[0][c] * IRR[0] +
      IRR[1] * (sh[1][c] * y + sh[2][c] * z + sh[3][c] * x) +
      IRR[2] * (sh[4][c] * x * y + sh[5][c] * y * z + sh[7][c] * x * z) +
      sh[6][c] * (IRR[3] * z * z - IRR[4]) +
      sh[8][c] * IRR[5] * (x * x - y * y);
  return out;
}

// (bands 1 and 2 average to nothing over the sphere, z² to a third, and
// 0.743125 / 3 is 0.247708: only the DC is left)
export const shMean = (sh) => [sh[0][0] * IRR[0], sh[0][1] * IRR[0], sh[0][2] * IRR[0]];

const LIN = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));

// A sky picture, as a sphere wears it (three's SphereGeometry: u round from
// −x toward +z, v from the top), each texel by the solid angle it covers.
// `px` RGBA bytes, rows from the top.
export function projectSky(px, w, h) {
  const sh = shZero();
  const b = new Float64Array(9);
  for (let j = 0; j < h; j++) {
    const theta = ((j + 0.5) / h) * Math.PI;
    const st = Math.sin(theta);
    const dA = ((2 * Math.PI) / w) * (Math.PI / h) * st;
    const y = Math.cos(theta);
    for (let i = 0; i < w; i++) {
      const phi = ((i + 0.5) / w) * 2 * Math.PI;
      shBasis(-Math.cos(phi) * st, y, Math.sin(phi) * st, b);
      const k = (j * w + i) * 4;
      const r = LIN[px[k]] * dA;
      const g = LIN[px[k + 1]] * dA;
      const bl = LIN[px[k + 2]] * dA;
      for (let n = 0; n < 9; n++) {
        sh[n][0] += r * b[n];
        sh[n][1] += g * b[n];
        sh[n][2] += bl * b[n];
      }
    }
  }
  return sh;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// What a world gives back seen whole, from the colour it is drawn in on a
// page (its palette: Earth's page blue is 0.03, 0.22, 0.64 in linear light,
// a blue no planet is). A world seen whole is its ground under air, cloud
// and haze, which whiten it: Earth's disc is a pale blue-white. So the shine
// keeps the palette's lightness (never brighter than it was) and `keep` of
// its colour; a ship's shade beside a blue world is a cool grey, not navy.
//   discAlbedo([r, g, b] linear, keep = SHINE.keep) → [r, g, b] linear
export const SHINE = Object.freeze({ keep: 0.2 });
export function discAlbedo(c, keep = SHINE.keep) {
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((v) => Math.max(0, l + (v - l) * keep));
}

// A lit world's light at a point, as SH: the cap of it seen from there,
// sampled evenly in solid angle (rings × spokes); each ray's spot on the
// ground Lambertian under its star, albedo · E · cos / π. Exact as the
// samples grow, at any distance, crescent and terminator included.
// `toCentre` from the point to the world's centre, `R` its radius (the same
// units), `sun` the unit way toward its star, `albedo` and `E` (the star's
// irradiance there) linear RGB. Inside the world: nothing.
export function planetSH({ toCentre, R, sun, albedo, E, rings = 8, spokes = 16, into = shZero() }) {
  const d = Math.hypot(toCentre[0], toCentre[1], toCentre[2]);
  if (!(d > R) || !(R > 0)) return into;
  const w = [toCentre[0] / d, toCentre[1] / d, toCentre[2] / d];
  const cosT = Math.sqrt(1 - (R / d) ** 2);
  const u = unit(cross(Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], w));
  const v = cross(w, u);
  const each = (2 * Math.PI * (1 - cosT)) / (rings * spokes);
  const b = new Float64Array(9);
  const k = [albedo[0] * E[0] * each, albedo[1] * E[1] * each, albedo[2] * E[2] * each];
  for (let i = 0; i < rings; i++) {
    const cz = 1 - ((i + 0.5) / rings) * (1 - cosT);
    const sz = Math.sqrt(Math.max(0, 1 - cz * cz));
    // (the near side of the sphere along this ray)
    const t = d * cz - Math.sqrt(Math.max(0, R * R - d * d * (1 - cz * cz)));
    for (let j = 0; j < spokes; j++) {
      const ph = ((j + (i % 2) * 0.5) / spokes) * 2 * Math.PI;
      const cp = Math.cos(ph) * sz;
      const sp = Math.sin(ph) * sz;
      const x = u[0] * cp + v[0] * sp + w[0] * cz;
      const y = u[1] * cp + v[1] * sp + w[1] * cz;
      const z = u[2] * cp + v[2] * sp + w[2] * cz;
      const lit = ((x * t - toCentre[0]) * sun[0] + (y * t - toCentre[1]) * sun[1] + (z * t - toCentre[2]) * sun[2]) / R / Math.PI;
      if (lit <= 0) continue;
      shBasis(x, y, z, b);
      for (let m = 0; m < 9; m++) {
        into[m][0] += k[0] * lit * b[m];
        into[m][1] += k[1] * lit * b[m];
        into[m][2] += k[2] * lit * b[m];
      }
    }
  }
  return into;
}

// The light in an SH as one way and one irradiance: the way its band 1 leans (by luma), and what a face turned that way
// takes (shIrradiance there, per channel). For a light that comes from one side (a world's lit face seen from a ship),
// it is that light as a directional term, matching the probe's numbers at the point it was made for; null when
// band 1 is flat (light from all round, or none).
//   shDominant(sh) → { dir: [x, y, z] unit, E: [r, g, b] } | null
export function shDominant(sh) {
  const l = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const x = l(sh[3]);
  const y = l(sh[1]);
  const z = l(sh[2]);
  const n = Math.hypot(x, y, z);
  if (!(n > 1e-9)) return null;
  const dir = [x / n, y / n, z / n];
  const E = shIrradiance(sh, dir[0], dir[1], dir[2]).map((v) => Math.max(0, v));
  return { dir, E };
}

// A capital ship's planet-shine at its own place: the worlds near it (planetSH's arguments, each seen from the
// ship's own centre, not the flown ship's), summed and taken as one way and one irradiance (shDominant). The probe
// is worked out at the flown ship, so a capital far from it took the flown ship's shine: beside Earth it looked as
// in open space (the owner's RTX 5090, 2026-12-16). null with no lit world in reach.
//   planetShine(worlds) → { dir, E } | null
export function planetShine(worlds = []) {
  if (!worlds.length) return null;
  const sh = shZero();
  for (const w of worlds) shAdd(sh, planetSH(w));
  return shDominant(sh);
}

// A window on the bands: light from one side rings negative opposite it in
// nine coefficients. From one way only, a face γ from it takes
// 1/4 + (w₁/2)·cos γ + (5w₂/32)(3cos²γ − 1) of it (bands 0, 1, 2), a
// quadratic in cos γ that stays at or above zero while
// w₁² ≤ (15w₂/2)(1/4 − 5w₂/32); its room is widest at w₂ = 0.8 (w₁ up to
// 0.866), so 0.85 and 0.8, the least softening that holds. Any sky is a sum
// of such lights, each kept above black, so every face is
// (proofs/Proofs/SpaceLight.lean).
export const WINDOW = [1, 0.85, 0.8];
export function shWindow(sh, k = WINDOW) {
  for (let i = 0; i < 9; i++) {
    const band = i === 0 ? 0 : i < 4 ? 1 : 2;
    for (let c = 0; c < 3; c++) sh[i][c] *= k[band];
  }
  return sh;
}

// The light turned about +y by `angle` (a direction d goes to Ry(angle)·d),
// exactly: projected again from a quadrature that integrates every product
// of two band-2 functions without error (Gauss–Legendre in z, 4 nodes, ×
// 8 even steps round). 32 evaluations, no trigonometry of the bands.
const GL = [
  [-0.861136, 0.347855],
  [-0.339981, 0.652145],
  [0.339981, 0.652145],
  [0.861136, 0.347855],
];
const ROUND = 8;
const NODES = [];
for (const [z, wz] of GL)
  for (let i = 0; i < ROUND; i++) {
    const a = ((i + 0.5) / ROUND) * 2 * Math.PI;
    const s = Math.sqrt(1 - z * z);
    // (y is the pole: the quadrature's z is the scene's y)
    NODES.push({ x: s * Math.cos(a), y: z, z: s * Math.sin(a), w: (wz * 2 * Math.PI) / ROUND });
  }
export function rotateY(sh, angle) {
  if (!angle) return sh.map((row) => row.slice());
  const out = shZero();
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const b = new Float64Array(9);
  const v = new Float64Array(9);
  for (const n of NODES) {
    // the light toward n now is what was toward Ry(−angle)·n
    shBasis(c * n.x - s * n.z, n.y, s * n.x + c * n.z, v);
    shBasis(n.x, n.y, n.z, b);
    for (let ch = 0; ch < 3; ch++) {
      let f = 0;
      for (let i = 0; i < 9; i++) f += sh[i][ch] * v[i];
      for (let i = 0; i < 9; i++) out[i][ch] += f * b[i] * n.w;
    }
  }
  return out;
}

// Scaled per channel so its mean irradiance (shMean) is `mean`: the sky's
// shape at the map's own ambient level. A channel with no light takes the
// level as a constant.
export function levelTo(sh, mean) {
  const now = shMean(sh);
  for (let c = 0; c < 3; c++) {
    if (now[c] > 1e-9) for (let i = 0; i < 9; i++) sh[i][c] *= mean[c] / now[c];
    else {
      for (let i = 1; i < 9; i++) sh[i][c] = 0;
      sh[0][c] = mean[c] / IRR[0];
    }
  }
  return sh;
}
