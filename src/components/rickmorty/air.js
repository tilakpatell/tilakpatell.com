// The weather over the Curve's ten worlds. Each has its air as a row the
// site's one forecast reads (src/lib/space/forecast.js: a world's kind, its
// pressure and temperature, what condenses in it and how hazy it is) and a
// climate at the landing, both from its atlas entry's WATER AND WEATHER and
// GENERATOR PARAMETERS. The forecast says what the sky does there this
// second; this file only says how each world draws that: which of the
// engines' particles it wears, in the world's own colours. No weather is
// worked out here. Pure: no page, no renderer.
//
//   WORLDS: the ten ids; COST: what a world's weather may cost a frame
//   AIR[id]: { world, climate, noon, at, wears: { [kind]: { from, color, count } }, clear }
//   secondsOf(ms) → seconds from J2000, the forecast's clock
//   forecastOf(id, t) → the forecast there (forecast.js's shape)
//   weatherOf(id, t) → { words, layers: { [kind]: 0…1 }, deck, haze, visibility, wind, gust, dim, flashes }
//   layersOf(id) → the engines' weather rows, [{ kind, color, count }]
//   whenOf(id, test, from, { within, step }) → the first second the sky passes test, or null

import { forecastAt } from '../../lib/space/forecast.js';

const { min, max, hypot, sqrt } = Math;
const sat = (x) => min(1, max(0, x));
const ramp = (a, b, x) => sat((x - a) / (b - a));

// Seconds between the Unix epoch and J2000 (2000-01-01T12:00:00Z).
const J2000 = 946728000;
export const secondsOf = (ms) => ms / 1000 - J2000;

// A world's air as the forecast reads Astra's: k its kind (1 a wet world
// with fronts, 2 a dry rock, 6 an ice world), r km, g m/s², pressure bar,
// temp K, and its column of what condenses.
const row = (id, k, o) => ({ id: `rm:${id}`, k, air: 1, r: 6371, g: 9.81, spin: 1, seed: id.length * 97 + id.charCodeAt(0), pressure: 1, temp: 288, ...o });

