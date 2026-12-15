// The plain values shared by a generated body's orbit, entry and flight.
// Astra draws the greenhouse worlds (k 5) as cloud decks too.
export function familyOf(o) {
  if (o.k === 3 || o.k === 4 || o.k === 5) return 'gas';
  if (o.k === 6) return 'ice';
  if (o.k === 1) return (o.ocean ?? 0) > 0.8 ? 'ocean' : 'forest';
  if (o.k === 2) return (o.eq || o.temp || 0) > 1100 ? 'lava' : 'desert';
  return 'rock';
}

const WORLD = ['regime', 'condensate', 'haze', 'column', 'jet', 'stellarLock', 'redistribution', 'storage', 'molarMass'];
const OWN = ['seed', 'k', 'density', 'escape', 'locked', 'spin', 'tilt', 'flux', 'eq', 'internalHeat', 'tidalHeating', 'greenhouse', 'temp', 'pressure', 'albedo', 'geology', 'composition', 'chemistry', 'ocean', 'ice', 'air', 'ray', 'cloud', 'tint', 'scaleHeight', 'atmosphericDensity'];
export function profileOf(o) {
  const p = { radiusKm: o.r, gravity: o.g, massEarth: o.m, age: o.star?.age ?? o.age ?? 0 };
  for (const k of OWN) if (o[k] !== undefined) p[k] = Array.isArray(o[k]) ? [...o[k]] : o[k];
  for (const k of WORLD) if (o.world?.[k] !== undefined) p[k] = o.world[k];
  return p;
}

const hex = (n) => `#${Math.round(Math.max(0, Math.min(0xffffff, n))).toString(16).padStart(6, '0')}`;
const rgbOf = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const mix = (a, b, t) => hex(rgbOf(a).reduce((s, v, i) => s * 256 + Math.round(v + (rgbOf(b)[i] - v) * t), 0));
export function coloursOf(o, { rings = o.rings, moons = o.moons?.length ?? 0 } = {}) {
  const tint = Number.isFinite(o.tint) ? o.tint : 0x8a8580;
  // (the sky's colour from the air's own Rayleigh depths: the deepest band is the one scattered most)
  const ray = Array.isArray(o.ray) && o.ray.some((v) => v > 0) ? o.ray : [0, 0, 0];
  const most = Math.max(...ray, 1e-9);
  const sky = ray.reduce((s, v) => s * 256 + Math.round(255 * (0.35 + 0.65 * (v / most))), 0);
  const airless = !o.air;
  const skyHigh = airless ? '#000000' : mix(sky, 0x000000, 0.35);
  const skyLow = airless ? '#000000' : mix(sky, 0xffffff, 0.45);
  const palette = { low: mix(tint, 0x000000, 0.35), high: hex(tint), rock: mix(tint, 0x404040, 0.5), accent: mix(tint, 0xffffff, 0.3), deep: mix(tint, 0x000000, 0.6), skyLow, skyHigh };
  return { palette, sky: { low: skyLow, high: skyHigh, haze: Math.min(1, o.world?.haze ?? o.haze ?? 0), clouds: o.cloud ?? 0, cloudColour: '#f2f4f6', rings: Boolean(rings), moons } };
}

export function weatherOf(o) {
  return { kind: (o.cloud ?? 0) < 0.2 ? 'clear' : (o.temp ?? 0) < 268 ? 'snow' : 'rain', amount: o.cloud ?? 0 };
}
