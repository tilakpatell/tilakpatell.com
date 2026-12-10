// A place's record: every place run on a game (./stage.js's power, deal,
// freeze, find, sequence and climb) runs it again once it's won, and each
// win is a run of { t, stars } kept in `tp-rm-bests` when it beats the best
// (the planets' missions are the pattern: ../../planets/saves.js). Three
// stars: one for the win, one under par, one for a clean run (no hunter
// came for him and nothing went wrong: a wrong Jerry, a set gone dark, a
// fall). The dial shows each place's medal. Pure but for the save; tested
// in Node, the stars and par proved in proofs/Proofs/Records.lean.
//
//   newRun() → run;  tallyRun(run, { phase, dt, seen, hurt }) → run
//   endRun(run, par) → { t, stars }
//   starsOf({ t, par, clean }) → 1 to 3;  medalOf(stars) → 'bronze' | 'silver' | 'gold' | null
//   parOf(d) → seconds, or null for a place with no game;  clockOf(d) → its game's clock, or null
//   rearms(kind, { morty }) → whether a won game is dealt again now
//   readBests() → { [place]: { t, stars } };  writeBest(id, run) → { kept, best }
//   recordLine(run, { kept, best }, par) → what the HUD says of it
//   readSongs() → { [chart]: { score, grade } };  writeSong(chart, { score, grade }) → { kept, best }
//     the song's best on each chart (../games/rhythm.js's CHARTS), kept in `tp-rm-songs` when it scores more

import { local } from '../../../../lib/hooks';
import { better } from '../../planets/saves';

export { better };

export const BESTS_KEY = 'tp-rm-bests'; // { [place]: { t, stars } }
export const SONGS_KEY = 'tp-rm-songs'; // { [chart]: { score, grade } }

// a clocked game's par, as a share of its clock (power's charge, a find's or a sequence's clock)
export const PAR_SHARE = 0.6;
// a replay, its task done, a step harder than the first (./stage.js): power's drain quickening to
// 1 + ramp; a deal's window to push your luck, in seconds; a find's decoys, who share ours's first clue
export const REPLAY = Object.freeze({
  ramp: 0.5,
  push: 6,
  decoys: 2,
  words: {
    bust: 'Cursed: the extras are gone, but what you needed stands',
    banked: (n) => `${n} more kept: the shop shut on a good run`,
  },
});
// the rest, in seconds from the game's start to its win: first guesses from
// the places' distances, to be tuned by play (the hand-off's "Left")
export const PAR = Object.freeze({
  birdworld: 90, // five crystals, two of them up the clay
  fantasy: 45, // the stairs and the beanstalk
  needful: 20, // a look or two and a take
  pluto: 35, // two clean claims of five
  vat: 20, // to the vat behind their backs, and three seconds in it
});

const FRAME = 0.1; // the longest a frame counts for (a hidden tab, a slow one), as the games' own clocks
const KINDS = ['power', 'deal', 'freeze', 'find', 'sequence', 'climb'];
const gameOf = (d) => KINDS.map((k) => d?.[k]).find(Boolean) ?? null;

export function clockOf(d) {
  const g = gameOf(d);
  return g && typeof g.s === 'number' ? g.s : null;
}

// (a ring to hold, ./holds.js: its fill's own time and a quarter more)
export const HOLD_PAR_SHARE = 1.25;
export function parOf(d) {
  if (!gameOf(d)) return d?.hold ? Math.round(HOLD_PAR_SHARE * d.hold.s) : null;
  const clock = clockOf(d);
  return clock ? Math.round(PAR_SHARE * clock) : (PAR[d.id] ?? null);
}

export const starsOf = ({ t, par, clean }) => 1 + (par != null && t <= par ? 1 : 0) + (clean ? 1 : 0);

export const medalOf = (stars) => [null, 'bronze', 'silver', 'gold'][stars] ?? null;

// a run: timed while its game's under way (not waiting to start, not over)
export const newRun = () => ({ t: 0, seen: false, hurt: false });
const UNDER_WAY = new Set(['run', 'in']);
export function tallyRun(r, { phase, dt = 0, seen = false, hurt = false }) {
  if (!UNDER_WAY.has(phase)) return r;
  return { t: r.t + Math.min(Math.max(dt, 0), FRAME), seen: r.seen || seen, hurt: r.hurt || hurt };
}

export const endRun = (r, par) => ({ t: r.t, stars: starsOf({ t: r.t, par, clean: !r.seen && !r.hurt }) });

// a won game dealt again: at once where only a press starts it; a climb once
// he's down off the ledges (standing on the top would win it again at once);
// a freeze, which his first step starts, on the next visit (the place calmed)
export function rearms(kind, { morty = null } = {}) {
  if (kind === 'freeze') return false;
  if (kind === 'climb') return Boolean(morty) && !morty.air && morty.y <= 0.05;
  return true;
}

export function readBests() {
  const all = local.get(BESTS_KEY);
  return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
}

// (kept to a tenth of a second, as it's shown)
export function writeBest(id, run) {
  const all = readBests();
  const r = { t: Math.round(run.t * 10) / 10, stars: run.stars };
  if (!better(r, all[id])) return { kept: false, best: all[id] };
  local.set(BESTS_KEY, { ...all, [id]: r });
  return { kept: true, best: r };
}

const starLine = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const secs = (t) => `${(Math.round(t * 10) / 10).toFixed(1)} s`;
export function recordLine(run, { kept, best }, par) {
  const head = `Run: ${secs(run.t)}, ${starLine(run.stars)}${par != null ? ` (par ${par} s)` : ''}.`;
  return kept || !best ? `${head} A new best.` : `${head} Best: ${secs(best.t)}, ${starLine(best.stars)}.`;
}

export function readSongs() {
  const all = local.get(SONGS_KEY);
  return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
}

// (more points beat the best; as many is no new best)
export function writeSong(chart, { score, grade }) {
  const all = readSongs();
  const was = all[chart];
  if (!Number.isFinite(score) || (was && !(score > was.score))) return { kept: false, best: was ?? null };
  const best = { score, grade };
  local.set(SONGS_KEY, { ...all, [chart]: best });
  return { kept: true, best };
}
