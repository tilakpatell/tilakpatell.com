// Snow in the air on a snow world the flight draws itself (Hoth), the rules:
// how much falls, how hard the wind blows and gusts, how much snow it lifts
// off the ground, how high that spindrift reaches, and what each level draws.
// Pure; drawn by ./snowAir.js.
//
// The physics, roughly, from the blowing-snow literature (Li and Pomeroy
// 1997; Pomeroy and Gray 1990): dry snow starts to drift at about 5 m/s of
// wind at 10 m, the mass it carries grows near the cube of the wind past
// that, and nearly all of it stays in the lowest metre or two, its density
// falling off with height (a scale height of a few decimetres, deeper in a
// stronger wind). Flakes fall at about a metre a second and go with the wind.
//
//   AIR: the worlds this draws, by id: { fall 0…1 (how hard it snows), wind (m/s at 10 m), heading (rad) }
//   airOf(spec) → { fall, wind, heading } | null
//   windNow(air, t) → m/s: the wind with its gusts, the same at the same second
//   driftOf(wind) → 0…1: how much snow the wind lifts off the ground
//   driftHeight(wind) → m: the spindrift's scale height
//   LEVELS: each level's counts; sizeScale(level, part) → how much bigger each is drawn for fewer

// Hoth: a hard polar wind and snow most of the time, its gusts lifting the snow into drift.
// (the heading: the ground's own ripples' wind, planetTables' SITE_GROUND.hoth)
export const AIR = { hoth: { fall: 0.5, wind: 12 } };

export function airOf(spec) {
  const a = spec && AIR[spec.id];
  if (!a) return null;
  return { fall: a.fall, wind: a.wind, heading: spec.ground?.wind ?? 0 };
}

// gusts: three slow waves of incommensurate periods (tens of seconds), never below half the mean
export function windNow(air, t) {
  const g = 0.22 * Math.sin(t / 17.3) + 0.14 * Math.sin(t / 7.1 + 1.3) + 0.08 * Math.sin(t / 2.9 + 4.1);
  return Math.max(0.5 * air.wind, air.wind * (1 + g));
}

// none below 5 m/s, then the cube of the excess, all of it by 15 m/s
export function driftOf(wind) {
  const x = Math.max(0, Math.min(1, (wind - 5) / 10));
  return Math.min(1, x * x * x * 3.2);
}

export const driftHeight = (wind) => 0.25 + 0.045 * Math.max(0, wind);

// what each level draws (near flakes, mid, far; the spindrift's grains and its veils):
// fewer on a lower level, each drawn bigger by the square root so the same share of the air is snow
export const LEVELS = {
  ultra: { near: 5000, mid: 4000, far: 3200, grains: 9000, veils: 900 },
  high: { near: 4000, mid: 3200, far: 2600, grains: 7000, veils: 700 },
  mid: { near: 2600, mid: 2000, far: 1600, grains: 4200, veils: 480 },
  low: { near: 1600, mid: 1300, far: 1000, grains: 2600, veils: 320 },
};
export function sizeScale(level, part) {
  const l = LEVELS[level] ?? LEVELS.high;
  return Math.sqrt(LEVELS.ultra[part] / l[part]);
}
