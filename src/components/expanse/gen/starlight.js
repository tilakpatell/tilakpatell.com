// What a star's light makes of the planets round it. A planet's kind goes with how warm its orbit is,
// as a real system's does: scorched worlds close in, rock and desert next, oceans and forests where water
// stays liquid, and past the frost line the giants and the ice. Hotter stars hold their warmth further out.
// Pure (no three.js).
//
// WARM: { [star class]: the distance, in its own star's sizes, of the orbit as warm as Earth's }. Hotter
//   classes reach further: a real star's is with its surface heat squared, pressed here by a square root
//   (sizes, like distances, are pressed in the game), so G's 6.6, M's 3.7, O's 46. The two dead stars are
//   the faint ones they are, so a white dwarf's planets are cold and a neutron star's frozen
// ZONES: [{ zone, upTo: orbit over WARM, weights: { [planet type]: weight } }], innermost first
// DEAD: the classes that are dead stars: nothing alive goes round them, so no ocean and no forest
// GIANT: a giant planet's radius is at most `most` of its star's size, and its least at most `least` of it
// zoneOf(star, orbit) → that row of ZONES
// kindsAt(star, orbit) → PLANET_TYPES as they form there: each row with the zone's weight, a dead star's
//   oceans and forests at none; kindsIn(star, zone), the same for a row of ZONES
// radiusAt(kind, star, v) → a planet's radius for its size draw v in [0, 1): its kind's range, a giant's
//   kept smaller than its star

import { PLANET_TYPES } from "./tables";

export const WARM = Object.freeze({
  O: 46,
  B: 23,
  A: 9.7,
  F: 7.4,
  G: 6.6,
  K: 5.2,
  M: 3.7,
  "white dwarf": 3.2,
  neutron: 0.5,
});

// (Sol, in these sizes: Mercury 0.6, Venus 0.85, Earth 1, Mars 1.25, Jupiter 2.3, Saturn 3.1, Uranus 4.4)
export const ZONES = Object.freeze([
  { zone: "scorched", upTo: 0.6, weights: { lava: 6, rock: 3, desert: 1, gas: 1 } },
  { zone: "hot", upTo: 0.85, weights: { rock: 4, desert: 4, lava: 1.5, gas: 0.6 } },
  { zone: "temperate", upTo: 1.3, weights: { ocean: 3, forest: 2.5, desert: 2, rock: 2.5, gas: 0.3 } },
  { zone: "cool", upTo: 1.75, weights: { rock: 4, desert: 2.5, ice: 2.5, gas: 0.5 } },
  { zone: "giants", upTo: 4, weights: { gas: 5, ringed: 2.5, ice: 2, rock: 1 } },
  { zone: "far", upTo: Infinity, weights: { ice: 5, gas: 2.5, ringed: 1.5, rock: 0.5 } },
]);

export const DEAD = new Set(["white dwarf", "neutron"]);
export const GIANT = Object.freeze({ least: 0.45, most: 0.6 });
const GIANTS = new Set(["gas", "ringed"]);

export const zoneOf = (star, orbit) => {
  const x = orbit / (star.size * (WARM[star.class] ?? WARM.G));
  for (const z of ZONES) if (x < z.upTo) return z;
  return undefined;
};

// (one list a zone and a kind of star, made once: weighted reads it every planet)
const KINDS = { live: new Map(), dead: new Map() };
export function kindsIn(star, zone) {
  const dead = DEAD.has(star.class);
  const lists = dead ? KINDS.dead : KINDS.live;
  let list = lists.get(zone);
  if (!list) {
    list = PLANET_TYPES.map((k) => ({ ...k, weight: dead && (k.type === "ocean" || k.type === "forest") ? 0 : (zone.weights[k.type] ?? 0) }));
    lists.set(zone, list);
  }
  return list;
}
export const kindsAt = (star, orbit) => kindsIn(star, zoneOf(star, orbit));

export function radiusAt(kind, star, v) {
  const lo = Math.min(kind.radius[0], GIANT.least * star.size);
  const hi = Math.min(kind.radius[1], GIANT.most * star.size);
  return GIANTS.has(kind.type) ? Math.round(lo + v * (hi - lo)) : Math.round(kind.radius[0] + v * (kind.radius[1] - kind.radius[0]));
}
