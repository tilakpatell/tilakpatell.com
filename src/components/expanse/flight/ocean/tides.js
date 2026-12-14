// The tide: how far the sea stands over or under its mean level, from the bodies that pull on it.
// The degree-two equilibrium tide, as Astra's (astra-universe, src/tides.js): a body of GM at range
// d raises GM r² / (g d³) metres' worth, times ½(3 cos² − 1) of its angle from overhead. No basin, no
// lag. On a generated planet the bodies are the ones its sky shows: its star, and its own moons
// (../moonsSeen.js's rows), each going round at its own rate.
//
//   tideOf(bodies, { g, radiusKm }) → { level (m), peak (m), axis: the strongest moon's direction | null }
//     bodies: [{ direction: [x, y, z] up = +y, rangeKm, gm (km³/s²), moon? }]
//   bodiesOf(profile, moons, t) → those bodies at the flight clock's time t (seconds)
//     profile: lib/space/astra.js's; moons: [{ massEarth, orbitKm, period (s), phase }]
//   seededMoons(seed, count) → such moons from a seed, for a planet whose rows say only how many
//   TIDE_LIMIT: the most a tide is let stand, metres

export const TIDE_LIMIT = 25;
export const GM = Object.freeze({ sun: 132712440018, earth: 398600.44 });
export const AU_KM = 149597870.7;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const TAU = 2 * Math.PI;

export function tideOf(bodies, { g = 9.81, radiusKm = 6371 } = {}) {
  let level = 0, peak = 0, most = 0, axis = null;
  for (const b of bodies) {
    const scale = (1e6 * b.gm * radiusKm ** 2) / (g * Math.max(b.rangeKm, 1) ** 3);
    const cos = clamp(b.direction[1], -1, 1);
    level += scale * 0.5 * (3 * cos * cos - 1);
    peak += scale;
    if (b.moon && scale > most) {
      most = scale;
      axis = b.direction;
    }
  }
  return { level: clamp(level, -TIDE_LIMIT, TIDE_LIMIT), peak, axis };
}

// (a body going round overhead: up at phase 0, its path tilted off the zenith by `lean`)
const overhead = (angle, lean) => [Math.sin(angle) * Math.cos(lean), Math.cos(angle), Math.sin(angle) * Math.sin(lean)];

// The flight's day is its own clock's (the sky's): the star goes round once a `day` seconds.
export function bodiesOf(profile, moons = [], t = 0, day = 1200) {
  const flux = Math.max(profile.flux ?? 1, 1e-6);
  const bodies = [];
  // (a star of one solar mass, at the distance its light on the planet says)
  if (profile.flux) bodies.push({ direction: overhead((TAU * t) / day, 0.3), rangeKm: AU_KM / Math.sqrt(flux), gm: GM.sun });
  moons.forEach((m, i) => {
    // (a moon's tide goes round with the day, less its own way round the planet)
    const angle = TAU * (t / day - t / m.period) + m.phase;
    bodies.push({ direction: overhead(angle, 0.3 + 0.7 * i), rangeKm: m.orbitKm, gm: GM.earth * m.massEarth, moon: true });
  });
  return bodies;
}

export function seededMoons(seed, count) {
  let s = (Math.floor(seed * 512) ^ 0x7f4a7c15) >>> 0;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: Math.max(0, Math.min(count, 4)) }, (_, i) => ({
    massEarth: 0.002 + 0.02 * rnd() ** 2,
    orbitKm: 180000 * (1 + 0.9 * i + 0.8 * rnd()),
    // (in the flight clock's seconds: some days to a month of the sky's days)
    period: 1200 * (6 + 22 * rnd() + 9 * i),
    phase: TAU * rnd(),
  }));
}
