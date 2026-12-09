// What comes out of an exhaust besides its flame, by whose ship it is (the
// owner, 2026-12-09: “improve the exhaust flames so it looks like sparks are
// coming out; for Star Wars vehicles it’s Star Wars stuff, and for Rick and
// Morty it’s themed from the vehicle”; then, the clips looked at, “I don’t
// think Star Wars would have sparks, but the RV would, and I don’t know if
// bubbles fit Rick and Morty”). Pure: the drawing is exhaustSparks.js's.
//
//   embers    a fire’s: white-hot sparks flung out of the flame, cooling
//             through yellow and orange to a red ember as they go, and a few
//             slow embers drifting behind (the RV, a strapped-on rocket)
//   sublight  a Star Wars drive’s, as the films shot it: nothing shed, a
//             glow held at the nozzle in the engine’s own colour (the
//             Falcon’s blue, the X-wing’s red), its core flickering as a
//             fire in a chamber does, each engine out of step with the next,
//             and a thin anamorphic flare across the frame, brighter
//             boosting and only where you see into the engine (ILM, of
//             Rogue One’s: the original film’s hue, organic flicker inside
//             the chamber, a few crisp flares)
//   portal    portal fluid’s (Rick’s cruiser, the Council’s ships): green
//             sparks winding round the flame and, boosting, green portal
//             swirls blown off the nozzle (the show’s portal, the one effect
//             it puts on the cruiser’s travel)
//
// SPARK_KINDS: what a particle is drawn as (the shader's kind)
// SPARK_THEMES: { [theme]: { [kind]: look } }: a look's `rate` is how many a
//   second a bank of engines sheds, idling, at full throttle and at the full
//   of the boost ({ idle, full, boost }); `life` its seconds [least, most];
//   `speed` how fast it leaves, in its flame's lengths a second [least,
//   most]; `cone` how far off the flame's axis (radians), `wide` the share
//   flung three times as wide; `drag` how quickly it slows (a second's
//   e-folds); `size` its half-width in nozzle radii; `streak` how many
//   seconds of its motion a spark is drawn smeared over; `swirl` how fast it
//   winds round the axis (radians a second); `ramp` its colour as it ages
//   (four stops, a colour or a word for the engine's own: `engine`, `pale`,
//   `deep`); `peak` how bright its head is at its hottest. A flare is held,
//   not shed: `size` is its height in nozzle radii, `aspect` its width over
//   its height
// KIND_THEME: the ships whose exhaust is themed by who flies them
// STYLE_THEME: a fitted part's kind of fire (engines.js's FLAME_STYLES)
//   and the theme it sheds
// themeFor(kind, style) → the theme a nozzle sheds: portal fluid in
//   anything strapped to a ship that burns it (modules.js's FUEL), else the
//   part's own fire, else the ship's, else embers
// sparkRate(look, throttle, boost) → how many a second, by how hard it burns
// bankUnits(n) → how many engines' worth a bank of n nozzles sheds: a band
//   of thirteen sections sheds as four engines do, not thirteen
// rampAt(stops, k) → [r, g, b], the ramp at k (0 fresh to 1 spent)
// sparkFade(k) → how much of its light a particle has left at k: up from
//   nothing over its first few hundredths (no pop into being), down to
//   nothing at its end
// ringEvery(boost) → seconds between a portal ring and the next (Infinity
//   below RING_BOOST)
// flareLight(throttle, boost) → how bright a sublight flare burns, a share of
//   its peak: half lit idling, full at full throttle, past it boosting
// flareFacing(c) → how much of its flare is seen, by the cosine between its
//   engine's aft and the way to the camera: none side on, all of it astern
// flareFlicker(t, seed) → its core's flicker, near 1, never past FLICKER_TOP
// SPARK_PEAK: the brightest any particle's head is let be (engines.js's
//   FLAME_HEART: no spark is hotter than the flame it came out of)
// liveAt(theme, units, throttle, boost) → how many of a theme's particles a
//   bank of `units` keeps alive, on average, burning steadily (each kind's
//   rate times its mean life; rings left out, a few at most)
// SPARK_POOL: how many particles one ship's exhaust has room for: its main
//   engines and its boosters, both at four engines' worth, at the full of the
//   boost, in the theme that keeps the most alive

export const SPARK_KINDS = Object.freeze({ spark: 0, mote: 1, flare: 2, ring: 3, arc: 4 });

export const SPARK_PEAK = 2.6;

