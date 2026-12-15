// What each of the site's levels asks of Astra's renderer on a hosted planet.
// Every level draws Ultra's picture (docs/health/RULES.md, "Every level is
// the same picture"): Low and Mid are made to run by the render resolution
// (the runtime's pixel ratio, which Astra draws at) and by Astra's own
// quality knob, which halves the sky's target in bright day and nothing
// else that is seen. It never goes under 0.4, where Astra drops its edge
// resolve: that would be another picture.
//
// The switches of Astra's lifted picture (its src/elevate.js, read from
// `globalThis.__ASTRA_ELEVATE__` as its modules load) are named here by
// level, every one off until it has been shown at that level against
// Astra's own page (scripts/astra-parity.mjs). Astra's main moves as its
// elevations merge; the parity line stays its pinned commit with all off.
//
//   LEVEL → { low, mid, high, ultra }: { quality, elevate }
//   levelOf(tier) → the row for a site tier (Mid's for one it does not know)

export const LEVEL = Object.freeze({
  low: Object.freeze({ quality: 0.5, elevate: Object.freeze([]) }),
  mid: Object.freeze({ quality: 0.7, elevate: Object.freeze([]) }),
  high: Object.freeze({ quality: 1, elevate: Object.freeze([]) }),
  ultra: Object.freeze({ quality: 1, elevate: Object.freeze([]) }),
});

export const levelOf = (tier) => LEVEL[tier] ?? LEVEL.mid;
