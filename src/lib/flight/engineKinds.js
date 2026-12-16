// What each kind of engine does, before how it looks: the one table the
// shared engine system reads (the glow in a nozzle, its light on the hull,
// its plume where it has one, the shimmer and what it does to the ground).
// The owner, 2026-12-15: “The exhaust and flames of the ships, made ultra
// photorealistic … not cartoony”; “the star destroyer exhaust is just wrong,
// it's not like a massive flame”; “a star destroyer does not have a tail”.
// Pure, tested. The page: docs/architecture/engines.md; which ship has
// which, measured: docs/superpowers/evidence/engines/.
//
// Four kinds. A ship has the one its own model shows (exhaustSpec.js's
// SHIPS gives each ship its drive; KIND_OF takes a drive to its kind):
//   ion     ion and sublight drives, the capital ships' and most fighters':
//           no flame. A glow deep in the nozzle, hottest at the throat,
//           falling to the rim, a darker lip. In vacuum a faint short
//           ionised haze at the mouth at most, and nothing behind it. In
//           air a heat shimmer behind the nozzles and a faint glow in the haze.
//   rocket  chemical and thermal rockets and afterburners, only where a
//           craft's own model has them: a plume. In vacuum it is short at
//           the core, wide and nearly transparent; in air it is tight, with
//           shock diamonds at high thrust, its colour its gas's temperature
//           (a blackbody's), turbulent, with lit smoke where it fits.
//   jet     atmospheric jets and repulsors: no plume to speak of; heat
//           shimmer, dust off the ground under it at low altitude, down-wash
//           on water and sand.
//   plasma  Rick's portal-fluid drives (the cruiser's cans, the saucers'):
//           the show's art style on real light. A plume in its fuel's colour.
//
// Every kind: brightness and size follow thrust (LEVELS: idle dull, cruise
// steady, boost brightest), the ramps are smooth (exhaustSpec.js's spool),
// the flicker is tiny and fast, the glow cools after shutdown, and the
// nozzle's metal near the throat takes a heat tint.
//
// ENGINE_KINDS[kind]: {
//   name,
//   plume: whether it has one at all (false: no plume or trail object is ever made for it),
//   trail: whether anything is left behind it (none does: a wake is not an engine's),
//   glow: { throat, rim, lip, depth }: the light inside the nozzle at full thrust, as radiance over the
//     film's white (HDR: the throat blooms, tightly; the rim does not), and how deep in the bell the
//     throat sits, in nozzle radii,
//   haze: { vacuum, air, alpha }: the ionised haze past the mouth, its length in nozzle radii and its
//     greatest opacity,
//   plumeIn: { vacuum, air }, each { length, spread, opacity, diamonds }: the plume in nozzle radii at
//     full thrust (null where `plume` is false),
//   temperature: { idle, cruise, boost } in kelvin for a kind whose colour is its gas's (rocket, jet);
//     null where the colour is the ship's own drive's (ion, plasma),
//   shimmer: { vacuum, air }: the screen-space refraction behind the nozzle, 0…1,
//   ground: { reach, dust, wash }: from how many nozzle radii up it stirs the ground, and how hard,
//   light: { reach, cone }: its nozzle's light on the hull, reaching this many radii, in a cone this
//     many degrees wide about the nozzle's axis,
//   flicker: { depth, hz }: tiny and fast,
//   cool: seconds the throat takes to go dark after shutdown,
//   heatTint: how far up the bell's metal the temper colours run, in nozzle radii }
// LEVELS: { idle, cruise, boost }: thrust at each, 0…1 (nozzle.js's thrust at those throttles)
// KIND_OF[drive] → the kind of an exhaustSpec.js drive
// kindOf(ship) → the engine kind of a ship (exhaustSpec.js's SHIPS), or null for one with no engines
// brightness(kind, thrust) → the glow's share of its full radiance at a thrust
// plumeAt(kind, air, thrust) → { length, spread, opacity, diamonds } or null: the plume in the air
//   round it (0 vacuum … 1 sea level; the edge goes as the pressure's square root, as exhaustSpec.js's)
// blackbody(kelvin) → a blackbody's colour as linear sRGB, its brightest channel 1
// temperatureAt(kind, thrust) → kelvin at a thrust, or null
// shimmerAt(kind, air) → the heat shimmer behind its nozzles, 0…1: none in vacuum
// cooled(kind, seconds) → the glow's share left that long after shutdown (Newton's cooling)

