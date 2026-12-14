// Where every hand-made place is in the real Milky Way: the real system it
// is in and the real planet it takes the place of (docs/superpowers/specs/
// 2026-12-14-the-map-is-the-real-milky-way-design.md, part 4). The owner,
// 2026-12-14: “For custom planets choose a system and just replace a similar
// planet … Put the home system things around our solar system earth etc”.
//
// A table and what is read off it, pure: nothing is placed by it yet. The
// layout (layout.js, neighbourhoods.js, deep.js) moves onto it a part at a
// time; until a place has moved, this is where it is going.
//
// A row's numbers are the NASA Exoplanet Archive's as Astra ships them
// (astra-universe's assets/exoplanets.gz): right ascension and declination in
// degrees (J2000), parsecs, the star's radius in the Sun's and its
// temperature, the planet's radius in Earth's, its orbit in AU and its year
// in days. The five with no row in the archive (a pair of stars, a planet
// with no star, a pulsar, two nebulae, the Galaxy's own black hole) are from
// their own literature, named beside each.
//
// REAL: id → { host, replaces?, ra, dec, pc, star?, planet?, why } for a place among the stars
// HOME: the ids that are in the Solar System, each with where
// ELSEWHERE: the ids that are in no galaxy of ours (the Curve)
// HOST_OF: a landmark sun → the world whose real host it becomes (its invented name an alias); RETIRED: one with no world left
// realOf(id) → its row, or null; placeOf(id) → [x, y, z] parsecs from the Sun in the catalogue's frame, or null
// lightYears(id) → how far from the Sun
// whereOf(id) → 'star' | 'home' | 'elsewhere' | 'retired' | null (a place with no row: a test fails on one)

import { PC_LY, plateOf } from '../../lib/space/milkyway';

const row = (r) => Object.freeze({ ...r, star: r.star && Object.freeze(r.star), planet: r.planet && Object.freeze(r.planet) });

export const REAL = Object.freeze({
  // the fandoms' worlds
  marvel: row({ host: 'Tau Ceti', replaces: 'Tau Ceti f', ra: 26.0093029, dec: -15.9337987, pc: 3.60304, star: { suns: 0.83, kelvin: 5310 }, planet: { earths: 1.81, au: 1.334, days: 636.13 }, why: 'the nearest Sun-like star with a world in its temperate zone' }),
  rickmorty: row({ host: 'Teegarden’s Star', replaces: 'Teegarden’s Star b', ra: 43.2691449, dec: 16.8649024, pc: 3.83078, star: { suns: 0.12, kelvin: 3034 }, planet: { earths: 1.05, au: 0.0259, days: 4.90634 }, why: 'the most Earth-like size and warmth known this near' }),
  music: row({ host: 'HD 219134', replaces: 'HD 219134 c', ra: 348.3372026, dec: 57.1696255, pc: 6.53127, star: { suns: 0.753, kelvin: 4798 }, planet: { earths: 1.465, au: 0.06322, days: 6.76458 }, why: 'a rocky world under an orange sun' }),
  transformers: row({ host: 'GJ 367', replaces: 'GJ 367 b', ra: 146.121464, dec: -45.7790165, pc: 9.41263, star: { suns: 0.457, kelvin: 3535 }, planet: { earths: 0.736, au: 0.0071, days: 0.3219226 }, why: 'measured to be nearly all iron: a metal planet' }),
  gaming: row({ host: 'LHS 3844', replaces: 'LHS 3844 b', ra: 340.4962038, dec: -69.1721081, pc: 14.8846, star: { suns: 0.189, kelvin: 3080 }, planet: { earths: 1.286, au: 0.00624, days: 0.462929709 }, why: 'measured to be a bare rock with no air' }),
  invincible: row({ host: 'LHS 1140', replaces: 'LHS 1140 b', ra: 11.248632, dec: -15.2741085, pc: 14.9861, star: { suns: 0.2159, kelvin: 3096 }, planet: { earths: 1.73, au: 0.0946, days: 24.73723 }, why: 'a dense, heavy world in red light' }),
  caribbean: row({ host: 'Kepler-22', replaces: 'Kepler-22 b', ra: 289.2172051, dec: 47.8841427, pc: 194.642, star: { suns: 0.869, kelvin: 5596 }, planet: { earths: 2.1, au: 0.812, days: 289.863876 }, why: 'the first temperate world found, thought an ocean world' }),
  middleearth: row({ host: 'Kepler-62', replaces: 'Kepler-62 e', ra: 283.2125621, dec: 45.3496992, pc: 300.874, star: { suns: 0.64, kelvin: 4925 }, planet: { earths: 1.61, au: 0.427, days: 122.3874 }, why: 'the warm one of two temperate neighbours' }),
  potter: row({ host: 'Kepler-62', replaces: 'Kepler-62 f', ra: 283.2125621, dec: 45.3496992, pc: 300.874, star: { suns: 0.64, kelvin: 4925 }, planet: { earths: 1.41, au: 0.718, days: 267.291 }, why: 'the cold one, next orbit out: the two stay neighbours' }),
  office: row({ host: 'Kepler-442', replaces: 'Kepler-442 b', ra: 285.3666029, dec: 39.2800704, pc: 365.965, star: { suns: 0.598, kelvin: 4402 }, planet: { earths: 1.34, au: 0.409, days: 112.3053 }, why: 'among the most Earth-like worlds known' }),
  breakingbad: row({ host: 'Kepler-452', replaces: 'Kepler-452 b', ra: 296.003752, dec: 44.2775861, pc: 551.727, star: { suns: 1.11, kelvin: 5757 }, planet: { earths: 1.63, au: 1.046, days: 384.843 }, why: 'a Sun like ours and a year like ours, older and drier: Earth’s desert cousin' }),
  // the wonders that are worlds and suns
  aurelia: row({ host: 'Epsilon Eridani', replaces: 'Epsilon Eridani b', ra: 53.2284306, dec: -9.4581715, pc: 3.2026, star: { suns: 0.7591, kelvin: 5020 }, planet: { earths: 13.8, au: 3.53, days: 2680 }, why: 'a cold gas giant in a system with rings of dust' }),
  glacia: row({ host: 'GJ 687', replaces: 'GJ 687 c', ra: 264.1041731, dec: 68.3336741, pc: 4.54939, star: { suns: 0.4183, kelvin: 3413 }, planet: { earths: 4.14, au: 1.165, days: 727.562 }, why: 'a cold Neptune' }),
  ember: row({ host: 'HD 40307', replaces: 'HD 40307 b and g', ra: 88.5172191, dec: -60.0237289, pc: 12.9363, star: { suns: 0.7167, kelvin: 4956 }, planet: { earths: 2.56, au: 0.6, days: 197.8 }, why: 'an orange dwarf with a rock close in and a temperate world further out' }),
  halcyon: row({ host: 'Beta Pictoris', replaces: 'Beta Pictoris c and b', ra: 86.8212337, dec: -51.066148, pc: 19.7442, star: { suns: 1.5442, kelvin: 8039 }, planet: { earths: 18.495, au: 10.07, days: 8682 }, why: 'a young blue-white star with giants; its rock is made up' }),
  // the ones that are themselves (no archive row)
  twins: row({ host: '61 Cygni', ra: 316.7302, dec: 38.7494, pc: 3.49, star: { suns: 0.665, kelvin: 4526 }, why: 'two near-equal orange suns (Hipparcos 104214 and 104217)' }),
  wanderer: row({ host: 'PSO J318.5−22', ra: 318.5669, dec: -22.8581, pc: 22.2, why: 'a real planet with no star (Liu and others, 2013)' }),
  lantern: row({ host: 'the Vela pulsar', ra: 128.8359, dec: -45.1764, pc: 287, why: 'the nearest bright young pulsar (PSR B0833−45; Dodson and others, 2003)' }),
  cradle: row({ host: 'the Orion Nebula', ra: 83.8221, dec: -5.3911, pc: 412, why: 'a cradle of stars (M42; Reid and others, 2009)' }),
  veil: row({ host: 'the Veil Nebula', ra: 312.75, dec: 30.67, pc: 725, why: 'it is the Veil (the Cygnus Loop; Fesen and others, 2021)' }),
  maw: row({ host: 'Sagittarius A*', ra: 266.4168, dec: -29.0078, pc: 8178, mass: 4.3e6, why: 'the Galaxy’s own black hole, the one big enough to be the Maw as it is (GRAVITY, 2019)' }),
});

