// The Szechuan sauce rush, in Szechuan Palace (./szechuan.js): everyone in
// there came for the sauce. Talk to the guard (the room's `sauce` action):
// he opens the case and the clock starts; the diners call for sauce a table at a time, faster as
// it runs, each with less patience. Morty fills his hands at the shelf on
// the counter's end by walking up to it (three packets at most) and serves a
// calling table by walking up to it with one. A call left too long is a diner
// who riots: three riots and the guard locks the case, twelve served and it's won (the
// `sauce` thing done). A win's time (its event's `t`, seconds from the case
// opening) is kept on the arcade's board (../arcadeBests.js's `sauce`).
// Pure, stepped every frame by ../interiors/szechuan.js; tested in Node.
//
//   newSauce(seed) → rush
//   stepSauce(rush, { start, at }, dt) → rush   at: Morty's { x, z } in the room, or null
//   sauceReadout(rush) → { on, kind, vitals, line }   for the HUD's meter
//   calling(rush) → the tables calling, each { id, x, z, left, of }, for the 3D
//   sauceGoal(rush) → where the map's marker goes: the shelf with his hands
//     empty, else the calling table with the least patience left

import { SAUCE_SHELF, TABLES } from './szechuan';

export const SAUCE = Object.freeze({
  time: 100, // seconds a rush runs
  carry: 3, // packets in his hands at most
  need: 12, // served, to win
  riots: 3, // riots, to lose
  patience: [16, 9], // seconds a call waits, at the start and by the end
  gap: [4.5, 2.2], // seconds between calls, at the start and by the end
  most: [2, 4], // tables calling at once, at the start and by the end
  first: 1.2, // seconds to the first call
  reach: 1.9, // how near his middle comes to a table's to serve it
  shelf: 1.5, // and to the shelf's spot to fill his hands
  low: 0.2, // the share of the clock left at which the meter warns
});

export const WORDS = Object.freeze({
  start: 'The case is open and the tables are calling. The sauce is at the counter’s east end.',
  again: 'Back on. They’re calling again.',
  took: (n) => `${n} packet${n === 1 ? '' : 's'} of Szechuan sauce`,
  served: (n) => `Served. ${n} of ${SAUCE.need}.`,
  riot: (n) => (n >= SAUCE.riots ? 'A third riot.' : `They gave up on you at that table. ${n} of ${SAUCE.riots} riots.`),
  won: (s) => `Twelve tables served, with ${s} seconds to spare. The guard says he’s never seen the case emptied that fast.`,
  lost: (n) => `The guard locks the case after ${n} served. Talk to him to open it again.`,
  late: (n) => `Out of time after ${n} served. Talk to the guard to go again.`,
});

const lerp = (a, b, k) => a + (b - a) * k;
const BY_ID = new Map(TABLES.map((t) => [t.id, t]));

// a seeded random as a number kept in the rush, so a run plays the same from the same seed
function roll(s) {
  const n = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), 1 | n);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, n];
}

export function newSauce(seed = 7) {
  return { phase: 'idle', t: 0, held: 0, served: 0, riots: 0, calls: [], next: 0, rng: seed | 0, tries: 0, events: [] };
}

export const timeLeft = (r) => Math.max(0, SAUCE.time - r.t);
// how far through the rush (0 to 1), which sets the pace
export const paceOf = (r) => Math.min(1, Math.max(0, r.t / SAUCE.time));

export function stepSauce(prev, { start = false, at = null } = {}, dt = 1 / 60) {
  const r = { ...prev, calls: prev.calls.map((c) => ({ ...c })), events: [] };
  if (r.phase !== 'run') {
    if (!start) return r;
    // (asked again after a rush won or lost: a fresh one)
    Object.assign(r, { phase: 'run', t: 0, held: 0, served: 0, riots: 0, calls: [], next: SAUCE.first, tries: r.tries + 1 });
    r.events.push({ type: 'start', again: r.tries > 1 });
    return r;
  }
  const step = Math.max(0, dt);
  r.t += step;
  const k = paceOf(r);
  if (at) {
    // the shelf fills his hands
    if (r.held < SAUCE.carry && Math.hypot(at.x - SAUCE_SHELF.x, at.z - SAUCE_SHELF.z) <= SAUCE.shelf) {
      r.held = SAUCE.carry;
      r.events.push({ type: 'took', n: r.held });
    }
    // a calling table he's at, served (the nearest, one a step)
    if (r.held > 0) {
      let best = null;
      for (const c of r.calls) {
        const t = BY_ID.get(c.id);
        const d = Math.hypot(at.x - t.x, at.z - t.z);
        if (d <= SAUCE.reach && (!best || d < best.d)) best = { c, d };
      }
      if (best) {
        r.calls = r.calls.filter((c) => c !== best.c);
        r.held -= 1;
        r.served += 1;
        r.events.push({ type: 'served', id: best.c.id, n: r.served });
      }
    }
  }
  // patience runs down; a call that runs out is a riot
  for (const c of r.calls) c.left -= step;
  for (const c of r.calls.filter((o) => o.left <= 0)) {
    r.riots += 1;
    r.events.push({ type: 'riot', id: c.id, n: r.riots });
  }
  r.calls = r.calls.filter((c) => c.left > 0);
  // a new call, from a table not calling
  r.next -= step;
  if (r.next <= 0) {
    const free = TABLES.filter((t) => !r.calls.some((c) => c.id === t.id));
    if (free.length && r.calls.length < Math.round(lerp(SAUCE.most[0], SAUCE.most[1], k))) {
      const [u, rng] = roll(r.rng);
      r.rng = rng;
      const t = free[Math.min(free.length - 1, Math.floor(u * free.length))];
      const of = lerp(SAUCE.patience[0], SAUCE.patience[1], k);
      r.calls.push({ id: t.id, left: of, of });
      r.events.push({ type: 'call', id: t.id });
    }
    r.next = lerp(SAUCE.gap[0], SAUCE.gap[1], k);
  }
  if (r.served >= SAUCE.need) {
    r.phase = 'won';
    r.events.push({ type: 'won', spare: Math.floor(timeLeft(r)), t: Math.round(r.t * 10) / 10 });
  } else if (r.riots >= SAUCE.riots) {
    r.phase = 'lost';
    r.events.push({ type: 'lost', served: r.served });
  } else if (r.t >= SAUCE.time) {
    r.phase = 'lost';
    r.events.push({ type: 'lost', served: r.served, late: true });
  }
  if (r.phase !== 'run') {
    r.calls = [];
    r.held = 0;
  }
  return r;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function sauceReadout(r) {
  if (!r || r.phase !== 'run') return { on: false, kind: null, vitals: null, line: '' };
  const left = timeLeft(r);
  const share = left / SAUCE.time;
  const riots = r.riots ? ` · ${r.riots} riot${r.riots === 1 ? '' : 's'}` : '';
  return { on: true, kind: 'sauce', vitals: { value: Math.round(share * 100), max: 100, low: share < SAUCE.low }, line: `Served ${r.served} of ${SAUCE.need}${riots} · ${clock(Math.ceil(left))}` };
}

export const calling = (r) => (r?.phase === 'run' ? r.calls.map((c) => ({ ...BY_ID.get(c.id), left: c.left, of: c.of })) : []);

export function sauceGoal(r) {
  if (r?.phase !== 'run') return null;
  if (!r.held) return { id: 'sz-shelf', x: SAUCE_SHELF.x, z: SAUCE_SHELF.z };
  let best = null;
  for (const c of calling(r)) if (!best || c.left < best.left) best = c;
  return best ? { id: best.id, x: best.x, z: best.z } : null;
}
