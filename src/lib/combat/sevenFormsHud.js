// What the screen reads of a saber fight, read-only: the player's meters and
// stance, each opponent's, the next strike coming and the look of its tell.
// It changes nothing in the fight and holds no rule's constant twice: every
// meter comes with its greatest. The combat screen's lane reads it
// (src/runtime/hud/fight/); the blade's flare and the screen's mark both read
// tellLook, so the two never disagree. The design's section 8
// (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md).
//
//   hudOf(duel, i = 0) → { player, foes, next, lock }
//     player: { health, guard, stamina, force: { now, max }, stance: { index, name }, stances: [{ index, name }],
//       switching (s left in a stance change), canForce: { push, pull, slow, hold },
//       parry: { open, left (s), window (s: its own, by form and level; give it to tellLook) },
//       riposte: { open, left (s) }, broken }
//     foes[k]: { id, health, guard: { now, max }, target, slowed, held, finisher (one is open on it), bearing (rad) }
//     next: the opponent's strike that lands on the player soonest, or null:
//       { by, kind ('normal' | 'heavy' | 'unblockable'), left (s), dur (s), from ('front' | 'side' | 'behind'), bearing (rad) }
//     lock: who the lock goes to, in order, as the rules see it: the target, then the others nearest first
//   bearingOf(from, to) → rad   where `to` stands from where `from` faces: 0 ahead, positive to its right
//   TELL_LOOK; tellLook(kind, left, dur, { offscreen?, window? }) → { progress, flare (0 to 1), tint ('blade' | 'warning'),
//     mark ('corners' | 'diamond'), at ('striker' | 'edge'), close (0 to 1), late }

import { FORMS, TUNING, parryWindow } from './sevenForms.js';
import { FORCE, forceCost } from './sevenFormsForce.js';
import { earned } from './sevenFormsFinish.js';
import { MOTION, aheadOf, rightOf } from './sevenFormsMotion.js';
import { arcOfMove } from './saberClash.js';

const meter = (now, max) => ({ now: Math.max(0, now), max });
const dist = (a, b) => Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]);
const alive = (f) => f && f.hp > 0;

export function bearingOf(from, to) {
  const dx = to.pos[0] - from.pos[0];
  const dz = to.pos[1] - from.pos[1];
  const [ax, az] = aheadOf(from.yaw ?? 0);
  const [rx, rz] = rightOf(from.yaw ?? 0);
  return Math.atan2(rx * dx + rz * dz, ax * dx + az * dz);
}

const facing = (a, b) => Math.cos(bearingOf(a, b));

function lockOrder(duel, i) {
  const me = duel.f[i];
  const foes = duel.f.map((f, j) => j).filter((j) => j !== i && duel.f[j].team !== me.team && alive(duel.f[j]));
  const near = foes.sort((a, b) => dist(me, duel.f[a]) - dist(me, duel.f[b]));
  return me.target >= 0 && near.includes(me.target) ? [me.target, ...near.filter((j) => j !== me.target)] : near;
}

function nextStrike(duel, i) {
  const me = duel.f[i];
  let best = null;
  duel.f.forEach((f, j) => {
    if (j === i || f.team === me.team || !alive(f) || f.target !== i || f.state !== 'attack' || !f.act || f.edgeDone) return;
    const left = f.tell ? f.tell.in : Math.max(0, f.act.windup - f.act.wt);
    const dur = f.tell ? f.tell.dur : f.act.windup;
    if (best && best.left <= left) return;
    best = { by: j, kind: f.tell?.kind ?? 'normal', left, dur, from: f.tell?.from ?? 'front', arc: arcOfMove(f.act.id).arc, bearing: bearingOf(me, f) };
  });
  return best;
}

export function hudOf(duel, i = 0) {
  const me = duel.f[i];
  const window = parryWindow(me.form, me.parryK ?? 1);
  const parryLeft = me.state === 'block' && me.parryOpen !== false ? Math.max(0, window - (me.time - me.blockT)) : 0;
  const riposteLeft = Math.max(0, TUNING.riposteSecs - (me.time - me.riposteT));
  const canForce = Object.fromEntries(['push', 'pull', 'slow', 'hold'].map((m) => [m, Boolean(me.forceUser) && me.force >= forceCost(m, me.form)]));
  const player = {
    health: meter(me.hp, me.hpMax ?? TUNING.health),
    guard: meter(me.posture, TUNING.posture),
    stamina: meter(me.stamina, TUNING.stamina),
    force: meter(me.force ?? 0, FORCE.max),
    stance: { index: me.formIndex, name: FORMS[me.formIndex].name },
    stances: (me.stances ?? [me.formIndex]).map((k) => ({ index: k, name: FORMS[k].name })),
    switching: me.switchT ?? 0,
    canForce,
    parry: { open: parryLeft > 0, left: parryLeft, window },
    parryChain: me.parryChain ?? 0,
    guardSide: me.guardSide ?? 'center',
    riposte: { open: riposteLeft > 0, left: riposteLeft },
    riposteReady: riposteLeft > 0,
    broken: Boolean(me.broken),
  };
  const lock = lockOrder(duel, i);
  const foes = lock.map((j) => {
    const f = duel.f[j];
    return {
      id: j,
      health: meter(f.hp, f.hpMax ?? TUNING.health),
      guard: meter(f.posture, TUNING.posture),
      form: FORMS[f.formIndex].name,
      target: me.target === j,
      slowed: (f.slowT ?? 0) > 0,
      held: f.state === 'held',
      finisher: earned(me, f, dist(me, f), facing(me, f), MOTION.touch * (me.form.reach ?? 1)),
      bearing: bearingOf(me, f),
    };
  });
  const bind = duel.bind?.active
    ? {
        active: true,
        pressure: duel.bind.pressure,
        elapsed: duel.bind.elapsed,
        duration: duel.bind.duration,
        intensity: duel.bind.intensity,
        a: duel.bind.a,
        b: duel.bind.b,
        at: [...duel.bind.at],
      }
    : null;
  return { player, foes, next: nextStrike(duel, i), lock, bind };
}

// The look of a tell, by its kind and how far along it is. progress runs 0 at its start to 1 at the live edge; the
// blade flares from its kind's base to full as it eases in, and the screen's mark closes on the striker with it.
// late: inside the last TELL_LOOK.late of the player's own parry window (hudOf's player.parry.window; the fight's
// parryWindow, by form and level, 0.15 to 0.33 s) before the live edge: the moment to answer. A share of it, not all,
// so a guard raised as the cue comes is still a parry when the blade arrives a little into its live edge.
export const TELL_LOOK = Object.freeze({
  base: Object.freeze({ normal: 0, heavy: 0.25, unblockable: 0.5 }),
  tint: Object.freeze({ normal: 'blade', heavy: 'blade', unblockable: 'warning' }),
  late: 0.75,
});

export function tellLook(kind, left, dur, { offscreen = false, window = TUNING.parryWindow } = {}) {
  const k = TELL_LOOK.base[kind] !== undefined ? kind : 'normal';
  const progress = dur > 0 ? Math.min(1, Math.max(0, 1 - left / dur)) : 1;
  const base = TELL_LOOK.base[k];
  return {
    progress,
    flare: base + (1 - base) * progress * progress,
    tint: TELL_LOOK.tint[k],
    // what cannot be blocked is the diamond; a strike from out of the picture is marked at the screen's edge
    mark: k === 'unblockable' ? 'diamond' : 'corners',
    at: offscreen ? 'edge' : 'striker',
    close: progress,
    late: left <= TELL_LOOK.late * window,
  };
}
