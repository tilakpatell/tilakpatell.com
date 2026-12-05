// The house bloom, Bruno Simon’s numbers from folio-2025: a threshold of 1,
// so only what is brighter than white glows (a lamp, an engine, a saber,
// each lifted over 1 with lib/stage3d’s hot()) and a lit white wall does
// not; a strength of a quarter, so the glow is a halo and not a fog. Every
// stage and every runtime post chain starts from it; a world that wants
// another says why in its look.js.
//
// And how three’s two blooms (UnrealBloomPass on the classic renderer,
// BloomNode on the node one: ./bloomPass.js and ./bloomNode.js) draw any
// world’s numbers, so a bloom is a halo round what is hot and never a haze
// over the frame. Three’s own drew both, measured on the site (the music
// courtyard’s lamps blown into white balls under an orange veil, Bree’s
// windows fogging the whole street, the galaxy’s battles lifted from black,
// galaxy/look.js; Albuquerque’s night, albuquerque/world/scene.js):
//
// - What glows is the light over the threshold, not the whole pixel. Three’s
//   bright pass passes a texel’s whole light once it is over the line, so a
//   sunlit wall just past it fed all of itself into the glow, as much as a
//   lamp. Here only the share over the line glows (glowShare), eased in over
//   a soft knee either side of it (KNEE of the threshold unless a look names
//   its knee, the share the galaxy’s and the universe map’s were tuned at),
//   so a thin light just at the line fades in rather than blinks.
// - What is very hot is held down softly (softPeak, at PEAK unless a look
//   names its peak: Albuquerque’s own clamp, by eye), so a lamp lifted far
//   over white halos instead of flaring into a disc.
// - The five mips fall away from the sharpest (falloff). Three mixes its
//   factors toward their mirror by the radius, so at the 0.4 to 0.6 the
//   worlds use they are flat, or lean to the widest: a blur a quarter of
//   the screen across weighed as much as the halo’s core. Here the radius
//   says how slowly they fall, and at 0.5 the curve is the one the galaxy
//   measured and Albuquerque tuned by eye ([1, 0.6, 0.3, 0.12, 0.04]).
//   Three’s pass takes it as each mip’s tint (mipTints), so its shaders and
//   its sizes stay its own.
//
//   BLOOM → { threshold, strength, radius }
//   bloomGroups(pass) → the panel’s groups (lib/debugPanel) for a bloom
//     pass or anything with the same three numbers (and a knee slider, the
//     threshold up to 3, for a soft-knee pass: one with a `knee`)
//   KNEE, PEAK; kneeOf(look), peakOf(look) → a look’s knee and peak
//   glowShare(l, threshold, knee) → the share of a pixel of luminance l that glows
//   softPeak(e, peak) → a glow of luminance e, held down under peak
//   FACTORS: three’s mip factors; falloff(radius) → five weights, the sharpest 1
//   mipTints(radius, weights = falloff(radius)) → the five tints that make
//     three’s lerped factors the weights

export const BLOOM = Object.freeze({ threshold: 1, strength: 0.25, radius: 0.4 });

const slider = (pass, key, max) => ({ key, type: 'range', min: 0, max, step: 0.01, get: () => pass[key], set: (v) => (pass[key] = v) });

export const bloomGroups = (pass) => {
  const soft = typeof pass.knee === 'number';
  // (strength up to 1.5, or twice what it's at: the universe map's chain starts past 1.5)
  const items = [slider(pass, 'threshold', soft ? 3 : 2), ...(soft ? [slider(pass, 'knee', 1)] : []), slider(pass, 'strength', Math.max(1.5, (pass.strength ?? 0) * 2)), slider(pass, 'radius', 1)];
  return [{ name: 'bloom', items }];
};

export const KNEE = 1 / 3;
export const PEAK = 4;
export const kneeOf = ({ threshold = BLOOM.threshold, knee } = {}) => (typeof knee === 'number' ? knee : threshold * KNEE);
export const peakOf = ({ peak } = {}) => (typeof peak === 'number' ? peak : PEAK);

export function glowShare(l, threshold, knee) {
  const k = Math.max(knee, 1e-4);
  const soft = Math.min(Math.max(l - threshold + k, 0), 2 * k);
  return Math.max((soft * soft) / (4 * k), l - threshold) / Math.max(l, 1e-4);
}

export const softPeak = (e, peak) => e / (1 + e / peak);

export const FACTORS = Object.freeze([1, 0.8, 0.6, 0.4, 0.2]);

// (each mip’s weight by its step from the sharpest, i, as e^(−a·i^1.4): a
// tail that drops faster than it starts, as both tuned curves do)
export function falloff(radius = BLOOM.radius) {
  const a = 0.8 - 0.6 * Math.min(1, Math.max(0, radius));
  return FACTORS.map((_, i) => Math.exp(-a * i ** 1.4));
}

// (three’s lerped factor is mix(f, 1.2 − f, radius), above 0 for any radius
// from 0 to 1, so the tint is always a number)
export const mipTints = (radius = BLOOM.radius, weights = falloff(radius)) => {
  const r = Math.min(1, Math.max(0, radius));
  return FACTORS.map((f, i) => weights[i] / (f + (1.2 - 2 * f) * r));
};
