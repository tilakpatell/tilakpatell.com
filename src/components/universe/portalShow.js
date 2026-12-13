// What the map's great gates do on their own, by the clock (tested in Node):
// the Rick portals (sectorPortals.js draws them with it, and oddityScene.js
// has the Curve Rift fling something out as each surge ends) and the
// hyperspace gate to the galaxy (planets.js). Each turns all the time at its
// own pace; every so often it surges: its swirl spins up, its lip swells, its
// light comes up and lightning crackles over it, and as the surge ends it
// spits, a ring of light run out of it. Out of a surge it still crackles now
// and then.
//
// Everything goes by the portals' own clock (scene.js): the quality floor
// never parks it, so a portal on screen never stops. Less motion holds it at
// 0, where nothing surges or crackles. A show starts with the clock: no surge
// before it, and the first a few seconds in, so an arrival sees it at rest.
//
// SHOWS: { rift, back, gate }, each { turn, boost, rush, every, jitter, long, phase, seed }:
//   turn: radians a second, at rest; boost: how much faster at a surge's
//   height; rush: how much faster its goo falls then (as a share of its own
//   pace); every: seconds between surges, give or take jitter; long: how long
//   one lasts; phase: when the first may start; seed: its own dice
// surgeAt(show, t) → 0 … 1, smooth in and out, 1 half way through
// spinAt(show, t) → radians turned: always on, never back, never a jump
// gooAt(show, t) → its goo's own clock: seconds, quicker in a surge
// crackleAt(show, t) → { k, bolt }: lightning, how bright (0 … 1), and which bolt (0 … 1, a new one each strike)
// sinceSurge(show, t) → seconds since the last surge ended (Infinity before the first)
// surgesEnded(show, a, b) → how many ended in (a, b]: the frame's spits
// spatAt(show, t) → 0 … 1: the flare as it spits, gone in a breath

import { seedOf } from './portalSpillPlan';

export const SHOWS = Object.freeze({
  // the Curve Rift, by the Rick and Morty planet: its swirl's old pace at rest (0.5), five times that at a surge's height
  rift: Object.freeze({ turn: 0.5, boost: 2.6, rush: 1.5, every: 16, jitter: 5, long: 3.4, phase: 6, seed: 11 }),
  // the way home, by the Citadel: a little calmer
  back: Object.freeze({ turn: 0.5, boost: 2.2, rush: 1.2, every: 19, jitter: 6, long: 3, phase: 9, seed: 23 }),
  // the hyperspace gate: its tunnel turning, and spinning up as it surges
  gate: Object.freeze({ turn: 0.3, boost: 1.4, rush: 0.8, every: 22, jitter: 7, long: 4, phase: 13, seed: 37 }),
});

const STRIKE = 0.18; // seconds a bolt of lightning lasts
const STRAY = 0.05; // the share of strikes lit out of a surge
const WILD = 0.6; // and how many more at a surge's height
const SPIT = 1.4; // seconds the flare lasts as it spits

// (when surge n starts: its turn, give or take its own throw of the dice)
const startOf = (show, n) => show.phase + n * show.every + show.jitter * seedOf(n, show.seed);
const cycleOf = (show, t) => Math.floor((t - show.phase) / show.every);
// the last surge to have ended by t, -1 for none yet
function lastEnded(show, t) {
  const n = cycleOf(show, t);
  if (n < 0) return -1;
  return startOf(show, n) + show.long <= t ? n : n - 1;
}
// how far through the surge going on at t, or null between
function through(show, t) {
  const n = cycleOf(show, t);
  if (n < 0) return null;
  const u = (t - startOf(show, n)) / show.long;
  return u > 0 && u < 1 ? u : null;
}
// how much surge there has been by t, in surge-seconds at its height: half a
// surge's length for each one over (sin² averages a half), and the part of
// the one going on
function surged(show, t) {
  const u = through(show, t);
  const part = u === null ? 0 : u / 2 - Math.sin(2 * Math.PI * u) / (4 * Math.PI);
  return show.long * (0.5 * (lastEnded(show, t) + 1) + part);
}

export function surgeAt(show, t) {
  const u = through(show, t);
  return u === null ? 0 : Math.sin(Math.PI * u) ** 2;
}

export const spinAt = (show, t) => show.turn * t + show.boost * surged(show, t);
export const gooAt = (show, t) => t + show.rush * surged(show, t);

export function crackleAt(show, t) {
  if (!(t > 0)) return { k: 0, bolt: 0 };
  const slot = Math.floor(t / STRIKE);
  const chance = STRAY + WILD * surgeAt(show, slot * STRIKE);
  if (seedOf(slot, show.seed + 5) >= chance) return { k: 0, bolt: 0 };
  const left = 1 - (t / STRIKE - slot);
  return { k: left ** 1.5 * (0.55 + 0.45 * seedOf(slot, show.seed + 9)), bolt: seedOf(slot, show.seed + 13) };
}

export function sinceSurge(show, t) {
  const n = lastEnded(show, t);
  return n < 0 ? Infinity : t - (startOf(show, n) + show.long);
}

export const surgesEnded = (show, a, b) => (b > a ? lastEnded(show, b) - lastEnded(show, a) : 0);

export function spatAt(show, t) {
  const since = sinceSurge(show, t);
  return since < SPIT ? (1 - since / SPIT) ** 2 : 0;
}