export const SPARK_THEMES = Object.freeze({
  embers: {
    spark: { rate: { idle: 8, full: 55, boost: 230 }, life: [0.3, 0.85], speed: [0.9, 2], cone: 0.2, wide: 0.22, drag: 1.4, size: 0.17, streak: 0.05, swirl: 0, ramp: ['#fffbe8', '#ffd27a', '#ff8a2a', '#b8340c'], peak: 2.2 },
    mote: { rate: { idle: 1, full: 6, boost: 26 }, life: [0.8, 1.6], speed: [0.22, 0.55], cone: 0.5, wide: 0, drag: 0.8, size: 0.45, streak: 0, swirl: 0, ramp: ['#ffc070', '#ff8a2a', '#d84a10', '#5a1404'], peak: 0.9 },
  },
  sublight: {
    flare: { life: [0, 0], size: 2.6, aspect: 7, ramp: ['#ffffff', 'pale', 'engine', 'deep'], peak: 1.8 },
  },
  portal: {
    spark: { rate: { idle: 7, full: 42, boost: 160 }, life: [0.3, 0.7], speed: [1, 2], cone: 0.22, wide: 0.15, drag: 1.1, size: 0.15, streak: 0.04, swirl: 5, ramp: ['#f2ffe0', '#b6ff6a', '#46e85a', '#0f7a3a'], peak: 2.1 },
    ring: { rate: { idle: 0, full: 0, boost: 0 }, life: [0.75, 0.9], speed: [0.6, 0.7], cone: 0, wide: 0, drag: 0.5, size: [1.4, 3.9], streak: 0, swirl: 0, ramp: ['#f0ffd8', '#a8ff70', '#5cf060', '#1d8a44'], peak: 2.2 },
  },
});

// (the films' and the show's own: the ships you fly and the traffic of each side)
export const KIND_THEME = Object.freeze({
  falcon: 'sublight',
  xwing: 'sublight',
  tie: 'sublight',
  interceptor: 'sublight',
  tiebomber: 'sublight',
  awing: 'sublight',
  ywing: 'sublight',
  slave1: 'sublight',
  corvette: 'sublight',
  destroyer: 'sublight',
  cruiser: 'portal',
  councilship: 'portal',
  saucer: 'portal',
  federation: 'portal',
  rv: 'embers',
});

export const STYLE_THEME = Object.freeze({ rocket: 'embers', ion: 'sublight', pulse: 'sublight', plasma: 'portal' });

export function themeFor(kind, style = null) {
  const own = KIND_THEME[kind];
  if (own === 'portal') return 'portal';
  return STYLE_THEME[style] ?? own ?? 'embers';
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function sparkRate(look, throttle, boost) {
  if (!look?.rate) return 0;
  const { idle, full, boost: most } = look.rate;
  return idle + (full - idle) * clamp01(throttle) + (most - full) * clamp01(boost);
}

export const bankUnits = (n) => Math.min(Math.max(0, n), 4);

export function rampAt(stops, k) {
  const x = clamp01(k) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const f = x - i;
  const [a, b] = [stops[i], stops[i + 1]];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

// (up over the first 6% of its life, then down as a square: a spark dims fast as it cools)
const RISE = 0.06;
export function sparkFade(k) {
  const x = clamp01(k);
  const up = Math.min(1, x / RISE);
  const down = 1 - x;
  return up * down * down;
}

// a portal ring blown off the nozzle: none till the boost is a third lit, one a third of a second at its full
export const RING_BOOST = 0.35;
const RING_SLOW = 1.1;
const RING_FAST = 0.3;
export function ringEvery(boost) {
  const b = clamp01(boost);
  if (b < RING_BOOST) return Infinity;
  return RING_SLOW + (RING_FAST - RING_SLOW) * ((b - RING_BOOST) / (1 - RING_BOOST));
}

export function liveAt(theme, units, throttle, boost) {
  const looks = SPARK_THEMES[theme];
  if (!looks) return 0;
  let n = 0;
  for (const [kind, look] of Object.entries(looks)) if (kind !== 'ring') n += sparkRate(look, throttle, boost) * units * ((look.life[0] + look.life[1]) / 2);
  return n;
}

export const SPARK_POOL = 1408;

// a sublight flare: half lit idling, full at full throttle, half as much again at the full of the boost
const FLARE_IDLE = 0.5;
const FLARE_BOOST = 0.5;
export const flareLight = (throttle, boost) => FLARE_IDLE + (1 - FLARE_IDLE) * clamp01(throttle) + FLARE_BOOST * clamp01(boost);

// (none till the engine is turned a little toward you, all of it from a quarter-turn off astern)
const FACING_FROM = 0.1;
const FACING_FULL = 0.75;
export function flareFacing(c) {
  const x = clamp01((c - FACING_FROM) / (FACING_FULL - FACING_FROM));
  return x * x * (3 - 2 * x);
}

// (two unrelated beats, each engine at its own offset: a fire in a chamber, not a strobe)
export const FLICKER_TOP = 1;
export const flareFlicker = (t, seed) => 0.88 + 0.07 * Math.sin(t * 23 + seed * 11) + 0.05 * Math.sin(t * 37.7 + seed * 5.3);
