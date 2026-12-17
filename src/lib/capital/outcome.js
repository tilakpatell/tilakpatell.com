// How a capital engagement goes and how it ends (the engagement's design, 2026-12-17, §3 and §4:
// docs/superpowers/specs/2026-12-17-capital-engagement-design.md). Pure, no three.js; metres and
// seconds in space. The fight steps it once a frame with what it sees; it answers with the phase, the
// end once there is one, and the events that say so.
//
//   ENGAGE: { sight, range, breakOff, hold, abandon }   metres and seconds: sight, inside which an enemy
//     capital is in the engagement; range, inside which the heavy guns fight (a heavy bolt at 600 m/s
//     takes 13 s); breakOff and hold, how far from every enemy capital still fighting the ship must be,
//     and for how long, to have broken off; abandon, how long a lost ship still launches (the way off)
//   ENDS: { won, lost, 'broken-off' } → { fire, recall, crews, alarm, standDown }   what each end leaves
//     true: whether the guns still fire, whether the bay recalls its squadrons, the repair crews, the
//     alarm, and the seconds before it stands down (null: it never does)
//   shipLost({ systems, broken = [], sections = 3 }) → null | 'sections' | 'systems'
//     two of three hull sections broken (a share of two thirds, rounded down, of however many it has),
//     or every core system (./systems.js's CORE) out at once
//   createOutcome() → state { phase, end, far, seen }
//     phase: 'quiet' | 'approach' | 'exchange' | 'decision' | 'ended'; end: null | { how, why, t }
//   stepOutcome(state, { t, dt, at, capitals: [{ id, at, state }], lost }) → { state, events }
//     at: the flown ship, in space; capitals: the enemy's, each 'fighting' | 'struck' | 'withdrawn'
//     (a capital once seen and gone from the list has broken up); lost: shipLost's answer.
//     events: { type: 'phase', t, from, to } and once { type: 'fight-end', t, how, why, ship: 'flown' }
//     how: 'lost' (why: shipLost's), 'won' (why: how the last enemy capital went: 'struck', 'withdrawn',
//     'broken'), 'broken-off' (why: 'range'). Ended, it stays ended.
//   systemChanges(before, after, { t, ship, side }) → [{ type: 'system-out' | 'system-back', t, ship, side, system }]
//   alarmAfter(end, t) → null | 'none' | 'alert' | 'red'   the alarm an end leaves at time t (null: no
//     end, the systems' own alarm stands): its ENDS alarm, 'none' once its standDown has passed
//   refusal(end, type, t) → null | 'lost' | 'ended'   an order of ./orders.js's refused by the end:
//     a lost ship takes no order but a launch, and that only for `abandon` seconds; a fight won or broken
//     off fires no more ('fire', 'attack')
import { CORE } from './systems';

export const ENGAGE = Object.freeze({ sight: 20000, range: 8000, breakOff: 25000, hold: 20, abandon: 90 });

export const ENDS = Object.freeze({
  won: Object.freeze({ fire: false, recall: true, crews: 4, alarm: 'alert', standDown: 60 }),
  'broken-off': Object.freeze({ fire: false, recall: true, crews: 2, alarm: 'alert', standDown: 60 }),
  lost: Object.freeze({ fire: false, recall: false, crews: 0, alarm: 'red', standDown: null }),
});

export function shipLost({ systems, broken = [], sections = 3 } = {}) {
  if (sections > 0 && broken.length >= Math.max(1, Math.floor((sections * 2) / 3))) return 'sections';
  const core = Object.keys(CORE).filter((id) => systems?.[id]);
  if (core.length && core.every((id) => systems[id].out)) return 'systems';
  return null;
}

export const createOutcome = () => ({ phase: 'quiet', end: null, far: 0, seen: {} });

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function stepOutcome(state, { t = 0, dt = 0, at = [0, 0, 0], capitals = [], lost = null } = {}) {
  if (state.end) return { state, events: [] };
  const seen = { ...state.seen };
  let last = null;
  const here = new Set();
  for (const c of capitals) {
    here.add(c.id);
    const was = seen[c.id];
    if (was === 'fighting' && c.state !== 'fighting' && !last) last = c.state;
    seen[c.id] = c.state;
  }
  for (const [id, was] of Object.entries(seen)) {
    if (here.has(id) || was === 'broken') continue;
    if (was === 'fighting' && !last) last = 'broken';
    seen[id] = 'broken';
  }
  const fighting = capitals.filter((c) => c.state === 'fighting');
  const near = fighting.reduce((d, c) => Math.min(d, dist(c.at, at)), Infinity);
  const ever = Object.keys(seen).length > 0;
  const decided = Object.values(seen).some((s) => s !== 'fighting');
  const far = ever && fighting.length && near > ENGAGE.breakOff ? state.far + Math.max(0, dt) : 0;

  let end = null;
  if (lost) end = { how: 'lost', why: lost, t };
  else if (ever && !fighting.length) end = { how: 'won', why: last ?? 'broken', t };
  else if (far >= ENGAGE.hold) end = { how: 'broken-off', why: 'range', t };

  const phase = end ? 'ended' : near > ENGAGE.sight ? 'quiet' : decided ? 'decision' : near <= ENGAGE.range ? 'exchange' : 'approach';
  const events = [];
  if (phase !== state.phase) events.push({ type: 'phase', t, from: state.phase, to: phase });
  if (end) events.push({ type: 'fight-end', t, how: end.how, why: end.why, ship: 'flown' });
  return { state: { phase, end, far, seen }, events };
}

export function systemChanges(before, after, { t = 0, ship = 'flown', side = 'ours' } = {}) {
  if (!before || !after) return [];
  const out = [];
  for (const [id, s] of Object.entries(after)) {
    const was = before[id];
    if (!was || was.out === s.out) continue;
    out.push({ type: s.out ? 'system-out' : 'system-back', t, ship, side, system: id });
  }
  return out;
}

export function alarmAfter(end, t) {
  const rule = end ? ENDS[end.how] : null;
  if (!rule) return null;
  return rule.standDown != null && t - end.t >= rule.standDown ? 'none' : rule.alarm;
}

const GUNS = new Set(['fire', 'attack']);

export function refusal(end, type, t) {
  if (!end) return null;
  if (end.how === 'lost') return type === 'launch' && t - end.t < ENGAGE.abandon ? null : 'lost';
  return GUNS.has(type) ? 'ended' : null;
}
