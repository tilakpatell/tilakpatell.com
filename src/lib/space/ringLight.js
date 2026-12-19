// How bright a planetary ring is, from where the sun and the eye are: the
// radiative transfer of a sheet of particles many deep (Chandrasekhar 1960;
// Cuzzi et al. 1984; Cuzzi, French and Dones 2002), single scattering with a
// little of the multiple scattering that lifts the dense rings. A lit face is
// bright where the ring is thick; the unlit face sees only the light that comes
// through, so its thin parts glow and its densest are near dark, as Cassini
// saw Saturn's B ring from below. Big icy particles throw light back towards
// the sun (a Lambert sphere's phase, with an opposition surge); grains near a
// wavelength across throw it forward, so dusty rings blaze with the sun
// behind them (Saturn's F, G and D rings in Cassini's backlit frames). Pure
// (no three.js), the same sums in JS and in GLSL.
//
// RING_LIGHT: { dustG (the dust's Henyey–Greenstein g), surge and surgeWidth
//   (radians: the opposition surge), multiple (the multiple-scattering share),
//   grazing (the least |μ| a slant is taken at), shine (the planet's albedo for
//   the light it throws onto its ring) }
// ringPhase(cosPhase, dust) → the phase, its mean over the sphere 1: cosPhase the
//   cosine of the phase angle (sun–ring–eye; 1 the sun behind the eye, −1 the
//   ring in front of the sun)
// ringReflect({ tau, albedo, dust, mu0, mu, cosPhase, lit }) → I/F: the
//   brightness over a white Lambert disc square to the sun (a Lambert surface of
//   albedo A is A·μ0); tau the normal optical depth, mu0 and mu the cosines of
//   the sun's and the eye's slants to the ring's normal (positive), lit whether
//   the eye is on the sun's side
// ringThroughSlant(tau, mu) → e^(−τ/|μ|): what passes a ray at that slant
// ringShine({ tau, albedo, at, radius, sunUp }) → I/F of the light the planet's
//   day side throws onto the ring at distance `at` from its centre (sunUp: the
//   cosine between the way to the sun and the way out from the planet there)
// RING_LIGHT_GLSL: ringPhase, ringReflect, ringThroughSlant, ringShine in GLSL

export const RING_LIGHT = Object.freeze({ dustG: 0.72, surge: 0.4, surgeWidth: 0.05, multiple: 0.35, grazing: 0.02, shine: 0.45 });

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

function hg(c, g) {
  const k = 1 + g * g - 2 * g * c;
  return (1 - g * g) / (k * Math.sqrt(k));
}

export function ringPhase(cosPhase, dust) {
  const c = Math.min(1, Math.max(-1, cosPhase));
  const a = Math.acos(c);
  // (a Lambert sphere's: 8/(3π)(sin α + (π − α) cos α), its mean 1)
  const big = (8 / (3 * Math.PI)) * (Math.sin(a) + (Math.PI - a) * c) * (1 + RING_LIGHT.surge * Math.exp(-a / RING_LIGHT.surgeWidth));
  // (the dust's scattering angle is the phase angle's supplement)
  return (1 - dust) * big + dust * hg(-c, RING_LIGHT.dustG);
}

export function ringThroughSlant(tau, mu) {
  return Math.exp(-tau / Math.max(Math.abs(mu), RING_LIGHT.grazing));
}

export function ringReflect({ tau, albedo, dust = 0, mu0, mu, cosPhase, lit }) {
  const m0 = Math.max(Math.abs(mu0), RING_LIGHT.grazing);
  const m = Math.max(Math.abs(mu), RING_LIGHT.grazing);
  const P = ringPhase(cosPhase, dust);
  const k = (albedo * P * m0) / 4;
  const t0 = Math.exp(-tau / m0);
  const t = Math.exp(-tau / m);
  let single;
  let multiple;
  if (lit) {
    single = (k / (m + m0)) * (1 - t * t0);
    // (light bounced more than once comes back out of a thick ring, isotropic)
    multiple = RING_LIGHT.multiple * albedo * albedo * m0 * (1 - t0) * (1 - t) * 0.5;
  } else {
    // (from below: light that went in at the top and was turned once on the way through)
    single = Math.abs(m - m0) < 1e-4 ? (k * tau / (m * m)) * t : (k / (m - m0)) * (t - t0);
    multiple = RING_LIGHT.multiple * albedo * albedo * m0 * (1 - t0) * t * 0.5;
  }
  return Math.max(0, single) + multiple;
}

export function ringShine({ tau, albedo, at, radius, sunUp }) {
  const day = 0.5 * (1 + sunUp);
  const solid = (radius / Math.max(at, radius)) ** 2;
  return RING_LIGHT.shine * albedo * 0.25 * day * solid * (1 - Math.exp(-tau));
}

export const RING_LIGHT_GLSL = /* glsl */ `
float ringHg(float c, float g) {
  float k = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (k * sqrt(k));
}
float ringPhase(float cosPhase, float dust) {
  float c = clamp(cosPhase, -1.0, 1.0);
  float a = acos(c);
  float big = 0.8488263632 * (sin(a) + (3.14159265 - a) * c) * (1.0 + ${f(RING_LIGHT.surge)} * exp(-a / ${f(RING_LIGHT.surgeWidth)}));
  return (1.0 - dust) * big + dust * ringHg(-c, ${f(RING_LIGHT.dustG)});
}
float ringThroughSlant(float tau, float mu) {
  return exp(-tau / max(abs(mu), ${f(RING_LIGHT.grazing)}));
}
float ringReflect(float tau, float albedo, float dust, float mu0, float mu, float cosPhase, bool lit) {
  float m0 = max(abs(mu0), ${f(RING_LIGHT.grazing)});
  float m = max(abs(mu), ${f(RING_LIGHT.grazing)});
  float k = albedo * ringPhase(cosPhase, dust) * m0 * 0.25;
  float t0 = exp(-tau / m0);
  float t = exp(-tau / m);
  float single;
  float multiple;
  if (lit) {
    single = k / (m + m0) * (1.0 - t * t0);
    multiple = ${f(RING_LIGHT.multiple)} * albedo * albedo * m0 * (1.0 - t0) * (1.0 - t) * 0.5;
  } else {
    single = abs(m - m0) < 1e-4 ? k * tau / (m * m) * t : k / (m - m0) * (t - t0);
    multiple = ${f(RING_LIGHT.multiple)} * albedo * albedo * m0 * (1.0 - t0) * t * 0.5;
  }
  return max(0.0, single) + multiple;
}
float ringShine(float tau, float albedo, float at, float radius, float sunUp) {
  float day = 0.5 * (1.0 + sunUp);
  float solid = radius / max(at, radius);
  return ${f(RING_LIGHT.shine)} * albedo * 0.25 * day * solid * solid * (1.0 - exp(-tau));
}
`;
