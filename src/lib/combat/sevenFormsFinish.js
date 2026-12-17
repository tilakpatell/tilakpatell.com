// Finishers, earned and never bought: on a foe whose guard was broken, on one
// at a fifth of its health or less in any stagger, or on one held by the
// Force at 35% or less; in reach and in front. It takes its foe for a lead-in
// in which the giver is open: a hit, a push, a pull or a bolt on the giver
// then breaks it off (sevenFormsFight.js calls interruptFinish). The two are
// a pair: the fight brings them to `pair` metres apart, facing each other, so
// a paired clip lines up. When it lands it kills, but a tough foe over 60
// health loses 40; the giver stays in it for `after` more, its recovery. The
// numbers and their reasons: the design's section 2
// (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md), and the
// review's point 8.
//
//   FINISH                                      the numbers
//   earned(giver, taker, dist, facing, reach) → bool
//   beginFinish(giver, gi, taker, ti)           gi, ti: their indices in the fight (each one's finisher.with)
//   stepFinish(giver, taker, dt) → null | { dmg, dead, stagger? }   once, as it lands; null before and after
//     the giver's finisher runs on to dur + after, then the giver is idle
//   interruptFinish(giver, taker) → the giver's stagger (s)

import { TUNING, restoreGuard } from './sevenForms.js';

export const FINISH = Object.freeze({
  lowHp: 0.2,
  heldHp: 0.35,
  reachMore: 0.4,
  facing: 0.5,
  dur: 0.6,
  after: 1,
  pair: 1.4,
  killAt: 60,
  toughDmg: 40,
  toughStagger: 1.2,
  interruptStagger: 0.6,
});

const BUSY = new Set(['attack', 'stagger', 'hit', 'finisher', 'taken', 'held']);
const hpMax = (f) => f.hpMax ?? TUNING.health;

export function earned(giver, taker, dist, facing, reach) {
  if (giver.hp <= 0 || taker.hp <= 0 || BUSY.has(giver.state) || (giver.dodgeT ?? 0) > 0) return false;
  if (dist > reach + FINISH.reachMore || facing < FINISH.facing) return false;
  if (taker.state === 'stagger') return Boolean(taker.broken) || taker.hp <= FINISH.lowHp * hpMax(taker);
  if (taker.state === 'held') return taker.hp <= FINISH.heldHp * hpMax(taker);
  return false;
}

export function beginFinish(giver, gi, taker, ti) {
  giver.state = 'finisher';
  giver.act = null;
  giver.chain = null;
  giver.finisher = { as: 'giver', with: ti, t: 0, dur: FINISH.dur };
  taker.state = 'taken';
  taker.act = null;
  taker.chain = null;
  taker.heldT = 0;
  taker.finisher = { as: 'taker', with: gi, t: 0, dur: FINISH.dur };
}

const end = (giver, taker) => {
  giver.finisher = null;
  taker.finisher = null;
  giver.state = 'idle';
};

export function stepFinish(giver, taker, dt) {
  const g = giver.finisher;
  if (!g) return null;
  g.t += dt;
  if (g.landed) {
    if (g.t >= g.dur + FINISH.after) {
      giver.finisher = null;
      giver.state = 'idle';
    }
    return null;
  }
  if (taker.finisher) taker.finisher.t = g.t;
  if (g.t < g.dur) return null;
  g.landed = true;
  taker.finisher = null;
  taker.broken = false;
  if (!taker.tough || taker.hp <= FINISH.killAt) {
    const dmg = taker.hp;
    taker.hp = 0;
    return { dmg, dead: true };
  }
  taker.hp = Math.max(0, taker.hp - FINISH.toughDmg);
  taker.state = 'stagger';
  return { dmg: FINISH.toughDmg, dead: taker.hp <= 0, stagger: FINISH.toughStagger };
}

export function interruptFinish(giver, taker) {
  end(giver, taker);
  giver.state = 'stagger';
  taker.state = 'idle';
  taker.broken = false;
  restoreGuard(taker);
  return FINISH.interruptStagger;
}
