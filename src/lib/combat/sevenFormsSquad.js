// Several opponents at once: they take turns, hold places round the player and
// cover one another. Only one holding a turn starts a strike. The turns are
// the living cast's hit budget's numbers (src/lib/npc/pressure.js's LEVELS
// and waitFor): a melee share of its tokens, its settle before the first
// strike and its base wait between two strikes, so a player who keeps
// dodging (its `jinking`) is pressed less often. One who covers takes a turn
// at once from a holder that is not striking. Places: holders where their
// form's strike can start and step in to the touch, the rest on a ring, all
// over the player's front, a flanker alone behind. Pure. The design's section
// 5 (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md) and the
// review's point 7; proofs/Proofs/SaberTurns.lean.
//
//   SQUAD                              the rings (m), the gaps (°), the front and the back (° from the player's facing)
//   strikePlace(form) → m              where a holder stands to strike
//   createSquad({ level?, now? }) → sq    sq.tokens, sq.holders (a Set)
//   want(sq, id, now, { priority?, attacking? }) → holds a turn (asking queues it)
//   mayStrike(sq, id, now) → bool      holds a turn, the settle is past and the gap since the last strike
//   started(sq, id, now, { dodging? })  a strike began: the next waits waitFor(base, …)
//   release(sq, id)                    its chain ended: the turn passes on
//   places(sq, player { pos, yaw }, members [{ id, pos, form, flank? }], bounds?) → Map id → { pos, ring, angle }

import { LEVELS as PRESSURE, waitFor } from '../npc/pressure.js';
import { meleeTokens } from './sevenFormsCast.js';
import { PACE } from './sevenFormsFight.js';
import { inBounds } from './sevenFormsMotion.js';

export const SQUAD = Object.freeze({
  // a holder stands at this share of its form's start range, so a step brings the blade to the touch
  placeShare: 0.9,
  wait: 4.2,
  far: 5.6,
  strikeGap: 45,
  strikeHalf: 45,
  waitGap: 100 / 3,
  front: 100,
  behind: 110,
});

const rad = (d) => (d * Math.PI) / 180;

export const strikePlace = (fm) => SQUAD.placeShare * PACE.reach * (fm?.reach ?? 1);

export function createSquad({ level = 'normal', now = 0 } = {}) {
  const row = PRESSURE[level] ?? PRESSURE.normal;
  return { level, tokens: meleeTokens(level), base: row.base, settle: row.settle, since: now, ready: -Infinity, holders: new Set(), queue: [] };
}

function grant(sq) {
  while (sq.holders.size < sq.tokens && sq.queue.length) sq.holders.add(sq.queue.shift());
}

export function want(sq, id, now, { priority = false, attacking = new Set() } = {}) {
  if (sq.holders.has(id)) return true;
  if (priority && sq.holders.size >= sq.tokens) {
    const idle = [...sq.holders].find((h) => !attacking.has(h));
    if (idle !== undefined) {
      sq.holders.delete(idle);
      sq.queue.push(idle);
      sq.holders.add(id);
      sq.queue = sq.queue.filter((q) => q !== id);
      return true;
    }
  }
  if (!sq.queue.includes(id)) {
    if (priority) sq.queue.unshift(id);
    else sq.queue.push(id);
  }
  grant(sq);
  return sq.holders.has(id);
}

export const mayStrike = (sq, id, now) => sq.holders.has(id) && now - sq.since >= sq.settle && now >= sq.ready;

export function started(sq, id, now, { dodging = false } = {}) {
  sq.ready = now + waitFor(sq.base, { jinking: dodging });
}

export function release(sq, id) {
  sq.holders.delete(id);
  sq.queue = sq.queue.filter((q) => q !== id);
  grant(sq);
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// slots: angles from the player's facing; take, for each member in turn, the free slot nearest its own bearing
function assign(members, slots, bearingOf) {
  const free = [...slots];
  const out = new Map();
  const order = [...members].sort((a, b) => Math.min(...free.map((s) => Math.abs(wrap(s - bearingOf(a))))) - Math.min(...free.map((s) => Math.abs(wrap(s - bearingOf(b))))));
  for (const m of order) {
    if (!free.length) break;
    let k = 0;
    for (let j = 1; j < free.length; j++) if (Math.abs(wrap(free[j] - bearingOf(m))) < Math.abs(wrap(free[k] - bearingOf(m)))) k = j;
    out.set(m.id, free.splice(k, 1)[0]);
  }
  return out;
}

const fan = (gapDeg, halfDeg) => {
  const n = Math.floor((2 * halfDeg) / gapDeg + 1e-9);
  return Array.from({ length: n + 1 }, (_, k) => rad(-halfDeg + k * gapDeg)).sort((a, b) => Math.abs(a) - Math.abs(b));
};

export function places(sq, player, members, bounds) {
  const yaw = player.yaw ?? 0;
  const bearingOf = (m) => wrap(Math.atan2(m.pos[0] - player.pos[0], m.pos[1] - player.pos[1]) - yaw);
  const out = new Map();
  const put = (m, angle, r, ring) => {
    const a = yaw + angle;
    const pos = inBounds([player.pos[0] + Math.sin(a) * r, player.pos[1] + Math.cos(a) * r], bounds);
    out.set(m.id, { pos, ring, angle });
  };
  const flankers = members.filter((m) => m.flank);
  const rest = members.filter((m) => !m.flank);
  for (const m of flankers.slice(0, 1)) put(m, Math.PI, sq.holders.has(m.id) ? strikePlace(m.form) : SQUAD.wait, 'flank');
  const others = [...flankers.slice(1), ...rest];
  const holders = others.filter((m) => sq.holders.has(m.id));
  // those striking stand where the player sees them: the front, ±45°
  const strikeSlots = fan(SQUAD.strikeGap, SQUAD.strikeHalf);
  for (const [id, a] of assign(holders, strikeSlots, bearingOf)) put(holders.find((m) => m.id === id), a, strikePlace(holders.find((m) => m.id === id).form), 'strike');
  const waiting = others.filter((m) => !out.has(m.id));
  const waitSlots = fan(SQUAD.waitGap, SQUAD.front);
  const near = assign(waiting, waitSlots, bearingOf);
  for (const [id, a] of near) put(waiting.find((m) => m.id === id), a, SQUAD.wait, 'wait');
  const left = waiting.filter((m) => !near.has(m.id));
  for (const [id, a] of assign(left, waitSlots, bearingOf)) put(left.find((m) => m.id === id), a, SQUAD.far, 'far');
  return out;
}
