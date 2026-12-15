// What falls, as the eye and a camera see it: each kind's size, fall speed
// and colour, and how many to draw round the camera for a rate and a level.
// Pure; precip.js draws by it. Sources in docs/research/2026-12-15-weather-model.md
// and beside each number.
//
//   FALLS → per kind: the size range (m), albedo, how it scatters
//   medianDrop(rate) → the median volume diameter (m) of rain at a rate (mm/h)
//   fallSpeed(kind, diameter, density, gravity) → m/s
//   SHUTTER → the exposure a streak is drawn over (s)
//   countFor(kind, amount, level) → { count, alpha, width }: fewer on a lower level, each
//     a little more opaque and wider, so the screen is covered as much as on Ultra
//   mixOf(sample) → { rain, snow, hail, dust, ash } amounts 0..1 from the flight's sample

const sat = (x) => Math.min(1, Math.max(0, x));

export const FALLS = Object.freeze({
  // a drop is a lens: it shows the sky behind the camera, minified, and the sun's glint
  rain: { size: [0.0008, 0.004], albedo: [0.92, 0.95, 1], box: [18, 12, 18], base: 9000 },
  // snow aggregates: 2–15 mm, white, scattering near-isotropically
  snow: { size: [0.003, 0.012], albedo: [0.92, 0.94, 0.97], box: [14, 10, 14], base: 9000 },
  // hail and ice pellets: clear to milky ice, falling fast
  hail: { size: [0.005, 0.03], albedo: [0.85, 0.88, 0.92], box: [40, 30, 40], base: 2500 },
  // windblown sand and dust: grains to 0.5 mm, forward-scattering
  dust: { size: [0.0002, 0.0006], albedo: [0.55, 0.42, 0.3], box: [36, 8, 36], base: 7000 },
  // volcanic ash: dark glassy shards, a few mm aggregates
  ash: { size: [0.001, 0.004], albedo: [0.12, 0.115, 0.11], box: [40, 26, 40], base: 6000 },
});

// Marshall and Palmer (1948): N(D) = N0·e^(−ΛD), Λ = 4.1·R^(−0.21) mm⁻¹;
// the median volume diameter D0 = 3.67/Λ: 1.3 mm at 5 mm/h, 2.2 mm at 50.
export function medianDrop(rate) {
  if (!(rate > 0)) return 0;
  return (3.67 / (4.1 * rate ** -0.21)) / 1000;
}

// Rain: Atlas, Srivastava and Sekhon (1973), v = 9.65 − 10.3·e^(−0.6D) m/s,
// D in mm, at sea level, carried to thinner air by (ρ0/ρ)^0.4 (Foote and du
// Toit 1969) and to another gravity by √(g/g0). Snow aggregates fall at
// 0.8–1.5 m/s (Locatelli and Hobbs 1974); hail at about 14·√D (D in cm),
// a 2 cm stone at 20 m/s (Pruppacher and Klett); dust and ash settle slowly
// and ride the wind.
export function fallSpeed(kind, diameter, density = 1.225, gravity = 9.81) {
  const air = (1.225 / Math.max(1e-4, density)) ** 0.4 * Math.sqrt(gravity / 9.81);
  const mm = diameter * 1000;
  if (kind === 'rain') return Math.max(0, 9.65 - 10.3 * Math.exp(-0.6 * mm)) * air;
  if (kind === 'snow') return (0.8 + 0.07 * Math.min(10, mm)) * air;
  if (kind === 'hail') return 14 * Math.sqrt(mm / 10) * air;
  if (kind === 'ash') return (0.6 + 0.3 * mm) * air;
  return 0.25 * air;
}

// A camera's streak: 1/60 s, the shutter a film and most video use at 30 fps.
export const SHUTTER = 1 / 60;

// The share of Ultra's particles a level draws: the same picture, cheaper
// (the owner's rule: every level draws Ultra's picture). What a level drops
// in count it gives back in opacity and width, so the rain is as dense.
export const LEVELS = Object.freeze({ ultra: 1, high: 0.75, mid: 0.45, low: 0.28 });

export function countFor(kind, amount, level = 'high') {
  const f = FALLS[kind];
  const share = LEVELS[level] ?? LEVELS.high;
  const want = f.base * sat(amount) ** 0.7;
  const count = Math.round(want * share);
  // (count × opacity × width held at Ultra's: half opacity there, the rest given back below it)
  const make = 1 / Math.sqrt(share);
  return { count, alpha: Math.min(1, 0.5 * make), width: make, capacity: Math.round(f.base * share) };
}

export function mixOf(s) {
  const out = { rain: 0, snow: 0, hail: 0, dust: 0, ash: 0 };
  if (!s) return out;
  const p = s.precip;
  if (p && p.rate > 0) {
    const amount = sat(Math.log1p(p.rate) / Math.log1p(40));
    out.rain = amount * (p.rain + p.freezing + 0.5 * p.sleet);
    out.snow = amount * (p.snow + 0.25 * p.sleet);
    out.hail = amount * (p.hail + 0.25 * p.sleet);
  } else if (s.kind === 'rain' || s.kind === 'snow') out[s.kind] = sat(s.strength);
  if (s.blowing > 0) out.snow = Math.max(out.snow, sat(s.blowing / 0.02));
  if (s.dust?.load > 0) out.dust = sat(s.dust.load / 0.3);
  else if (s.kind === 'dust') out.dust = sat(s.strength);
  if (s.ash?.load > 0) out.ash = sat(s.ash.load / 0.4);
  else if (s.kind === 'ash') out.ash = sat(s.strength);
  return out;
}