import { SHIPS } from './exhaustSpec.js';
import { thrust } from './nozzle.js';

const freeze = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v);
  return Object.freeze(o);
};

export const LEVELS = Object.freeze({ idle: thrust(0, 0), cruise: thrust(1, 0), boost: thrust(1, 1) });

export const ENGINE_KINDS = freeze({
  ion: {
    name: 'Ion and sublight drive',
    plume: false,
    trail: false,
    glow: { throat: 2.2, rim: 0.43, lip: 0.04, depth: 1.4 }, // (the rim: what nozzleGlow.js's falloff gives at 0.88 of the radius)
    haze: { vacuum: 0.6, air: 2.5, alpha: 0.12 },
    plumeIn: null,
    temperature: null,
    shimmer: { vacuum: 0, air: 0.5 },
    ground: { reach: 6, dust: 0.35, wash: 0.3 },
    light: { reach: 8, cone: 150 },
    flicker: { depth: 0.03, hz: 19 },
    cool: 2.5,
    heatTint: 0.6,
  },
  rocket: {
    name: 'Chemical or thermal rocket, afterburner',
    plume: true,
    trail: false,
    glow: { throat: 9, rim: 1.2, lip: 0.08, depth: 0.9 },
    haze: { vacuum: 0, air: 0, alpha: 0 },
    plumeIn: {
      vacuum: { length: 5, spread: 2.6, opacity: 0.14, diamonds: 0 },
      air: { length: 16, spread: 0.85, opacity: 0.9, diamonds: 1 },
    },
    temperature: { idle: 1500, cruise: 2400, boost: 3300 },
    shimmer: { vacuum: 0, air: 1 },
    ground: { reach: 14, dust: 1, wash: 1 },
    light: { reach: 12, cone: 170 },
    flicker: { depth: 0.07, hz: 31 },
    cool: 6,
    heatTint: 1.2,
  },
  jet: {
    name: 'Atmospheric jet or repulsor',
    plume: false,
    trail: false,
    glow: { throat: 2.2, rim: 0.3, lip: 0.03, depth: 1.8 },
    haze: { vacuum: 0, air: 1.2, alpha: 0.06 },
    plumeIn: null,
    temperature: { idle: 900, cruise: 1300, boost: 1900 },
    shimmer: { vacuum: 0, air: 0.9 },
    ground: { reach: 10, dust: 0.8, wash: 0.9 },
    light: { reach: 5, cone: 120 },
    flicker: { depth: 0.02, hz: 23 },
    cool: 4,
    heatTint: 0.8,
  },
  plasma: {
    name: 'Plasma drive (portal fluid), in the show’s style',
    plume: true,
    trail: false,
    glow: { throat: 5, rim: 0.9, lip: 0.06, depth: 1 },
    haze: { vacuum: 0.8, air: 2, alpha: 0.15 },
    plumeIn: {
      vacuum: { length: 4, spread: 1.3, opacity: 0.5, diamonds: 0 },
      air: { length: 8, spread: 1, opacity: 0.85, diamonds: 0.6 },
    },
    temperature: null,
    shimmer: { vacuum: 0, air: 0.6 },
    ground: { reach: 8, dust: 0.5, wash: 0.5 },
    light: { reach: 9, cone: 160 },
    flicker: { depth: 0.05, hz: 27 },
    cool: 1.5,
    heatTint: 0.4,
  },
});

export const KIND_OF = Object.freeze({ ion: 'ion', slot: 'ion', rocket: 'rocket', plasma: 'plasma', cruiser: 'plasma' });

// (the travellers who fly by nothing an engine makes: a balloon by the wind, a Meeseeks by himself)
const NO_ENGINE = new Set(['balloon', 'meeseeks', 'birdperson', 'phoenixperson']);

