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
//   agree: two paths drawing the same ship under the same light, a third of a stop apart at most
// NOISE: how much each measure moves between two runs of the same commit in software GL, so a gate on a
//   baseline does not fail on it (measured over three runs, 2026-12-16; twice the largest swing seen)

export const offBy = (ratio) => (ratio > 0 && Number.isFinite(ratio) ? Math.abs(Math.log2(ratio)) : Infinity);

export const TARGET = Object.freeze({ energy: 0.33, lit: 0.33, shade: 0.5, error: 0.2, furnace: 0.05, highlight: 0.1, lobe: 0.33, shadowDark: 0.05, penumbra: 1, agree: 0.33 });

export const NOISE = Object.freeze({ energy: 0.03, lit: 0.03, shade: 0.06, error: 0.02, furnace: 0.01, highlight: 0.05, lobe: 0.1, shadowDark: 0.02, penumbra: 0.15, agree: 0.03 });
