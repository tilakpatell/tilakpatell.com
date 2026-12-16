// What comes out of the Curve Rift's portal, as numbers (portalSpill.js
// draws it; tested in Node). The portal is every dimension's back door, and
// it leaks: a steady trickle of somebody's things (a couch, a telly still
// on, a flask, a pickle, a box with a button on it, a mailbox), and now and
// then a ship that has taken a wrong turn. The way home by the Citadel leaks
// too, slower and its own: the Citadel's things (a plumbus, a box of Simple
// Rick's wafers, a dropped portal gun, a flask, a box) and its own traffic.
//
// Everything is in the portal's own radii, in the frame its face is drawn
// in: +x across, +y up, +z out of the face toward whoever is looking.
//
// THINGS, SHIPS: the rift's kinds (a thing is one of portalSpillProps.js's;
//   a ship is one of the fleet's built kinds, trafficModels.js); HOME_THINGS,
//   HOME_SHIPS the way home's; ALL_THINGS, ALL_SHIPS every kind there is
// RIFT_THINGS: what the rift's trickle throws: THINGS and the nine models
//   (MODEL_KINDS, drawn as models; not in ALL_THINGS, which is the built ones)
// SPILL: how often each comes, how long it lasts, how many at once
// TRICKLES: { rift, home }, each { things, ships, thing, ship }: a portal's
//   own kinds, and seconds between one of its things and the next, and
//   between its ships
// thingsAt(t, most, trickle = rift) → what each of the pool's `most` places
//   holds now: { slot, kind, age } (age 0 … 1) or null
// shipAt(t, trickle = rift) → { slot, kind, age } or null
// thingPath(seed, age, eye, r), shipPath(seed, age) → where one is (a thing NEAR's share of the time flung
//   past the eye, `eye` radii off, when it is near enough; `r` the portal's radius in map units), how grown, how
//   much of the portal's goo is still on it

import { MODEL_KINDS } from './portalSpillModels';

export const THINGS = Object.freeze(['couch', 'telly', 'flask', 'pickle', 'box', 'mailbox']);
// (and with the rift's things, the nine models beside them: portalSpillModels.js)
export const RIFT_THINGS = Object.freeze([...THINGS, ...MODEL_KINDS]);
export const SHIPS = Object.freeze(['meeseeks', 'gromflomite', 'zigerion', 'squanchship', 'saucer', 'mortyfighter']);
export const HOME_THINGS = Object.freeze(['plumbus', 'wafers', 'portalgun', 'flask', 'box']);
export const HOME_SHIPS = Object.freeze(['mortyfighter', 'saucer', 'meeseeks']);
export const ALL_THINGS = Object.freeze([...new Set([...THINGS, ...HOME_THINGS])]);
export const ALL_SHIPS = Object.freeze([...new Set([...SHIPS, ...HOME_SHIPS])]);

// how far across the face a thing is ever flung, in radii (the test holds it short of the Rick and Morty planet)
export const REACH = 3.4;
// A share of the things is flung at whoever is looking and goes past them, a few ship lengths off: at its
// true size a couch is a fifth of a ship, and from where the Rift's face is seen whole it would be a speck.
// share: how many of them; miss: how far off the eye they pass, in map units (a ship is about 0.26); within:
// only when the eye is this many radii from the portal or nearer (further off, the fling would be a blur);
// at: how far through its flight it passes the eye.
export const NEAR = Object.freeze({ share: 0.5, miss: Object.freeze([0.35, 1.1]), within: 30, at: 0.72 });

export const SPILL = Object.freeze({
  see: 9000, // how near the camera has to be for any of it to be drawn (map units)
  thing: Object.freeze({ every: 2.8, life: 16, most: 6, mostSmall: 3, size: Object.freeze([0.4, 0.72]) }),
  ship: Object.freeze({ every: 17, life: 12, size: Object.freeze([0.6, 0.9]) }),
});

export const TRICKLES = Object.freeze({
  rift: Object.freeze({ things: RIFT_THINGS, ships: SHIPS, thing: SPILL.thing.every, ship: SPILL.ship.every }),
  // the way home: calmer, as its show is (portalShow.js's SHOWS.back)
  home: Object.freeze({ things: HOME_THINGS, ships: HOME_SHIPS, thing: 4.6, ship: 31 }),
});

