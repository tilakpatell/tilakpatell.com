// The Mega Seed rush: Rick's dropped ten Mega Seeds round town (./plan.js's
// SEEDS), and the Mr. Meeseeks at the park's gate wants them back. Talk to
// him (the street's `seeds` action) and the clock starts; walk Morty over
// every seed before it runs out. Out of time, the seeds go back where they
// were and he can be asked again; a rush won is the `seedrush` thing done.
// Pure, stepped every frame by ../street.js; tested in Node.
//
//   newRush() → rush
//   stepRush(rush, { start, at }, dt) → rush   at: Morty's { x, z } on foot in the street, or null
//   rushReadout(rush) → { on, kind, vitals, line }   for the HUD's meter
//   seedsLeft(rush) → the seeds still lying round, for the 3D and the map
//   nearestSeed(rush, at) → the nearest of them, for the map's marker

import { SEEDS } from './plan';

export const RUSH = Object.freeze({
  time: 110, // seconds for all ten (on foot, running, with a breath to spare)
  pick: 1.7, // how near Morty's middle comes to a seed's to pick it up
  low: 0.2, // the share of the clock left at which the meter warns
});

export const WORDS = Object.freeze({
  start: `${SEEDS.length} Mega Seeds round town. Go.`,
  again: 'The clock’s started again.',
  got: (n, of) => `${n} of ${of} Mega Seeds`,
  won: (s) => `Every Mega Seed, with ${s} seconds to spare. The Meeseeks can stop existing now.`,
  lost: (n) => `Out of time with ${n} of ${SEEDS.length}. The seeds are back where they fell; talk to the Meeseeks to go again.`,
});

const ALL = SEEDS.map((s) => s.id);
const BY_ID = new Map(SEEDS.map((s) => [s.id, s]));

export function newRush() {
  return { phase: 'idle', t: 0, left: [], got: 0, tries: 0, events: [] };
}

export const timeLeft = (r) => Math.max(0, RUSH.time - r.t);

export function stepRush(prev, { start = false, at = null } = {}, dt = 1 / 60) {
  const r = { ...prev, events: [] };
  if (r.phase !== 'run') {
    if (!start) return r;
    // (asked again after a rush won or lost: a fresh one)
    Object.assign(r, { phase: 'run', t: 0, left: [...ALL], got: 0, tries: r.tries + 1 });
    r.events.push({ type: 'start', again: r.tries > 1 });
    return r;
  }
  r.t += Math.max(0, dt);
  if (at) {
    const near = r.left.filter((id) => {
      const s = BY_ID.get(id);
      return Math.hypot(s.x - at.x, s.z - at.z) <= RUSH.pick;
    });
    if (near.length) {
      r.left = r.left.filter((id) => !near.includes(id));
      for (const id of near) {
        r.got += 1;
        r.events.push({ type: 'got', id, n: r.got, of: ALL.length });
      }
    }
  }
  if (!r.left.length) {
    r.phase = 'won';
    r.events.push({ type: 'won', spare: Math.floor(timeLeft(r)) });
  } else if (r.t >= RUSH.time) {
    r.phase = 'lost';
    r.events.push({ type: 'lost', got: r.got });
    r.left = [];
  }
  return r;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function rushReadout(r) {
  if (!r || r.phase !== 'run') return { on: false, kind: null, vitals: null, line: '' };
  const left = timeLeft(r);
  const share = left / RUSH.time;
  return { on: true, kind: 'seeds', vitals: { value: Math.round(share * 100), max: 100, low: share < RUSH.low }, line: `${WORDS.got(r.got, ALL.length)} · ${clock(Math.ceil(left))}` };
}

export const seedsLeft = (r) => (r?.phase === 'run' ? r.left.map((id) => BY_ID.get(id)) : []);

export function nearestSeed(r, at) {
  if (!at) return null;
  let best = null;
  for (const s of seedsLeft(r)) if (!best || Math.hypot(s.x - at.x, s.z - at.z) < Math.hypot(best.x - at.x, best.z - at.z)) best = s;
  return best;
}
