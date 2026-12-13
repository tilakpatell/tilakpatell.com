// How light scatters in a planet’s air, as plain numbers: Rayleigh’s phase
// and Mie’s (Cornette–Shanks), each through its own scale height, the sun’s
// light thinned by the air it comes through on its way in, so a lit limb is
// thin and in its air’s colour, a terminator warms toward its sunset colour
// and a sun behind the planet lights a ring of forward glow round it. The
// GLSL march (atmosphere.js’s ATMO with SCATTER defined) and its node twin
// (atmosphereNodes.js, `scatter: true`) read their constants from here, and
// `scatterAlong` is the same march in JS, for the tests and the proofs
// (proofs/Proofs/AirScatter.lean). No three.js: both renderers’ files import it.
//
// Each air keeps its own colour: Rayleigh’s scattering is the air’s colour,
// normalised and raised to TINT_POW (a pale blue deepens toward Earth’s 1 : 2.3 : 5.7),
// and what thins the sun on its way in leaves the air’s sunset colour, so a
// world drawn with an orange dusk gets one. Not in absolute units: tuned to
// the shell’s old brightness, in radii of the planet.
//
// The sun’s path through the air above a point is its local airmass, not a
// second march: m(μ) = 2 / (μ + √(μ² + 4g²)), one air overhead, 1/g at the
// horizon (Chapman’s grazing column, g = √(2H/π) in radii) and longer below
// it, where the planet’s own shadow takes over. So a step costs a few more
// sums than the old march’s and no more steps.
//
//   SCATTER_K, TINT_POW, MIE_K, MIE_H, MIE_G, EXT_FLOOR, EXPOSURE, SHADOW: the constants
//   airmass(mu, g), grazingOf(top, falloff) → g
//   rayleighPhase(mu), miePhase(mu, g): each averaging 1 over the sphere
//   scatterOf(air) → { rayleigh, extinction, mie, H, g, gM } (linear [r, g, b])
//   sunThrough(s, mu) → [r, g, b]: the sun at the ground, `mu` its height’s sine
//   scatterAlong(air, { ro, rd, tMax, suns, steps }) → { light, trans }

// Rayleigh’s scattering per unit of density, per radius, at full colour
export const SCATTER_K = 5;
// how far the air’s colour is deepened (its normalised colour to this power)
export const TINT_POW = 1.6;
// Mie’s, per unit of the air’s glow (grey: haze has no colour)
export const MIE_K = 1.4;
// Mie’s scale height, a share of Rayleigh’s (haze sits low)
export const MIE_H = 3;
// Mie’s forward lean (Earth’s haze, about 0.76)
export const MIE_G = 0.76;
// how much of the sun’s red is thinned, against its blue, on its way in
export const EXT_FLOOR = 0.15;
// the scattered light’s scale, against the old shell’s
export const EXPOSURE = 0.8;
// the planet’s shadow on its air: soft over the last 1.5 % of the radius (d², 0.97 to 1)
export const SHADOW = [0.97, 1.0];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const airmass = (mu, g) => 2 / (mu + Math.sqrt(mu * mu + 4 * g * g));
export const grazingOf = (top, falloff) => Math.sqrt((2 * ((top - 1) / falloff)) / Math.PI);
export const rayleighPhase = (mu) => 0.75 * (1 + mu * mu);
export const miePhase = (mu, g) => (1.5 * (1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5);

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearOf = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
};
const normed = (c) => {
  const m = Math.max(c[0], c[1], c[2], 1e-4);
  return c.map((v) => v / m);
};

const DEFAULTS = { top: 1.06, falloff: 3.5, density: 2, glow: 0.8, sunset: '#ffa070' };

export function scatterOf(air = {}) {
  const a = { ...DEFAULTS, ...air };
  const tint = normed(linearOf(a.colour ?? '#8fc1ff'));
  const dusk = normed(linearOf(a.sunset));
  const strength = a.density * SCATTER_K;
  const H = (a.top - 1) / a.falloff;
  return {
    rayleigh: tint.map((t) => t ** TINT_POW * strength),
    extinction: dusk.map((s) => strength * (EXT_FLOOR + (1 - EXT_FLOOR) * (1 - s))),
    mie: a.glow * MIE_K,
    top: a.top,
    falloff: a.falloff,
    H,
    g: grazingOf(a.top, a.falloff),
    gM: grazingOf(1 + (a.top - 1) / MIE_H, a.falloff),
  };
}

// the sun’s light at the ground, the sun `mu` up (its height’s sine): the
// air above, one column of each scale height, times the airmass
export function sunThrough(s, mu) {
  const mR = airmass(mu, s.g) * s.H;
  const mM = airmass(mu, s.gM) * (s.H / MIE_H);
  return s.extinction.map((e) => Math.exp(-(e * mR + 1.1 * s.mie * mM)));
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function scatterAlong(air, { ro, rd, tMax = 1e4, suns = [], steps = 8 }) {
  const s = scatterOf(air);
  const Ra = s.top;
  const b = dot(ro, rd);
  const c = dot(ro, ro) - Ra * Ra;
  const disc = b * b - c;
  if (disc <= 0) return { light: [0, 0, 0], trans: 1 };
  const sq = Math.sqrt(disc);
  const t0 = Math.max(0, -b - sq);
  const t1 = Math.min(tMax, -b + sq);
  if (t1 <= t0) return { light: [0, 0, 0], trans: 1 };
  const dt = (t1 - t0) / steps;
  const sum = [0, 0, 0];
  let odR = 0;
  let odM = 0;
  for (let i = 0; i < steps; i++) {
    const p = ro.map((o, k) => o + rd[k] * (t0 + dt * (i + 0.5)));
    const l = Math.hypot(...p);
    const h = Math.max(l - 1, 0) / (Ra - 1);
    const fade = 1 - smooth(0.85, 1, h);
    const rhoR = Math.exp(-h * s.falloff) * fade;
    const rhoM = Math.exp(-h * s.falloff * MIE_H) * fade;
    odR += rhoR * dt * 0.5;
    odM += rhoM * dt * 0.5;
    for (const sun of suns) {
      const mu = dot(rd, sun.dir);
      const up = dot(p, sun.dir) / l;
      const ps = dot(p, sun.dir);
      const lit = ps < 0 ? smooth(SHADOW[0], SHADOW[1], l * l - ps * ps) : 1;
      const sR = rhoR * s.H * airmass(up, s.g);
      const sM = rhoM * (s.H / MIE_H) * airmass(up, s.gM);
      const pR = rayleighPhase(mu);
      const pM = miePhase(mu, MIE_G);
      for (let k = 0; k < 3; k++) {
        const T = Math.exp(-(s.extinction[k] * (odR + sR) + 1.1 * s.mie * (odM + sM)));
        sum[k] += sun.colour[k] * lit * T * (s.rayleigh[k] * rhoR * pR + s.mie * rhoM * pM);
      }
    }
    odR += rhoR * dt * 0.5;
    odM += rhoM * dt * 0.5;
  }
  const meanExt = (s.extinction[0] + s.extinction[1] + s.extinction[2]) / 3;
  return { light: sum.map((v) => v * dt * EXPOSURE), trans: Math.exp(-(meanExt * odR + 1.1 * s.mie * odM)) };
}