const TAU = Math.PI * 2;
// the same number, 0 … 1, for the same slot and which (the same spill for every visitor)
export function seedOf(n, k = 0) {
  let h = (Math.imul(n | 0, 0x9e3779b1) ^ Math.imul((k + 1) | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const pick = (list, n, k) => list[Math.min(list.length - 1, Math.floor(seedOf(n, k) * list.length))];
const smooth = (a, b, x) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export function thingsAt(t, most = SPILL.thing.most, trickle = TRICKLES.rift) {
  const { life } = SPILL.thing;
  // (a smaller pool is fed slower, so no place is asked for two at once)
  const every = Math.max(trickle.thing, life / most);
  const now = Math.floor(t / every);
  const out = [];
  for (let j = 0; j < most; j++) {
    const slot = now - ((((now - j) % most) + most) % most);
    const age = (t - slot * every) / life;
    out.push(slot >= 0 && age >= 0 && age < 1 ? { slot, kind: pick(trickle.things, slot, 7), age } : null);
  }
  return out;
}

export function shipAt(t, trickle = TRICKLES.rift) {
  const { life } = SPILL.ship;
  const every = trickle.ship;
  const slot = Math.floor(t / every);
  const age = (t - slot * every) / life;
  return slot >= 0 && age < 1 ? { slot, kind: pick(trickle.ships, slot, 9), age } : null;
}

// A thing: squeezed out near the middle of the face with a pop, flung out
// and across, quick at first and slowing, carried a little way round by the
// swirl, tumbling; the goo dries off it; and at the end it fizzles away.
export function thingPath(seed, age, eye = Infinity, r = 1) {
  if (seedOf(seed, 8) < NEAR.share && eye <= NEAR.within) return pastPath(seed, age, eye, r);
  const a = seedOf(seed, 1) * TAU;
  const reach = 1.8 + seedOf(seed, 2) * (REACH - 1.8); // (well out past the lip, and short of the planet the Curve Rift's portal stands beside: REACH, below)
  const out = 0.4 + seedOf(seed, 3) * 1.4; // (toward whoever is looking, but not into their face)
  const from = 0.25 * seedOf(seed, 5);
  const e = 1 - (1 - age) ** 2.2;
  const round = a + (seedOf(seed, 4) - 0.5) * 1.6 * e;
  const d = from + (reach - from) * e;
  const [least, most] = SPILL.thing.size;
  const pop = age < 0.06 ? age / 0.06 : 1 + 0.3 * Math.exp(-(age - 0.06) * 40);
  return {
    at: [Math.cos(round) * d, Math.sin(round) * d, 0.04 + out * e],
    turn: [1, 2, 3].map((k) => (seedOf(seed, 10 + k) - 0.5) * 12 * age + seedOf(seed, 20 + k) * TAU),
    size: least + (most - least) * seedOf(seed, 6),
    grown: pop * smooth(1, 0.85, age),
    goo: Math.max(0, 1 - age / 0.14),
  };
}

// One flung at the eye (`eye` radii off along +z, the portal's own frame turned to face it when the thing
// came out): straight out of the middle of the face, passing `miss` map units off the eye at NEAR.at of its
// life and on past it, slowing as it goes; tumbling, the goo drying off it, as the others.
function pastPath(seed, age, eye, r) {
  const a = seedOf(seed, 1) * TAU;
  const miss = (NEAR.miss[0] + seedOf(seed, 2) * (NEAR.miss[1] - NEAR.miss[0])) / r;
  const from = [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.04];
  const by = [Math.cos(a) * miss, Math.sin(a) * miss, eye];
  // (e: how far along, 1 at the eye: quick out of the portal, easing as it nears and passes)
  const e = (1 - (1 - age) ** 2.2) / (1 - (1 - NEAR.at) ** 2.2);
  const [least, most] = SPILL.thing.size;
  const pop = age < 0.06 ? age / 0.06 : 1 + 0.3 * Math.exp(-(age - 0.06) * 40);
  return {
    at: [0, 1, 2].map((k) => from[k] + (by[k] - from[k]) * e),
    turn: [1, 2, 3].map((k) => (seedOf(seed, 10 + k) - 0.5) * 12 * age + seedOf(seed, 20 + k) * TAU),
    size: least + (most - least) * seedOf(seed, 6),
    grown: pop * smooth(1, 0.85, age),
    goo: Math.max(0, 1 - age / 0.14),
    near: true,
  };
}

// A ship: it noses out slowly, hangs a breath as if looking about, then is
// away, faster and faster, the way it was pointing: across the face and out
// toward whoever is looking, never back into it.
export function shipPath(seed, age) {
  const a = seedOf(seed, 1) * TAU;
  const tilt = 0.35 + seedOf(seed, 2) * 0.4;
  const dir = [Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt)];
  const far = age < 0.3 ? 0.9 * smooth(0, 0.3, age) : 0.9 + ((age - 0.3) / 0.7) ** 2.2 * 14;
  const [least, most] = SPILL.ship.size;
  return {
    at: dir.map((c) => c * far),
    dir,
    // (shaken as it comes through, steady once it is out)
    roll: Math.sin(age * 60) * 0.3 * Math.max(0, 1 - age / 0.3),
    size: least + (most - least) * seedOf(seed, 6),
    grown: Math.min(1, age / 0.12) * smooth(1, 0.9, age),
    goo: Math.max(0, 1 - age / 0.3),
  };
}