// in the Solar System: what it is there, and how far from the Sun in AU where it has an orbit of its own
export const HOME = Object.freeze({
  home: 'a station round Earth',
  experience: 'a station round Earth',
  projects: 'a station round Earth',
  resume: 'a station round Earth',
  contact: 'a station round Earth',
  terminal: 'a station round Earth',
  travel: 'Earth',
  vault: 'beyond the Moon',
  graveyard: 'the main belt',
  starwars: 'the heliopause, 120 AU: a gate is built and replaces nothing',
  rmportal: 'beside Earth: the way to the Curve',
});
export const GATE_AU = 120;

// in no galaxy of ours: the Curve's pocket and what is in it
export const ELSEWHERE = Object.freeze(['citadel', 'curvesun', 'rmportal-back', 'gazorpazorp', 'squanch', 'birdworld', 'gearworld', 'pluto', 'snakeplanet', 'nuptia', 'resort', 'cronenberg', 'purge']);

// a landmark sun becomes the real host of the world that goes round it today (systems.js's systemOf(id).star):
// its radius and colour come from the host's row, its invented name stays as an alias the search finds.
// Vesper and Auryn become one star, as their two worlds share Kepler-62.
export const HOST_OF = Object.freeze({
  brio: 'invincible',
  volt: 'transformers',
  schism: 'rickmorty',
  chorus: 'music',
  vesper: 'middleearth',
  auryn: 'potter',
  laurel: 'office',
  maris: 'caribbean',
  solano: 'breakingbad',
});
// a landmark sun with no world left to light: Lodestar was the gate's, and the gate stands under the Sun
export const RETIRED = Object.freeze(['lodestar']);

export const realOf = (id) => REAL[id] ?? (HOST_OF[id] ? REAL[HOST_OF[id]] : null);
export function placeOf(id) {
  const r = realOf(id);
  return r ? plateOf(r.ra, r.dec, r.pc) : null;
}
export const lightYears = (id) => (realOf(id)?.pc ?? 0) * PC_LY;
export const whereOf = (id) => (realOf(id) ? 'star' : id in HOME ? 'home' : ELSEWHERE.includes(id) ? 'elsewhere' : RETIRED.includes(id) ? 'retired' : null);
