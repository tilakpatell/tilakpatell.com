// A seeded random source (mulberry32, the same as the trench run's), so a game
// replays the same way from the same seed and its rules can be tested.
import { seeded } from '../../../lib/seeded';

export const rng = (seed) => seeded((seed >>> 0) + 0x9e3779b9);

export const range = (r, lo, hi) => lo + r() * (hi - lo);
export const pick = (r, list) => list[Math.floor(r() * list.length)];
export const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
