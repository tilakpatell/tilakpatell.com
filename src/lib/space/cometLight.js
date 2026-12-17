// How bright a comet's coma and dust are, from where the star and the eye are.
// A coma is gas and dust flowing out from the nucleus at a steady speed, so its
// density falls as 1/r²; the light a ray gathers is that density summed along
// it, which has an exact sum for any stretch of the ray (so it is as right from
// inside the coma as from afar: no billboard). Its brightness seen from afar
// falls as 1/ρ from the nucleus, as every comet photographed does. The dust
// throws light forward (Henyey–Greenstein, with a little back towards the star:
// the comet dust phase function of Schleicher and Marcus), so a comet between
// you and its star blazes. Pure (no three.js), the same sums in JS and in GLSL.
//
// COMET_LIGHT: { core (the coma's softened middle, of its radius), forward and
//   back (the two lobes' g), backShare, gasHue, dustHue and ionHue (linear RGB,
//   before the star's colour: C2's green, the dust's sunlight a little
//   reddened, CO+'s blue) }
// comaColumn(b, t0, t1, core) → ∫ dt / (t² + b² + core²) from t0 to t1: the
//   column through a 1/r² coma along a ray passing b from its middle, t the
//   distance along the ray from the point nearest the middle (negative before it)
// comaSeen(b, core) → the whole column, −∞ to ∞: π / √(b² + core²)
// dustPhase(cosPhase) → the dust's phase, its mean over the sphere 1: cosPhase
//   the cosine of the phase angle (sun–comet–eye; −1 the comet in front of the sun)
// COMET_LIGHT_GLSL: comaColumn, dustPhase in GLSL

export const COMET_LIGHT = Object.freeze({
  core: 0.02,
  forward: 0.65,
  back: -0.3,
  backShare: 0.08,
  gasHue: Object.freeze([0.35, 1.0, 0.45]),
  dustHue: Object.freeze([1.0, 0.93, 0.8]),
  ionHue: Object.freeze([0.22, 0.42, 1.0]),
});

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

export function comaColumn(b, t0, t1, core = COMET_LIGHT.core) {
  const s = Math.sqrt(b * b + core * core);
  return (Math.atan(t1 / s) - Math.atan(t0 / s)) / s;
}

export function comaSeen(b, core = COMET_LIGHT.core) {
  return Math.PI / Math.sqrt(b * b + core * core);
}

function hg(c, g) {
  const k = 1 + g * g - 2 * g * c;
  return (1 - g * g) / (k * Math.sqrt(k));
}

export function dustPhase(cosPhase) {
  // (the scattering angle is the phase angle's supplement: forward is the comet before the sun)
  const c = -Math.min(1, Math.max(-1, cosPhase));
  return (1 - COMET_LIGHT.backShare) * hg(c, COMET_LIGHT.forward) + COMET_LIGHT.backShare * hg(c, COMET_LIGHT.back);
}

export const COMET_LIGHT_GLSL = /* glsl */ `
float comaColumn(float b, float t0, float t1, float core) {
  float s = sqrt(b * b + core * core);
  return (atan(t1 / s) - atan(t0 / s)) / s;
}
float cometHg(float c, float g) {
  float k = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (k * sqrt(k));
}
float dustPhase(float cosPhase) {
  float c = -clamp(cosPhase, -1.0, 1.0);
  return ${f(1 - COMET_LIGHT.backShare)} * cometHg(c, ${f(COMET_LIGHT.forward)}) + ${f(COMET_LIGHT.backShare)} * cometHg(c, ${f(COMET_LIGHT.back)});
}
`;