export const AIR = Object.freeze({
  // (entry 20: thick with dust, amber to orange, no blue; no open water; dust storms and no rain)
  gazorpazorp: {
    world: row('gazorpazorp', 2, { pressure: 1.2, temp: 305, world: { molarMass: 30, column: 0.05, condensate: 'None', haze: 0.9, regime: 'dust' } }),
    climate: { temp: 33, humidity: 0.08, wind: 7.4, desert: 1 },
    noon: 0.35,
    at: [0.62, 0.31, 0.72],
    wears: { sand: { from: 'dust', color: '#f0b45a', count: 2400 } },
    clear: 0.25,
  },
  // (entry 23: humid, hazy air over a flooded basin; low mist puffs over the water, streak cloud, light rain)
  birdworld: {
    world: row('birdworld', 1, { pressure: 1.1, temp: 296, world: { molarMass: 29, column: 1, condensate: 'Water', haze: 0.6, jet: 0.6 } }),
    climate: { temp: 23, humidity: 0.948, wind: 1.2, water: true, cloud: 0.25 },
    noon: 0.04,
    at: [0.31, 0.12, -0.94],
    wears: { rain: { from: 'rain', color: '#f2dcae', count: 3000 }, motes: { from: 'mist', color: '#ffe9b8', count: 900 } },
    clear: 0.25,
  },
  // (entry 01, Earth C-137: an Earth twin's temperate suburb; fair-weather cumulus, a shower as a front goes over)
  cronenberg: {
    world: row('cronenberg', 1, { world: { molarMass: 29, column: 1, condensate: 'Water', haze: 0.25 } }),
    climate: { temp: 21, humidity: 0.55, wind: 3, cloud: 0.25 },
    noon: 0.8,
    at: [-0.44, 0.66, 0.61],
    wears: { rain: { from: 'rain', color: '#c4d6e8', count: 3200 }, pollen: { from: 'fair', color: '#fff4cc', count: 420 } },
    clear: 0.25,
  },
  // (entry 24: a warm shallow-sea world, pink water under streak cloud; fair, a sea breeze, warm rain)
  squanch: {
    world: row('squanch', 1, { temp: 299, world: { molarMass: 29, column: 1, condensate: 'Water', haze: 0.4 } }),
    climate: { temp: 26, humidity: 0.72, wind: 4.5, water: true, cloud: 0.4 },
    noon: 0.05,
    at: [0.83, -0.2, 0.52],
    wears: { rain: { from: 'rain', color: '#ffd0e4', count: 3000 }, spray: { from: 'wind', color: '#ffd9ee', count: 900 } },
    clear: 0.4,
  },
  // (entry 21: a cold dwarf world with a trace of air; no cloud, ice fragments adrift, a ground blizzard when its thin wind gets up)
  pluto: {
    world: row('pluto', 6, { r: 1188, g: 0.62, pressure: 0.012, temp: 44, world: { molarMass: 28, column: 0.02, condensate: 'Nitrogen', haze: 0.15 } }),
    climate: { temp: -229, humidity: 0.5, wind: 5.2, snow: 1 },
    noon: 0.2,
    at: [0.2, 0.55, 0.81],
    wears: { snow: { from: 'snow', color: '#bff4ff', count: 2600 }, motes: { from: 'fair', color: '#9eeaff', count: 500 } },
    clear: 0,
  },
  // (entry 14: a world built over; a still sulphur-yellow smog, no rain, no wind to speak of)
  gearworld: {
    world: row('gearworld', 2, { pressure: 1.6, temp: 302, world: { molarMass: 31, column: 0.08, condensate: 'None', haze: 1, regime: 'dust' } }),
    climate: { temp: 29, humidity: 0.2, wind: 1.6, desert: 0.5 },
    noon: 0.5,
    at: [-0.7, 0.1, 0.7],
    wears: { ash: { from: 'haze', color: '#c9c25a', count: 1500 }, sand: { from: 'dust', color: '#e0c86a', count: 1400 } },
    clear: 0.55,
  },
  // (entry 15: still air over a forested valley, thin low mist streaks, snow on the far ranges; near no cloud)
  resort: {
    world: row('resort', 1, { temp: 279, world: { molarMass: 29, column: 0.9, condensate: 'Water', haze: 0.3, jet: 0.5 } }),
    climate: { temp: 5, humidity: 0.948, wind: 0.9, water: true, cloud: 0.03 },
    noon: 0.3,
    at: [0.1, 0.78, 0.62],
    wears: { motes: { from: 'mist', color: '#c4c8f4', count: 900 }, pollen: { from: 'fair', color: '#f6d8f0', count: 380 } },
    clear: 0.03,
  },
  // (entry 18: warm and dry-temperate, bright shade; nothing shown falling: dry air, a breeze, what drifts off its gardens, a rare thin shower)
  nuptia: {
    world: row('nuptia', 1, { pressure: 0.95, temp: 299, world: { molarMass: 29, column: 0.5, condensate: 'Water', haze: 0.3, jet: 0.7 } }),
    climate: { temp: 26, humidity: 0.56, wind: 3.6 },
    noon: 0.7,
    at: [0.5, 0.4, -0.77],
    wears: { pollen: { from: 'fair', color: '#ffe6c0', count: 520 }, rain: { from: 'rain', color: '#f6e2c8', count: 2400 } },
    clear: 0.15,
  },
  // (entry 25: a dry, dusty red dusk with smoke standing in still air; dust, and dry storms with no rain)
  purge: {
    world: row('purge', 2, { temp: 296, world: { molarMass: 29, column: 0.1, condensate: 'None', haze: 0.8, regime: 'dust' } }),
    climate: { temp: 24, humidity: 0.18, wind: 6, desert: 0.7 },
    noon: 0.1,
    at: [-0.3, -0.35, 0.89],
    wears: { ash: { from: 'haze', color: '#7a3a34', count: 1300 }, sand: { from: 'dust', color: '#e0705a', count: 1800 } },
    clear: 0.2,
  },
  // (entry 26: an Earth twin at temperate midday; fair-weather cumulus over dry pavement, a shower now and then)
  snakeplanet: {
    world: row('snakeplanet', 1, { temp: 291, world: { molarMass: 29, column: 1, condensate: 'Water', haze: 0.2 } }),
    climate: { temp: 19, humidity: 0.6, wind: 3.5, cloud: 0.25 },
    noon: 0.85,
    at: [0.35, 0.58, 0.73],
    wears: { rain: { from: 'rain', color: '#c6e4e0', count: 3200 }, pollen: { from: 'fair', color: '#f0ffd0', count: 380 } },
    clear: 0.25,
  },
});