export function kindOf(ship) {
  if (NO_ENGINE.has(ship)) return null;
  const drive = typeof ship === 'string' && Object.hasOwn(SHIPS, ship) ? SHIPS[ship].drive : 'ion';
  return KIND_OF[drive] ?? 'ion';
}

const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const mix = (a, b, k) => a + (b - a) * k;
const kind = (name) => ENGINE_KINDS[name] ?? ENGINE_KINDS.ion;

// A glow's radiance goes as the power in the gas, and the eye reads light by
// its logarithm: so the share is the thrust squared (idle a twenty-fifth of
// the boost's, cruise a little over a third), never nought while it runs.
export function brightness(name, level) {
  void kind(name);
  const k = clamp01(level);
  return k * k;
}

export function plumeAt(name, air = 0, level = 1) {
  const p = kind(name).plumeIn;
  if (!p) return null;
  const a = Math.sqrt(clamp01(air));
  const k = clamp01(level);
  return {
    length: mix(p.vacuum.length, p.air.length, a) * k,
    spread: mix(p.vacuum.spread, p.air.spread, a),
    opacity: mix(p.vacuum.opacity, p.air.opacity, a) * k,
    // (diamonds stand in a jet driven hard against the air: none under half thrust, none in vacuum)
    diamonds: mix(p.vacuum.diamonds, p.air.diamonds, a) * clamp01((k - 0.5) * 2),
  };
}

// The heat shimmer behind a kind's nozzles in the air round it (0 vacuum … 1 sea level): none in vacuum, its
// `shimmer.air` at sea level, the pressure's square root between (as the plume's edge)
export function shimmerAt(name, air = 0) {
  const s = kind(name).shimmer;
  return mix(s.vacuum, s.air, Math.sqrt(clamp01(air)));
}
export function temperatureAt(name, level) {
  const t = kind(name).temperature;
  if (!t) return null;
  const k = clamp01(level);
  const { idle, cruise, boost } = LEVELS;
  if (k <= idle) return t.idle;
  if (k <= cruise) return mix(t.idle, t.cruise, (k - idle) / (cruise - idle));
  return mix(t.cruise, t.boost, (k - cruise) / (boost - cruise));
}

export function cooled(name, seconds) {
  const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  // (to a twentieth in the kind's time: e^-3)
  return Math.exp((-3 * s) / kind(name).cool);
}

// A blackbody's colour: Planck's law summed against the CIE 1931 colour
// matching functions (Wyman, Sloan and Shirley's analytic fit, JCGT 2013),
// taken from XYZ to linear sRGB (D65) and scaled so its brightest channel is
// 1; a channel the gamut can't hold (blue under about 1,900 K) is 0.
const gauss = (x, mu, s1, s2) => {
  const t = (x - mu) / (x < mu ? s1 : s2);
  return Math.exp(-0.5 * t * t);
};
const xBar = (l) => 1.056 * gauss(l, 599.8, 37.9, 31.0) + 0.362 * gauss(l, 442.0, 16.0, 26.7) - 0.065 * gauss(l, 501.1, 20.4, 26.2);
const yBar = (l) => 0.821 * gauss(l, 568.8, 46.9, 40.5) + 0.286 * gauss(l, 530.9, 16.3, 31.1);
const zBar = (l) => 1.217 * gauss(l, 437.0, 11.8, 36.0) + 0.681 * gauss(l, 459.0, 26.0, 13.8);
export function blackbody(kelvin) {
  const T = Math.max(500, Math.min(40000, Number.isFinite(kelvin) ? kelvin : 6500));
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (let l = 380; l <= 780; l += 5) {
    const m = l * 1e-9;
    const planck = 1 / (m ** 5 * (Math.exp(0.014387769 / (m * T)) - 1)); // (c2 = hc/k; the scale drops out)
    X += planck * xBar(l);
    Y += planck * yBar(l);
    Z += planck * zBar(l);
  }
  const rgb = [3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, -0.969266 * X + 1.8760108 * Y + 0.041556 * Z, 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z].map((c) => Math.max(0, c));
  const top = Math.max(...rgb, 1e-30);
  return rgb.map((c) => c / top);
}
