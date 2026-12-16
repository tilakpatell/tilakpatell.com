// How near a real-time path must come to the reference to be right, and how
// much a measure moves from run to run on its own. The light bench's gate
// (scripts/light/gate.mjs) reads both. Pure.
//
// offBy(ratio) → how far a ratio is from 1, in the same measure either way (|log2|: twice and half are both 1)
// TARGET: the distance from the reference past which a path is not yet right
//   energy, lit, shade: offBy of the light's ratio. A third of a stop (0.33) is where a person comparing two
//     pictures side by side first tells them apart, the step a camera's exposure moves by; the shade is held
//     looser (half a stop) as it is the darkest third, where the film's toe compresses most
//   error: the mean absolute error of the worst channel, a share of the subject's light: a fifth, which a
//     path's anti-aliasing and the reference's noise at 64 samples stay well under on the spheres
//   furnace: how far white metal under white sky may be from white: 5 % (three's own multiple-scattering
//     estimate is within 3 % of it, Fdez-Agüera 2019)
//   highlight: the glint's centre within a tenth of the sphere's radius; lobe: its width within a third of a
//     stop's worth of ratio
//   shadowDark: the umbra within 0.05 of the reference's share of full light; penumbra: its width within a
//     stop (a shadow map's filter is texels wide, the disc's edge sub-millimetre: a stop is what a 4,096 map
//     can hold at a hull's scale)
//   glint: all the light of a ball of a named material, polished or worn, within a third of a stop of the
//     reference's on the worst of them; peak: its brightest patch within half a stop (the disc caps a polished
//     glint, physics.js's glintPeak; a point light's has no cap)
//   edgeWidth: a shadow's soft edge, seen close, within half a stop of the width the star's disc gives it;
//     edgeShift: its half-way line within half that width of the reference's (a bias pulls a shadow off its
//     caster). NO_EDGE: what both read where a path draws no edge at all
//   stray: light where the reference has none, a share of a white face in full sun: two hundredths (judged:
//     a hundredth is where the reference's own dark is drawn, and a film's toe hides less than that)
//   cast: a ship's shadow on a plate, one less the overlap with the reference's: 0.15 (a soft edge and a
//     texel's bias move the outline by that much); castDark: the light in it within 0.05 of the reference's
//   agree: two paths drawing the same ship under the same light, a third of a stop apart at most
// NOISE: how much each measure moves between two runs of the same commit in software GL, so a gate on a
//   baseline does not fail on it (measured over three runs, 2026-12-16; twice the largest swing seen)

export const offBy = (ratio) => (ratio > 0 && Number.isFinite(ratio) ? Math.abs(Math.log2(ratio)) : Infinity);

export const TARGET = Object.freeze({ energy: 0.33, lit: 0.33, shade: 0.5, error: 0.2, furnace: 0.05, highlight: 0.1, lobe: 0.33, shadowDark: 0.05, penumbra: 1, agree: 0.33, glint: 0.33, peak: 0.5, edgeWidth: 0.5, edgeShift: 0.5, stray: 0.02, cast: 0.15, castDark: 0.05 });

export const NO_EDGE = 8;

export const NOISE = Object.freeze({ energy: 0.03, lit: 0.03, shade: 0.06, error: 0.02, furnace: 0.01, highlight: 0.05, lobe: 0.1, shadowDark: 0.02, penumbra: 0.15, agree: 0.03, glint: 0.03, peak: 0.1, edgeWidth: 0.1, edgeShift: 0.1, stray: 0.005, cast: 0.03, castDark: 0.02 });
