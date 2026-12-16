// What each of the site's levels asks of Astra's renderer on a hosted planet.
// Every level draws Ultra's picture (docs/health/RULES.md, "Every level is
// the same picture"): Low and Mid are made to run by the render resolution
// (the runtime's pixel ratio, which Astra draws at) and by Astra's own
// quality knob, which halves the sky's target in bright day and nothing
// else that is seen. It never goes under 0.4, where Astra drops its edge
// resolve: that would be another picture.
//
// The switches of Astra's lifted picture (its src/elevate.js, read from
// `globalThis.__ASTRA_ELEVATE__` as its first module loads, which is why the
// list itself is set by src/lib/space/astraSwitches.js, before any
// import of Astra's) are named here by level. Every level names the same ones: a switch is part of the picture,
// and a level that cannot afford one is given fewer steps of it inside
// Astra, never the picture without it. A switch that moves the ground
// (elevate.js's TERRAIN_ELEVATIONS) must be on at every level or none, or
// two visitors would stand on different ground.
//
// `plants` (2026-12-15, the owner's ruling that features land before their
// desktop pictures): trees at their kind's true height, the far cards with
// them, the sward, and shade that keeps the sky's light. It is what clears
// the photoreal judge's tree-scale and black-foliage faults. Its cost in
// draws is counted in docs/superpowers/landed/orbit-planets/; its frame
// time is the desktop run's to say.
//
// `sea-optics` (2026-12-15, on the owner's instruction, through the
// orchestrator, that Astra replaces every generated planet and the parity
// gate yields to that): the sea reflects its own air, a warm horizon at dusk,
// and clear-to-green water over its bed by depth (src/astra/ocean.js). It
// changes no height, so it is not a ground switch.
//
//   LEVEL → { low, mid, high, ultra }: { quality, elevate }
//   levelOf(tier) → the row for a site tier (Mid's for one it does not know)

//
// `air` and `clouds` (2026-12-15, on the owner's word through the
// orchestrator): the air's scattering tables, so dust, rain and humid haze
// are aerosol the ground is seen through and never a flat blend over it; and
// the cloud march in its own pass, with cumulus that have a body, a deck
// white on top and grey beneath (src/astra/cloudlight.js), cloud shadows on
// the ground and what falls as a lit volume (src/astra/precip.js). They
// change no height. Cost, counted from the code: about 115 density
// evaluations a pixel a frame in cloud at Ultra against the baseline's 135;
// the sun taps fall with Astra's quality (3 on Low), and a device without
// half-float targets keeps the baseline march (src/astra/cloudgate.js).
//
// `weather` (2026-12-16, the owner's "the weather needs realism and snow and particle effects"): snow
// lying on the ground drifts and blows in the wind from 5 m/s, falling or not (src/astra/weather.js's
// saltation, white). No height moves. Cost: the weather pass's own particles, drawn now on a cold
// windy world too; none where the wind is calm or no snow lies.
import { ELEVATE } from '../../../../lib/space/astraSwitches.js';

export const LEVEL = Object.freeze({
  low: Object.freeze({ quality: 0.5, elevate: ELEVATE }),
  mid: Object.freeze({ quality: 0.7, elevate: ELEVATE }),
  high: Object.freeze({ quality: 1, elevate: ELEVATE }),
  ultra: Object.freeze({ quality: 1, elevate: ELEVATE }),
});

export const levelOf = (tier) => LEVEL[tier] ?? LEVEL.mid;
