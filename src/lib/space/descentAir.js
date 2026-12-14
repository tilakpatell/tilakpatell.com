// What a ship meets on its way down through a generated world's air, from Astra's profile of it
// (./astra.js's astraOf): how hard the air burns on the hull, how much cloud and haze there is to fall
// through, how rough it is, and the colours of both. The map's dive plays these (the universe's
// landing/sceneLanding.js, through the flight's face), so a moon with no air has no fire and no cloud,
// thin cold air a faint glow and a veil, and a wet world a white-hot nose and a deck to fall through.
// Pure: no scene, and nothing of the flight.
//
//   descentAir(astra, { cloud }?) → { airless, burn, deck, gust, glow, cloud }
//     airless: nothing to burn in or fall through (Astra draws no air under a millibar)
//     burn: 0 … 1, how hot the entry is (none airless; the gas over a square metre, Astra's `column`)
//     deck: 0 … 1, how much cloud and haze the ship falls through (Astra's cloud cover and haze)
//     gust: 0 … 1, how rough the air is (its jets)
//     glow: the plasma's colour, by what the air is made of
//     cloud: what the view goes to at its thickest: the deck's own colour (the variety's, given: the
//       cloud it wears from orbit, so the one dived through); airless, the engines' braking glare
//   FULL: the air of a body Astra has no profile for (a fandom planet's dive: the show as it always was)

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ramp = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const HEX = /^#[0-9a-f]{6}$/i;

export const GLARE = '#fff1dc'; // the engines braking over a world with no air: what the view goes to there
const DECK = '#e9eef4'; // a deck with no colour of its own given
// the plasma, by what burns: carbon dioxide's pink-orange (Mars's entries), methane's violet-blue
// (Titan's), sulphur's yellow, and nitrogen and oxygen's orange, the show's own
const GLOW = { co2: '#ff7a52', methane: '#9db0ff', sulfur: '#ffc04a', air: '#ff8a3c' };

export const FULL = Object.freeze({ airless: false, burn: 1, deck: 1, gust: 0.5, glow: GLOW.air, cloud: DECK });

const glowOf = (composition = '') => {
  const c = composition.toLowerCase();
  if (c.includes('sulfur')) return GLOW.sulfur;
  if (c.includes('methane')) return GLOW.methane;
  if (c.startsWith('carbon dioxide')) return GLOW.co2;
  return GLOW.air;
};

export function descentAir(astra, { cloud = null } = {}) {
  const own = typeof cloud === 'string' && HEX.test(cloud) ? cloud : DECK;
  if (!astra || typeof astra !== 'object') return { ...FULL, cloud: own };
  const pressure = Number.isFinite(astra.pressure) ? astra.pressure : 0;
  if (!(pressure >= 0.001)) return { airless: true, burn: 0, deck: 0, gust: 0, glow: GLOW.air, cloud: GLARE };
  const column = Number.isFinite(astra.column) ? astra.column : pressure;
  const clouds = clamp01(astra.cloud ?? 0);
  const haze = clamp01(astra.haze ?? 0);
  const deck = clamp01(1.25 * clouds + 0.7 * haze);
  return {
    airless: false,
    burn: 0.4 + 0.6 * ramp(0.002, 1.1, column),
    deck,
    gust: clamp01(((astra.jet ?? 0.9) - 0.5) / 0.95),
    glow: glowOf(astra.composition),
    cloud: own,
  };
}