export const WORLDS = Object.freeze(Object.keys(AIR));

// What a world's weather may cost a frame: its kinds (a draw each) and the
// particles in them, on the full tiers and on the small one (the engines
// draw 45 % of a layer there). The test holds every world to it.
export const COST = Object.freeze({ draws: 2, particles: 4000, small: 1800 });

const unitOf = ([x, y, z]) => {
  const l = hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
// (a sun as high over the landing as the site draws it: the forecast's noon is their dot)
const sunOver = (dir, noon) => {
  const side = unitOf([-dir[2], 0, dir[0]]);
  const s = sqrt(max(0, 1 - noon * noon));
  return dir.map((d, i) => d * noon + side[i] * s);
};

export function forecastOf(id, t) {
  const a = AIR[id];
  if (!a) return null;
  const dir = unitOf(a.at);
  return forecastAt(a.world, dir, t, a.climate, { sun: sunOver(dir, a.noon) });
}

// What each drawn kind reads off the forecast, 0…1: rain and snow by their
// rate (a steady 8 mm/h of rain, 3 mm/h of snow melted, are the whole
// layer), dust by its load, mist by the fog's extinction, haze by the air's
// own (a smog's flecks thin as it clears), wind by its speed, and what
// drifts on a fair day by how fair it is.
const READS = {
  rain: (f) => ramp(0, 8, f.precip.rate * (f.precip.rain + f.precip.freezing + 0.5 * f.precip.sleet + f.precip.hail)),
  snow: (f) => max(ramp(0, 3, f.precip.rate * (f.precip.snow + 0.5 * f.precip.sleet)), ramp(0, 0.02, f.blowing)),
  dust: (f) => max(ramp(0.002, 0.3, f.dust.load), 0.8 * (f.dust.wall ?? 0)),
  mist: (f) => ramp(0, 0.004, f.fog.extinction),
  haze: (f) => 0.35 + 0.65 * ramp(4e-5, 4e-4, f.extinction),
  wind: (f) => ramp(4, 14, f.wind.speed),
  fair: (f) => (1 - ramp(0, 0.5, f.precip.rate)) * (1 - ramp(0.02, 0.3, f.dust.load)) * ramp(12, 3, f.wind.speed),
};

// An exponential-squared fog (three's FogExp2: 1 − exp(−(density·d)²)) that
// leaves 2 % of contrast at the forecast's visibility, Koschmieder's range.
const FOG_AT_RANGE = sqrt(3.912);
export const hazeOf = (visibility) => (Number.isFinite(visibility) && visibility > 0 ? FOG_AT_RANGE / visibility : 0);

export function weatherOf(id, t) {
  const a = AIR[id];
  const f = forecastOf(id, t);
  if (!f) return null;
  const layers = {};
  for (const [kind, w] of Object.entries(a.wears)) layers[kind] = READS[w.from](f);
  // (the cloud the forecast adds over the world's own fair-weather sky, as a share of what sky is left)
  const deck = a.clear < 1 ? ramp(a.clear, 1, f.cover) : 0;
  return {
    t,
    words: f.conditions,
    layers,
    deck,
    visibility: f.visibility,
    haze: hazeOf(f.visibility),
    wind: { speed: f.wind.speed, heading: f.wind.heading },
    gust: ramp(2, 16, f.wind.gust),
    // (the sun's share left under the deck, the rain and the dust: a storm takes two thirds of it)
    dim: 1 - 0.65 * sat(max(deck, READS.rain(f), READS.snow(f), READS.dust(f))),
    flashes: f.lightning,
  };
}

export const layersOf = (id) => Object.entries(AIR[id]?.wears ?? {}).map(([kind, w]) => ({ kind, color: w.color, count: w.count }));

export function whenOf(id, test, from, { within = 60 * 86400, step = 1800 } = {}) {
  for (let t = from; t <= from + within; t += step) if (test(weatherOf(id, t))) return t;
  return null;
}
