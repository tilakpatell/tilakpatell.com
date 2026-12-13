// The arcade's bests (tp-c137-arcade): C-137's games that end in a number
// the town threw away once said, kept and shown on the arcade's high-score
// board (./arcadeBoard.js) with a medal each. The chase's time and the
// sewer's (seconds, the least is best), the pond's most skips and the quiz's
// most right, and the Szechuan sauce rush's time to twelve served. A run is kept over what's kept now, read fresh, so another
// tab's best isn't lost. Pure over a store as lib/hooks.js's `local` is:
// get(key, fallback), set(key, value). The marks' order (a better run never
// a lesser medal) and the sewer's gold within reach are proved in
// proofs/Proofs/Bests.lean.
//
//   arcadeBests(store) → {
//     read() → { [game]: best }, the games it knows and the numbers that make sense
//     keep(game, value, path) → { kept, best, was }   kept when it beats the best, or there's none
//       (the chase's path, kept with its best as the ghost's: tp-c137-ghost)
//     ghost() → { t, path } of the chase's best, or null
//   }
//   rankOf(game, value) → 0 to 3, the marks it meets;  medalOf(game, value) → 'bronze' | 'silver' | 'gold' | null
//   sewerFloor() → the sewer's fastest run, unbitten, in seconds
//   keepBest(game, value) → keep() on the browser's own store (the pond's, in ./street.js)
//   keptSaid(store, game, value) → { kept, line }   kept, and the run and its best in a line
//   shownOf(game, value) → the number as the board says it;  bestLine(game, kept) → what an end card says of it

import { local } from '../../../lib/hooks';
import { TUNING as SEWER } from './sewer/rules';

export const ARCADE = 'tp-c137-arcade';
export const GHOST = 'tp-c137-ghost'; // the chase's best run's path, { t, path } (./games/chase.js's ghostAt)

// low: the least wins (a time, kept to a tenth); otherwise the most (a count,
// whole). marks: [bronze, silver, gold], in order. Plumbus Smash's bronze is
// its win; silver and gold an endless run's, to be tuned by play. The chase's and the
// sewer's bronze is any win; their silver and gold are first guesses from
// the courses (the chase's six rings are about 340 m apart at the cruiser's
// 22 m/s; the sewer's floor is sewerFloor(), about 39 s), to be tuned by
// play (the hand-off's "Left").
export const BESTS = Object.freeze({
  chase: { name: 'CHASE', low: true, unit: 's', marks: [Infinity, 45, 30] },
  sewer: { name: 'SEWER', low: true, unit: 's', marks: [Infinity, 48, 42] },
  pond: { name: 'POND', low: false, unit: 'skips', marks: [5, 6, 7] },
  quiz: { name: 'QUIZ', low: false, unit: '/10', marks: [7, 9, 10] },
  // Plumbus Smash's score, won (10,000) or played on past it (./games/cabinet.js's endless run)
  plumbus: { name: 'PLUMBUS', low: false, unit: 'pts', marks: [10000, 20000, 40000] },
  // the two canvas cabinets (./games/Arcade.jsx) stop at their high score,
  // so every win scores about the same: their best is the lives left at a
  // win, gold a run without a life lost
  mortyball: { name: 'MORTYBALL', low: false, unit: 'lives', marks: [1, 2, 3] },
  crush: { name: 'CRUSH', low: false, unit: 'lives', marks: [1, 2, 3] },
  // the Szechuan sauce rush (./town/sauce.js): seconds from the case opening to
  // twelve served, bronze any win. Its calls come no faster than one served at
  // 45.2 s by a player who never has to walk (SAUCE_FLOOR), so silver and gold
  // are first guesses past that, to be tuned by play
  sauce: { name: 'SAUCE', low: true, unit: 's', marks: [Infinity, 70, 55] },
});
// the rush's fastest win, its calls answered the moment each comes (town/sauce.test.js measures it)
export const SAUCE_FLOOR = 45.2;

const MEDALS = [null, 'bronze', 'silver', 'gold'];

const clean = (id, v) => {
  const g = BESTS[id];
  const n = typeof v === 'number' ? v : NaN;
  if (!g || !Number.isFinite(n) || n < 0) return null;
  return g.low ? Math.round(n * 10) / 10 : Math.floor(n);
};

const beats = (id, a, b) => b == null || (BESTS[id].low ? a < b : a > b);

export function rankOf(id, v) {
  const g = BESTS[id];
  if (!g || typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return g.marks.filter((m) => (g.low ? v <= m : v >= m)).length;
}

export const medalOf = (id, v) => MEDALS[rankOf(id, v)];

export const sewerFloor = () => (SEWER.goal / (SEWER.top - SEWER.speed)) * Math.log(SEWER.top / SEWER.speed);

export function arcadeBests(store) {
  const read = () => {
    const all = store.get(ARCADE, {});
    if (!all || typeof all !== 'object' || Array.isArray(all)) return {};
    const out = {};
    for (const id of Object.keys(BESTS)) {
      const v = clean(id, all[id]);
      if (v != null && v === all[id]) out[id] = v;
    }
    return out;
  };
  const keep = (id, value, path) => {
    const v = clean(id, value);
    const all = read();
    const was = all[id] ?? null;
    if (v == null || !beats(id, v, was)) return { kept: false, best: was, was };
    store.set(ARCADE, { ...all, [id]: v });
    if (id === 'chase' && Array.isArray(path) && path.length) store.set(GHOST, { t: v, path });
    return { kept: true, best: v, was };
  };
  const ghost = () => {
    const g = store.get(GHOST, null);
    const ok = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
    return g && Array.isArray(g.path) && g.path.length && g.path.every(ok) && g.t === read().chase ? g : null;
  };
  return { read, keep, ghost };
}

export const keepBest = (id, value, path) => arcadeBests(local).keep(id, value, path);

export function shownOf(id, v) {
  if (v == null) return '—';
  const g = BESTS[id];
  if (g.low) return `${v.toFixed(1)} s`;
  if (g.unit === 'pts') return v.toLocaleString('en-GB');
  if (g.unit === 'lives') return `${v} ${v === 1 ? 'life' : 'lives'} left`;
  return g.unit === 'skips' ? `${v} ${v === 1 ? 'skip' : 'skips'}` : `${v} of 10`;
}

// what an end card says of a run once keep() has had it
export function bestLine(id, { kept, best }) {
  if (best == null) return '';
  const m = medalOf(id, best);
  return kept ? `A new best${m ? `, and ${m} on the arcade’s board` : ''}.` : `Your best: ${shownOf(id, best)}${m ? `, ${m}` : ''}.`;
}

export function keptSaid(store, id, value) {
  const r = arcadeBests(store).keep(id, value);
  const v = BESTS[id] ? (BESTS[id].low ? Math.round(value * 10) / 10 : Math.floor(value)) : null;
  return { kept: r.kept, line: r.best == null ? '' : `${shownOf(id, v)}. ${bestLine(id, r)}` };
}
