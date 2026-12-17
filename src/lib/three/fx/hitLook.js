// What a bolt and a hit give off, apart from drawing it: the light a bolt in
// flight throws on the hulls it passes, the flash of real light where a bolt
// meets plating (bright at once, gone in a fifth of a second), the sparks a
// hit throws (how many, how fast, how long, cooling from white through orange
// to a dull red as they fly) and what each detail level spends. Pure;
// ./hitFx.js draws it, and the scene's pool of point lights (lib/three/light/
// lightPool.js) lights the hulls with what `glow` hands it.
//
// Light is in the pool's units: a point light's intensity, falling as 1/d²,
// so a strength S lights plating d away as S/d² against the key's 2.35 (an
// engine at full throttle is 0.8·r² of its ship's radius r: spaceLight.js).
//
//   BOLT: a bolt's light { strength, reach }, the same for every bolt (the
//     colour is the bolt's)
//   FLASH: a hit's { life, rise, k (its strength at its peak, of size²),
//     reach (of size), lift (how far off the plating, of size) }
//   flashAt(age) → 0 … 1: how bright a hit's flash is `age` seconds in
//   flashLight(size, age, shield) → { strength, reach } of the flash on a ship
//     `size` across, or null once it is out (a shield's flare is wider and softer)
//   SPARK: a spark's { speed, life, drag, length (seconds of its flight its trail is) }
//   sparkHeat(t) → [r, g, b] of a spark t of the way through its life (HDR, white-hot to dull red)
//   HIT_COST[level], hitCostOf(level): sparks a hit throws, sparks alive at
//     once, the bolts nearest the eye handed to the light pool. Low the same
//     picture, fewer
//   (the curves are proved: proofs/Proofs/HitLook.lean)

export const BOLT = Object.freeze({ strength: 0.03, reach: 1.2 });

export const FLASH = Object.freeze({
  life: 0.22, // seconds
  rise: 0.015, // seconds to its peak
  k: 0.3, // its strength at the peak, of the ship's size²
  reach: 3, // of the ship's size
  lift: 0.25, // off the plating, of the ship's size: it lights the plating round it, not one point white
  shield: 1.6, // a shield's flare reaches this much further, at this much less of the peak (1/shield)
});

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// a quick rise and a fall that is a square of what is left (so it is mostly gone well before its end)
export function flashAt(age) {
  if (!(age >= 0) || age >= FLASH.life) return 0;
  if (age < FLASH.rise) return age / FLASH.rise;
  const left = 1 - (age - FLASH.rise) / (FLASH.life - FLASH.rise);
  return left * left;
}

export function flashLight(size, age, shield = false) {
  const k = flashAt(age);
  if (!(k > 0) || !(size > 0)) return null;
  const wide = shield ? FLASH.shield : 1;
  return { strength: (FLASH.k * size * size * k) / wide, reach: FLASH.reach * size * wide };
}

export const SPARK = Object.freeze({
  speed: [1.2, 3.4], // ship sizes a second
  life: [0.18, 0.55], // seconds
  drag: 2.2, // a second
  length: 1 / 24, // seconds of its flight its trail is
});

// a black body cooling: white-hot (over the bloom), orange, a dull red, out
const HEAT = [
  [0, 6, 5.2, 4],
  [0.2, 4.5, 2.2, 0.6],
  [0.6, 1.6, 0.45, 0.08],
  [1, 0, 0, 0],
];
export function sparkHeat(t, out = [0, 0, 0]) {
  t = clamp01(t);
  let i = 1;
  while (i < HEAT.length - 1 && HEAT[i][0] < t) i++;
  const [t0, ...a] = HEAT[i - 1];
  const [t1, ...b] = HEAT[i];
  const k = (t - t0) / (t1 - t0);
  for (let c = 0; c < 3; c++) out[c] = a[c] + (b[c] - a[c]) * k;
  return out;
}

export const HIT_COST = Object.freeze({
  low: Object.freeze({ sparks: 6, most: 96, bolts: 4 }),
  mid: Object.freeze({ sparks: 10, most: 192, bolts: 6 }),
  high: Object.freeze({ sparks: 16, most: 320, bolts: 10 }),
  ultra: Object.freeze({ sparks: 24, most: 512, bolts: 16 }),
});
export const hitCostOf = (level) => HIT_COST[level] ?? HIT_COST.high;
