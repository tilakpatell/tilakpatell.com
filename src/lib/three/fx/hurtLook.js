// What a hurt ship gives off, apart from drawing it: how much smoke each of
// its systems trails as its health falls, how thick and how dark, when it
// burns, how a puff grows and thins over its life, how much of the ship's
// way it keeps, and what each detail level spends on it. Pure; ./hurtSmoke.js
// draws it.
//
// The health is the combat rules', read, never kept here: the four systems of
// the shared damage contract (engines, wings, guns, shields), each 1 whole to
// 0 gone (lib/combat/flight/shipDamage.js, read through universe/struck.js's
// `damage()` for the ship you fly and a hunter's own), or, until a ship has
// systems, one number for the whole hull (a hunter's `h.hp / h.type.hp`).
// There is no damage table in this file.
//
// Where it comes from: until the parts table lands (a data module keyed by
// src/data/hulls.js's kinds), each system's rough place on the hull's box, as
// shares of its half-size, nose +z (`SITES`): the engines astern, the wings
// abeam (the side by the ship's own seed), the guns ahead, the shields above.
// A hull hurt as one number smokes from where it was last hit when the caller
// knows it, else from astern.
//
//   SYSTEMS, SITES, OUT (each site's outward way), HURT (the thresholds)
//   share(h, below) → 0 at `below` and over, 1 at nothing: how far under
//   hurtOf(src) → { engines, wings, guns, shields }: each 0..1, from the
//     contract's systems ({ engines, … } or { systems: { … } }) or one number
//   smokeOf(h) → null (whole enough) or { rate, density, dark, size, life, fire }:
//     rate puffs a second at Ultra; density 0..1; dark 0 grey wisps to 1
//     black soot; size a puff's radius as a share of the ship's length; life
//     seconds; fire 0..1 (burning under HURT.fire)
//   grow(t) → a puff's radius against its first, t 0..1 of its life
//   thin(t, age) → its density against its most (in over FADE_IN, out over its life)
//   carried(age) → how much of the ship's velocity a puff still has
//   heatAt(age, fire) → how hot it still burns, 0..1
//   HURT_COST[level], costOf(level): what each level spends (puffs alive at
//     once, the share of Ultra's rate, the size that makes up for fewer, the
//     noise's octaves): every level draws the same smoke, Low fewer and bigger
//   (the curves are proved: proofs/Proofs/HurtLook.lean)

export const SYSTEMS = Object.freeze(['engines', 'wings', 'guns', 'shields']);

// a system's rough place on its hull's box, shares of the half-size, nose +z
export const SITES = Object.freeze({
  engines: Object.freeze([0, 0, -0.92]),
  wings: Object.freeze([0.78, 0, -0.1]),
  guns: Object.freeze([0, -0.1, 0.8]),
  shields: Object.freeze([0, 0.6, 0]),
});
// the way out of the hull there (what a puff is thrown along)
export const OUT = Object.freeze({
  engines: Object.freeze([0, 0, -1]),
  wings: Object.freeze([1, 0, 0]),
  guns: Object.freeze([0, 0, 1]),
  shields: Object.freeze([0, 1, 0]),
});

export const HURT = Object.freeze({
  smoke: 0.5, // a system under half its health smokes (the design's §4.3)
  fire: 0.25, // under a quarter it burns
});

export const PUFF = Object.freeze({
  rate: 22, // puffs a second from one site at nothing left, at Ultra
  least: 6, // and just under half
  size: [0.04, 0.085], // a puff's first radius, as a share of the ship's length: wisps to billows
  life: [1.1, 2.8], // seconds
  grow: 2.8, // how much wider it is at the end of its life than its first
  fadeIn: 0.08, // seconds it takes to thicken
  keep: 0.55, // of the ship's velocity it leaves with
  drag: 1.4, // a second: how fast it falls behind
  burn: 0.5, // seconds a burning puff burns
});

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, k) => a + (b - a) * k;

export function share(h, below) {
  if (!(below > 0)) return 0;
  return clamp01((below - h) / below);
}

const health = (x) => (Number.isFinite(x) ? clamp01(x) : 1);

export function hurtOf(src) {
  if (typeof src === 'number') {
    const h = health(src);
    return { engines: h, wings: h, guns: h, shields: h, hull: true };
  }
  const s = src?.systems ?? src ?? {};
  return { engines: health(s.engines), wings: health(s.wings), guns: health(s.guns), shields: health(s.shields), hull: false };
}

export function smokeOf(h) {
  const k = share(health(h), HURT.smoke);
  if (!(k > 0)) return null;
  return {
    rate: lerp(PUFF.least, PUFF.rate, k),
    density: lerp(0.3, 1, k),
    dark: k,
    size: lerp(PUFF.size[0], PUFF.size[1], k),
    life: lerp(PUFF.life[0], PUFF.life[1], k),
    fire: share(health(h), HURT.fire),
  };
}

export const grow = (t) => {
  const u = 1 - clamp01(t);
  return 1 + (PUFF.grow - 1) * (1 - u * u);
};

export const thin = (t, age) => Math.min(1, Math.max(0, age) / PUFF.fadeIn) * (1 - clamp01(t));

export const carried = (age) => PUFF.keep * Math.exp(-PUFF.drag * Math.max(0, age));

export const heatAt = (age, fire) => clamp01(fire) * Math.max(0, 1 - Math.max(0, age) / PUFF.burn);

// what each level spends. Low is the same smoke, fewer and bigger puffs and a
// cheaper noise; nothing is left out. ms: the measured cost of a full pool on
// the owner's desktop, filled in once it is run (scripts/desktop/proof.mjs)
export const HURT_COST = Object.freeze({
  low: Object.freeze({ puffs: 64, rate: 0.3, bigger: 1.6, octaves: 2 }),
  mid: Object.freeze({ puffs: 128, rate: 0.5, bigger: 1.3, octaves: 3 }),
  high: Object.freeze({ puffs: 256, rate: 0.8, bigger: 1.1, octaves: 3 }),
  ultra: Object.freeze({ puffs: 384, rate: 1, bigger: 1, octaves: 4 }),
});

export const costOf = (level) => HURT_COST[level] ?? HURT_COST.high;
