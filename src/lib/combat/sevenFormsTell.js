// Every opponent's strike is announced: the gap from its start to its live
// edge (its tell) is never shorter than a floor set by how hard the fight is,
// longer for a strike that cannot be blocked and for one from behind. In a
// chain, or a strike that cuts a recovery short, the floor counts from the end
// of the last live edge: the strike before has warned already, and the chain
// keeps its rhythm. Where a move's own wind-up is shorter, the wind-up is
// stretched over the tell's length (`dur`), never held on a frame: the drawing
// eases the body into the wound-up pose over `dur`, and a delay (a mind's
// answer to an early parry) waits in that pose with the blade drawn back. The
// player's strikes have no floor: they answer the hand. The design's section 4
// (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md) and the
// review's point 4 give the reasons; proofs/Proofs/SaberTell.lean proves it.
//
//   TELL                        floor by level (s), extra for unblockable and behind, the most a delay adds, the bearings
//   naturalTell(move, form, k?) s from a move's start to its live edge, at the form's speed and a time scale k (1, or a slow's)
//   tellFloor(level, { unblockable?, from? })
//   holdFor(move, form, level, { unblockable?, from?, delay?, k?, since? }) → s the wind-up is stretched by
//     since: s from the end of the last live edge (a chain's link, a cut recovery); none for a first strike
//   tellOf(move, form, level, opts) → { in, dur (s to the live edge, the whole of it), hold, kind, from }
//   kindOf(move, form, unblockable) → 'unblockable' | 'heavy' | 'normal'
//   mayBeUnblockable(move)      a move of power 2 or more (HH, JA, GS)
//   bearing(att, def) → 'front' | 'side' | 'behind'   where att stands by def's facing (yaw: forward is [sin, cos])

import { TUNING } from './sevenForms.js';

export const TELL = Object.freeze({
  // a person's reaction to a seen cue (about a quarter of a second) and the
  // 0.22 s parry window on top, at normal; more room easier, less harder
  floor: Object.freeze({ easy: 0.55, normal: 0.45, hard: 0.36, outlaw: 0.3 }),
  unblockable: 0.15,
  behind: 0.25,
  maxDelay: 0.45,
  // over 110° from where the target faces is behind; over 60°, the side
  behindCos: Math.cos((110 * Math.PI) / 180),
  sideCos: Math.cos((60 * Math.PI) / 180),
  unblockablePower: 2,
});

export const naturalTell = (m, fm, k = 1) => Math.max(0, m.h0 - m.t0) / (m.rate * fm.speed * (k > 0 ? k : 1));

export const mayBeUnblockable = (m) => m.power >= TELL.unblockablePower;

export function tellFloor(level, { unblockable = false, from = 'front' } = {}) {
  const base = TELL.floor[level] ?? TELL.floor.normal;
  return base + (unblockable ? TELL.unblockable : 0) + (from === 'behind' ? TELL.behind : 0);
}

const clampDelay = (d) => Math.min(TELL.maxDelay, Math.max(0, Number.isFinite(d) ? d : 0));

const since0 = (x) => (Number.isFinite(x) && x > 0 ? x : 0);

export function holdFor(m, fm, level, { unblockable = false, from = 'front', delay = 0, k = 1, since = 0 } = {}) {
  const u = unblockable && mayBeUnblockable(m);
  return Math.max(0, tellFloor(level, { unblockable: u, from }) - since0(since) - naturalTell(m, fm, k)) + clampDelay(delay);
}

export function kindOf(m, fm, unblockable) {
  if (unblockable && mayBeUnblockable(m)) return 'unblockable';
  return m.power * fm.dmg >= TUNING.heavyAt ? 'heavy' : 'normal';
}

export function tellOf(m, fm, level, opts = {}) {
  const hold = holdFor(m, fm, level, opts);
  const dur = naturalTell(m, fm, opts.k ?? 1) + hold;
  return { in: dur, dur, hold, kind: kindOf(m, fm, opts.unblockable), from: opts.from ?? 'front' };
}

export function bearing(att, def) {
  const dx = att.pos[0] - def.pos[0];
  const dz = att.pos[1] - def.pos[1];
  const d = Math.hypot(dx, dz) || 1;
  const c = (Math.sin(def.yaw ?? 0) * dx + Math.cos(def.yaw ?? 0) * dz) / d;
  return c < TELL.behindCos ? 'behind' : c < TELL.sideCos ? 'side' : 'front';
}
