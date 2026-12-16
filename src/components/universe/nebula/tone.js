// The nebulae's look, its numbers in one place (./index.js's clouds,
// ./fog.js's layers). Tuned against the before shots: the old puffs glowed
// at 0.13 to 0.36 of their colour, but over the whole Veil at its true
// size that read faint beside the old landmark, so 0.6 (2026-11-14 shots), well
// under the bloom's threshold (the universe's look.js, 1.7).

// how bright the gas glows, its colour at full strength times this
export const EMIT = 0.6;
// how quickly a cloud hides what's behind it, per radius of gas
export const ABSORB = 1.4;
// the far painting's light against its colours at full strength (the
// atlas it was took them as they were, a little under these)
export const PAINT_LIGHT = 0.65;

// What the eye or a camera exposed for a sunlit ship makes of the gas, laid over the light the clouds are drawn with
// (./shaders.js's nebNatural, on the march, the painting and their mix alike; the clouds and their colours are the
// owner's and stay as they are). The owner, 2026-12-15: "nebulae are beautiful but make it more natural": not a
// saturated cloud painted over the sky, but gas lit by its own stars, dim enough that the stars show through.
// `light` is the share of its light a cloud keeps (main's far-rim view: a cloud's brightest 80 of 255, its middle 20,
// both over the stars round it) and `sat` the share of its colour about its luminance (its mean saturation 0.31 on
// main, a painted pink; real emission and reflection nebulae photograph at low saturation unless stretched).
export const NATURAL = Object.freeze({ light: 0.55, sat: 0.6 });
