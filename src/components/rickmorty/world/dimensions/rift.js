// The Rift of the day: one place a day, chosen by the date, with one twist
// on its game, and a streak for days won in a row. Its places are the ten
// whose game has a clock or a ring (power's, a find's, a sequence's; ./holds.js's):
// a clocked one runs on a short clock, a ring's hunters come out twice as
// fast. Everyone sees the same place and twist on the same day, its deal
// seeded by the day too (./stage.js's seed), so a day's Rift is one run to
// beat. Every place is open after the story (the Encore tab shows the Rift:
// ../../adventure/).
//
//   dayKey(date) → 'YYYY-MM-DD', the visitor's own day
//   riftOf(day) → { day, place, modifier: { id, name, line }, seed }
//   readRift() → { last, streak, best }   (`tp-rm-rift`; an empty one on a first visit)
//   winRift(day) → { streak, best, kept }   a win on `day`: counted once a day, the streak
//     going on from yesterday's and starting again at one after a day missed
//   CLOCK_SHARE, RELEASE_PACE: the twists, as the stage applies them

import { local } from '../../../../lib/hooks';
import { seeded } from '../../../../lib/seeded';
import { HOLDS } from './holds';

export const RIFT_KEY = 'tp-rm-rift'; // { last: 'YYYY-MM-DD', streak, best }

export const CLOCK_SHARE = 0.7; // a short clock: seven tenths of the game's own
export const RELEASE_PACE = 2; // a ring's hunters out at twice the pace

export const MODIFIERS = Object.freeze({
  short: { id: 'short', name: 'A short clock', line: 'Rift of the day: the clock’s short here today' },
  swarm: { id: 'swarm', name: 'Hunters out early', line: 'Rift of the day: they’ll be on you twice as fast today' },
});

// the places, in the dial's order: the clocked games and the rings
export const RIFT_PLACES = Object.freeze([
  ['microverse', 'short'],
  ['jerryboree', 'short'],
  ['gearworld', 'short'],
  ['heistcon', 'short'],
  ['cablestudio', 'short'],
  ...Object.keys(HOLDS).map((id) => [id, 'swarm']),
]);

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// a day's number, from its key (FNV-1a), the same for everyone
function hashDay(day) {
  let h = 0x811c9dc5;
  for (const c of String(day)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return h | 0;
}

export function riftOf(day) {
  const seed = hashDay(day);
  const pick = Math.floor(seeded(seed)() * RIFT_PLACES.length);
  const [place, m] = RIFT_PLACES[Math.min(RIFT_PLACES.length - 1, pick)];
  return { day, place, modifier: MODIFIERS[m], seed };
}

// the day before a 'YYYY-MM-DD' (its date at noon, so no clock change is a day)
export function dayBefore(day) {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(y, m - 1, d, 12);
  t.setDate(t.getDate() - 1);
  return dayKey(t);
}

export function readRift() {
  const r = local.get(RIFT_KEY);
  return r && typeof r === 'object' && !Array.isArray(r) ? { last: r.last ?? null, streak: r.streak ?? 0, best: r.best ?? 0 } : { last: null, streak: 0, best: 0 };
}

export function winRift(day) {
  const was = readRift();
  if (was.last === day) return { streak: was.streak, best: was.best, kept: false };
  const streak = was.last && was.last === dayBefore(day) ? was.streak + 1 : 1;
  const best = Math.max(was.best, streak);
  local.set(RIFT_KEY, { last: day, streak, best });
  return { streak, best, kept: true };
}

export const riftWonLine = ({ streak }) => (streak > 1 ? `The Rift of the day is closed: ${streak} days running` : 'The Rift of the day is closed. Come back tomorrow for the next');
