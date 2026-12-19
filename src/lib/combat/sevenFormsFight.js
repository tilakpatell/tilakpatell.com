// A Seven Forms fight, stepped without a canvas: any number of fighters on two
// sides, their controls in (a player's, sevenFormsAi.js's think, or a mind of
// its own), what happened out. It plays a strike's clip time, carries a chain,
// raises and drops the guard, lands the push, the Force and the dodge, and
// runs every contact through sevenForms.js. Bodies move over time and turn at
// a rate (sevenFormsMotion.js); an opponent's strike is announced by its tell
// (sevenFormsTell.js); finishers are earned (sevenFormsFinish.js). A scene
// draws its state and plays its events as sparks, sounds and reactions; the
// same step runs a fight in a test. The contract a drawing reads is the
// design's section 8 (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md).
//
//   PACE                walk and run (m/s), the range a strike may start from (m), the arena, the seconds a reaction holds,
//                       the input buffer, how much of a wind-up a guard or a dodge may leave, the dodge's price again
//   createDuel({ a, b, more?, level?, bounds? }) → duel   a, b, more[i]: { who?, form?, pos: [x, z], hp?, team?, tough?, force?, mind? }
//     f[0] is a (team 0, the player), f[1] b and the rest more (team 1 unless told); level: the living cast's
//     ('easy' | 'normal' | 'hard' | 'outlaw'), bounds: { circle: [cx, cz, r] } | { box: [x0, z0, x1, z1] }
//   fightStep(duel, ctl, dt) → events[]   ctl[i] for each f[i]: sevenFormsAi's controls shape, and stance, pull, slow,
//     hold, finish, target; a mind's own: feint, delay (s), unblockable. A fighter given null asks its mind (f.mind.decide)
//     events: strike, parry, block, guardBroken, crushed, hit, push, dodge, form, dead (as ever), and tell, feint, whiff,
//     evade, force, finisher, finished, interrupted, guardRestored, refused; each with by, to and at: [x, z].
//     hit, block, parry, guardBroken, crushed and finished carry weight (0 to 1, weightOf); parry, early (0 at the blow,
//     1 at its window's first moment); dead, how ('strike' | 'crushed' | 'finisher') and the move; refused, what and why
//     ('busy' | 'stamina' | 'no Force' | 'guard broken' | 'held' | 'out of reach'), once, PACE.buffer after the press
//   WEIGHT_TOP, weightOf(move, form)   the heaviest blow's power at its form's damage, and a blow's weight against it
//   view(f)             what sevenFormsAi's think reads of a fighter
//   winner(duel)        0 | 1 | null
//   STEP, HITSTOP       the rules' one clock (1/120 s) and the hit-stops (s) a parry, a heavy hit, a break or a finisher sets
//   createClock() → clock; frames(duel, clock, frameDt, ctlFn) → events (each with t, the rules' time of its step)   steps the rules at STEP
//     however long its frame, ctlFn(duel) → ctl each step; a hit-stop is steps not taken; clock.alpha is how far
//     the frame is between two steps, to draw between them

import {
  MOVES, TUNING, FORMS, PARRY_SCALE, PERFECT_PARRY, isPerfectParry, createFighter, setForm, tryAttack, raiseGuard, live, meet, strikeDamage, push, regen, spend, styleFor,
  restoreGuard, parryWindow,
} from './sevenForms.js';
export { PERFECT_PARRY, isPerfectParry };
import { forceCost, gainForce, spendForce, regenForce, pull, slow, hold, tickForce, timeScale } from './sevenFormsForce.js';
import { tellOf, naturalTell, bearing } from './sevenFormsTell.js';
import { FINISH, earned, beginFinish, stepFinish, interruptFinish } from './sevenFormsFinish.js';
import { MOTION, glide, glideStep, turnToward, turnRate, arcOf, inArc, stepFor, inBounds, aheadOf, rightOf } from './sevenFormsMotion.js';
import { CLASH_TUNING, arcOfMove, createBind, evaluateBladeParry, shouldTriggerBind, stepBind } from './saberClash.js';

export const PACE = Object.freeze({
  walk: 1.55,
  run: 3.3,
  // the range a strike may be started from: it steps in to the blade's touch (MOTION.touch) over its wind-up
  reach: 2.4,
  arena: 7.2,
  apart: 0.9,
  react: Object.freeze({ hit: 0.35, heavy: 0.8, parried: 0.9, broken: 1.2, shoved: 0.7, recoil: 0.4 }),
  dodge: 0.45,
  // a press up to this early is kept, and used at the first moment it counts
  buffer: 0.2,
  // a guard or a dodge may leave a strike this soon after it starts
  leave: 0.15,
  // a dodge begun this soon after the last one ended costs this much more
  dodgeAgain: 1,
  dodgeAgainCost: 1.5,
  // a strike met in the first part of a dodge is a perfect dodge
  perfect: 0.2,
  // a stance change: the guard may go up, no strike starts
  switch: 0.25,
  // a guard meets a strike only from inside this half-angle of where it faces
  guardArc: (100 * Math.PI) / 180,
  // nobody is held helpless: no streak out of control (staggered or hit) lasts longer than this, and one
  // of `graceAfter` or more is followed by `grace` in which a blow hurts but cannot take control again
  helpless: 1.6,
  graceAfter: 0.8,
  grace: 0.4,
});

// The rules' one clock: a drawing steps them at STEP whatever its frame rate and draws between two steps.
export const STEP = 1 / 120;
// A hit-stop is steps not taken: the fight waits this long after each of these, so the blow reads.
export const HITSTOP = Object.freeze({ parry: 0.08, guardBroken: 0.08, heavy: 0.05, finished: 0.12 });

// A blow's weight, 0 to 1, for the screen and the feel: its move's power at its form's damage, over the heaviest there is
export const WEIGHT_TOP = Math.max(...FORMS.flatMap((fm) => Object.values(MOVES).map((m) => m.power * fm.dmg)));
export const weightOf = (m, fm) => Math.min(1, Math.max(0, (m.power * fm.dmg) / WEIGHT_TOP));

const PRESSES = Object.freeze(['finish', 'dodge', 'push', 'pull', 'slow', 'hold', 'special', 'heavy', 'light']);
const FORCE_MOVES = new Set(['push', 'pull', 'slow', 'hold']);
const STRIKES = new Set(['special', 'heavy', 'light']);
const IDLE = Object.freeze({ light: false, heavy: false, special: false, push: false, block: false, dodge: false, form: -1, wx: 0, wz: 0, run: false, dx: 0, dz: -1 });

function fighter(o, team, level) {
  const st = styleFor(o.who);
  const f = createFighter({ form: o.form ?? st.form, hp: o.hp, might: st.might, stances: st.stances, parryK: team === 0 ? PARRY_SCALE[level] ?? 1 : 1 });
  return Object.assign(f, {
    who: o.who ?? 'default',
    team,
    target: -1,
    hpMax: o.hp ?? TUNING.health,
    tough: Boolean(o.tough),
    forceUser: o.force ?? team === 0,
    force: 50,
    tells: o.tells ?? team !== 0,
    mind: o.mind ?? null,
    pace: st.pace,
    pos: [...o.pos],
    yaw: 0,
    time: 0,
    act: null,
    chainI: 0,
    queued: false,
    hitDone: false,
    edgeDone: false,
    edgeEndT: null,
    whiffT: -9,
    lastAttackT: -1,
    reactT: 0,
    dodgeT: 0,
    dodgeEndT: -9,
    dodgeDir: [0, 0],
    switchT: 0,
    slowK: 1,
    slowT: 0,
    heldT: 0,
    broken: false,
    finisher: null,
    tell: null,
    intent: null,
    glides: [],
    buffer: null,
    nextDelay: 0,
    nextUnblockable: false,
    guardHeld: false,
    guardSide: null,
    parryChain: 0,
    lastBindPush: 0,
    lockT: 0,
    graceT: 0,
  });
}

const dist = (a, b) => Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]);
const alive = (f) => f && f.hp > 0;
const enemies = (duel, i) => duel.f.map((g, j) => j).filter((j) => j !== i && duel.f[j].team !== duel.f[i].team && alive(duel.f[j]));

function nearest(duel, i) {
  let best = -1;
  let bd = Infinity;
  for (const j of enemies(duel, i)) {
    const d = dist(duel.f[i], duel.f[j]);
    if (d < bd) [best, bd] = [j, d];
  }
  return best;
}

function aim(duel, i) {
  const f = duel.f[i];
  if (!(f.target >= 0 && alive(duel.f[f.target]) && duel.f[f.target].team !== f.team)) f.target = nearest(duel, i);
  return f.target >= 0 ? duel.f[f.target] : null;
}

export function createDuel({ a, b, more = [], level = 'normal', bounds } = {}) {
  const lv = PARRY_SCALE[level] ? level : 'normal';
  const f = [fighter(a, 0, lv), fighter(b, b.team ?? 1, lv), ...more.map((o) => fighter(o, o.team ?? 1, lv))];
  const duel = { f, time: 0, over: false, level: lv, bounds: bounds ?? { circle: [0, 0, PACE.arena] }, bind: null, bindCooldown: 0 };
  for (let i = 0; i < f.length; i++) {
    const t = aim(duel, i);
    if (t) f[i].yaw = Math.atan2(t.pos[0] - f[i].pos[0], t.pos[1] - f[i].pos[1]);
  }
  return duel;
}

const moveOf = (f) => (f.act ? MOVES[f.act.id] : null);
const touchOf = (f) => MOTION.touch * (f.form.reach ?? 1);

// seconds until a strike's live edge: its tell where it has one, else the clip's own pace
function untilEdge(f) {
  const m = moveOf(f);
  if (!m || f.state !== 'attack') return 9;
  if (f.act.t >= m.h0) return 0;
  return Math.max(0, f.act.windup - f.act.wt);
}

export function view(f) {
  return {
    pos: f.pos,
    yaw: f.yaw,
    time: f.time,
    state: f.state,
    team: f.team,
    target: f.target,
    hp: f.hp,
    hpMax: f.hpMax,
    stamina: f.stamina,
    posture: f.posture,
    force: f.force,
    formIndex: f.formIndex,
    kind: f.kind,
    moveId: f.act?.id ?? null,
    busy: f.state === 'attack' || f.state === 'stagger' || f.state === 'hit' || f.dodgeT > 0 || f.state === 'held' || f.state === 'taken' || f.state === 'finisher',
    attacking: f.state === 'attack',
    lastAttackT: f.lastAttackT,
    edgeT: f.act?.t ?? 0,
    liveStart: moveOf(f)?.h0 ?? 0,
    liveEnd: moveOf(f)?.h1 ?? 0,
    timeToHit: untilEdge(f),
    tell: f.tell,
    blockT: f.blockT,
    dodgeT: f.dodgeT,
    dodgeDir: f.dodgeDir,
    whiffT: f.whiffT,
    broken: f.broken,
  };
}

function endStrike(f) {
  f.state = 'idle';
  f.act = null;
  f.chain = null;
  f.tell = null;
  f.edgeDone = false;
}

// a reaction takes control away, but never past PACE.helpless in one streak, and not at all in a grace
function react(f, state, secs) {
  const room = PACE.helpless - f.lockT;
  if ((state === 'stagger' || state === 'hit') && (f.graceT > 0 || room <= 0)) return false;
  endStrike(f);
  f.state = state;
  f.reactT = Math.max(f.reactT, Math.min(secs, room));
  return true;
}

function startStrike(duel, i, id, kind, link, ev) {
  const f = duel.f[i];
  const m = MOVES[id];
  const tgt = aim(duel, i);
  f.act = { id, t: m.t0, wt: 0, windup: 0, start: f.time, unblockable: false, stepLeft: MOTION.stepMax };
  f.hitDone = false;
  f.edgeDone = false;
  f.queued = false;
  f.lastAttackT = f.time;
  f.state = 'attack';
  const k = timeScale(f);
  if (f.tells && tgt) {
    const since = link && f.edgeEndT !== null ? f.time - f.edgeEndT : 0;
    const t = tellOf(m, f.form, duel.level, { from: bearing(f, tgt), unblockable: f.nextUnblockable, delay: f.nextDelay, k, since });
    f.act.windup = t.dur;
    f.act.unblockable = t.kind === 'unblockable';
    f.tell = { move: id, kind: t.kind, in: t.dur, dur: t.dur, from: t.from };
    ev.push({ type: 'tell', by: i, to: f.target, move: id, kind: t.kind, in: t.dur, dur: t.dur, from: t.from, at: [...f.pos] });
  } else {
    f.act.windup = naturalTell(m, f.form, k);
    f.tell = null;
  }
  f.nextDelay = 0;
  f.nextUnblockable = false;
  ev.push({ type: 'strike', by: i, kind, move: id });
}

function interruptGiver(duel, j, by, ev) {
  const g = duel.f[j];
  if (g.state !== 'finisher' || !g.finisher || g.finisher.landed) return false;
  const taker = duel.f[g.finisher.with];
  // interruptFinish leaves the giver reeling; in a grace the reaction is refused, and it stands free instead
  if (!react(g, 'stagger', interruptFinish(g, taker))) g.state = 'idle';
  ev.push({ type: 'interrupted', by, to: j, at: [...g.pos] });
  return true;
}

function shove(f, from, k, dur, kind) {
  const d = dist(from, f) || 1;
  f.glides.push(glide(((f.pos[0] - from.pos[0]) / d) * k, ((f.pos[1] - from.pos[1]) / d) * k, dur, kind));
}

const facingOf = (a, b) => {
  const d = dist(a, b) || 1;
  return (Math.sin(a.yaw) * (b.pos[0] - a.pos[0]) + Math.cos(a.yaw) * (b.pos[1] - a.pos[1])) / d;
};

function doForce(duel, i, move, ev) {
  const me = duel.f[i];
  const foe = aim(duel, i);
  if (!foe || !me.forceUser || !spendForce(me, forceCost(move, me.form))) return false;
  const j = me.target;
  if (move === 'push') {
    const r = push(me, foe, dist(me, foe), facingOf(me, foe));
    ev.push({ type: 'push', by: i, to: j, result: r.kind, dmg: r.dmg, at: [...foe.pos] });
    if (r.kind !== 'miss') interruptGiver(duel, j, i, ev);
    if (r.kind === 'shoved') react(foe, 'stagger', PACE.react.shoved);
    else if (r.kind === 'guardBroken' && react(foe, 'stagger', PACE.react.broken)) foe.broken = true;
    if (r.kick) shove(foe, me, Math.min(r.kick * 0.25, 2), MOTION.push, 'push');
    return true;
  }
  if (move === 'slow') {
    for (const k of enemies(duel, i)) {
      const r = slow(me, duel.f[k], dist(me, duel.f[k]), facingOf(me, duel.f[k]));
      ev.push({ type: 'force', by: i, to: k, move, result: r.kind, at: [...duel.f[k].pos] });
    }
    return true;
  }
  const d = dist(me, foe);
  const r = move === 'pull' ? pull(me, foe, d, facingOf(me, foe)) : hold(me, foe, d, facingOf(me, foe));
  ev.push({ type: 'force', by: i, to: j, move, result: r.kind, at: [...foe.pos] });
  if (r.kind !== 'miss') interruptGiver(duel, j, i, ev);
  if (move === 'pull' && r.kind !== 'miss') {
    if (r.to < d) shove(foe, me, r.to - d, MOTION.pull, 'pull');
    if (r.stagger) react(foe, 'stagger', r.stagger);
  }
  return true;
}

function doDodge(f, c, i, ev) {
  const cost = TUNING.dodgeCost * (f.time - f.dodgeEndT < PACE.dodgeAgain ? PACE.dodgeAgainCost : 1);
  if (f.stamina < cost) return false;
  spend(f, cost);
  f.dodgeT = PACE.dodge;
  f.dodgeEndT = f.time + PACE.dodge;
  f.state = 'idle';
  let dx = c.dx ?? 0;
  let dz = c.dz ?? -1;
  if (!dx && !dz) dz = -1;
  const m = Math.hypot(dx, dz);
  dx /= m;
  dz /= m;
  const s = PACE.run * 1.6 * PACE.dodge;
  // local (dx right, dz forward-negative) to world, by the fighter's facing (sevenFormsMotion's rightOf)
  const [ax, az] = aheadOf(f.yaw);
  const [rx, rz] = rightOf(f.yaw);
  const cx = rx * dx - ax * dz;
  const cz = rz * dx - az * dz;
  f.dodgeDir = [cx, cz];
  f.glides.push(glide(cx * s, cz * s, PACE.dodge, 'dodge'));
  ev.push({ type: 'dodge', by: i, dir: [cx, cz], at: [...f.pos] });
  return true;
}

function tryFinish(duel, i, ev) {
  const f = duel.f[i];
  const t = aim(duel, i);
  if (!t || !earned(f, t, dist(f, t), facingOf(f, t), touchOf(f))) return false;
  const j = f.target;
  beginFinish(f, i, t, j);
  // the pair: brought to FINISH.pair apart, facing each other, over the first part of the lead-in
  const d = dist(f, t);
  if (Math.abs(d - FINISH.pair) > 1e-6) {
    const k = d - FINISH.pair;
    f.glides.push(glide(((t.pos[0] - f.pos[0]) / (d || 1)) * k, ((t.pos[1] - f.pos[1]) / (d || 1)) * k, FINISH.dur / 2, 'pair'));
  }
  t.glides = [];
  t.reactT = 0;
  t.yaw = Math.atan2(f.pos[0] - t.pos[0], f.pos[1] - t.pos[1]);
  ev.push({ type: 'finisher', by: i, to: j, dur: FINISH.dur, at: [...t.pos] });
  return true;
}

const STILL = new Set(['held', 'taken', 'finisher']);

// a press kept PACE.buffer and never used is refused once, with the last reason it was turned down, so the screen
// shows the meter or the state that said no, then and only then
function refuse(f, i, ev) {
  if (!f.buffer || f.time - f.buffer.t <= PACE.buffer) return;
  ev.push({ type: 'refused', by: i, what: f.buffer.k, why: f.buffer.why ?? 'busy', at: [...f.pos] });
  f.buffer = null;
}

const no = (f, k, why) => {
  if (f.buffer && (!k || f.buffer.k === k)) f.buffer.why = why;
};

function control(duel, i, c, ev) {
  const f = duel.f[i];
  if (!alive(f)) return;
  refuse(f, i, ev);
  const press = PRESSES.find((k) => c[k]);
  if (press) f.buffer = { k: press, t: f.time, why: f.buffer?.k === press ? f.buffer.why : undefined };
  if (STILL.has(f.state)) return no(f, null, f.state === 'held' ? 'held' : 'busy');
  if (Number.isInteger(c.target) && c.target >= 0 && duel.f[c.target]?.team !== f.team && alive(duel.f[c.target])) f.target = c.target;
  if (Number.isFinite(c.delay) && c.delay > 0) f.nextDelay = c.delay;
  if (c.unblockable) f.nextUnblockable = true;

  const free = f.state !== 'attack' && f.state !== 'stagger' && f.state !== 'hit' && f.dodgeT <= 0;
  const step = Math.sign(c.stance ?? 0);
  let to = c.form >= 0 && c.form !== f.formIndex ? c.form : -1;
  if (step && f.stances.length > 1) to = f.stances[(f.stances.indexOf(f.formIndex) + step + f.stances.length) % f.stances.length];
  if (to >= 0 && free && to !== f.formIndex) {
    setForm(f, to);
    f.switchT = PACE.switch;
    ev.push({ type: 'form', by: i, form: FORMS[f.formIndex].name, index: f.formIndex });
  }

  if (f.state === 'attack') {
    const m = moveOf(f);
    if (c.feint && f.tell && f.act.t < m.h0) {
      endStrike(f);
      ev.push({ type: 'feint', by: i, to: f.target, at: [...f.pos] });
      return;
    }
    if (c[f.kind]) {
      f.queued = true;
      // a press that carries the chain on is used
      if (f.chain?.[f.chainI + 1] && f.buffer?.k === f.kind) f.buffer = null;
    }
    const early = f.act.t < m.h0 && f.time - f.act.start <= PACE.leave;
    const b = f.buffer && f.time - f.buffer.t <= PACE.buffer ? f.buffer.k : null;
    if (f.edgeDone) {
      // the recovery: the chain's next link at once, or a guard, a dodge, the Force or another strike cuts it short
      const next = f.chain?.[f.chainI + 1];
      if (f.queued && next) {
        f.chainI++;
        f.buffer = null;
        startStrike(duel, i, next, f.kind, true, ev);
        return;
      }
      if (c.block || b === 'dodge' || FORCE_MOVES.has(b) || b === 'finish' || (STRIKES.has(b) && !(b === f.kind && next))) endStrike(f);
      else return;
    } else if (early && (c.block || b === 'dodge')) endStrike(f);
    else return no(f, null, 'busy');
  }
  if (f.state === 'stagger' || f.state === 'hit' || f.dodgeT > 0) return no(f, null, f.broken ? 'guard broken' : 'busy');

  const b = f.buffer && f.time - f.buffer.t <= PACE.buffer ? f.buffer.k : null;
  if (b === 'dodge') {
    if (doDodge(f, c, i, ev)) {
      f.buffer = null;
      return;
    }
    no(f, b, 'stamina');
  }
  if (b === 'finish') {
    if (tryFinish(duel, i, ev)) {
      f.buffer = null;
      return;
    }
    no(f, b, 'out of reach');
  }
  if (FORCE_MOVES.has(b)) {
    if (doForce(duel, i, b, ev)) {
      f.buffer = null;
      return;
    }
    no(f, b, 'no Force');
  }
  if (STRIKES.has(b) && f.switchT > 0) no(f, b, 'busy');
  if (STRIKES.has(b) && f.switchT <= 0) {
    if (b === 'special' && f.form.special[0] === 'PUSH') {
      if (doForce(duel, i, 'push', ev)) f.buffer = null;
      else no(f, b, 'no Force');
      return;
    }
    const chain = tryAttack(f, b);
    if (!chain) no(f, b, 'stamina');
    if (chain) {
      f.buffer = null;
      f.chainI = 0;
      // a strike that cuts a recovery short keeps the chain's rhythm for its tell
      startStrike(duel, i, chain[0], b, f.time - (f.edgeEndT ?? -9) < PACE.buffer + PACE.leave, ev);
      return;
    }
  }
  if (c.block) {
    raiseGuard(f, f.time);
    // Active directional guard read from fighter-local lateral strafe (null when neutral preserves baseline SaberMeters)
    const [rx, rz] = rightOf(f.yaw);
    const lat = (c.wx ?? 0) * rx + (c.wz ?? 0) * rz;
    if (Math.abs(lat) > 0.2) f.guardSide = lat < 0 ? 'left' : 'right';
    else f.guardSide = null;
  } else if (f.state === 'block') f.state = 'idle';
  const sp = (c.run ? PACE.run : PACE.walk) * f.form.move * f.pace * timeScale(f);
  f.wish = [c.wx * sp, c.wz * sp];
}

function resolve(duel, i, j, m, ev) {
  const f = duel.f[i];
  const foe = duel.f[j];
  const at = [(f.pos[0] + foe.pos[0]) / 2, (f.pos[1] + foe.pos[1]) / 2];
  if (foe.dodgeT > 0) {
    const into = PACE.dodge - foe.dodgeT;
    if (into >= TUNING.dodgeIFrames[0] && into <= TUNING.dodgeIFrames[1]) {
      const perfect = into <= PACE.perfect;
      if (perfect) {
        gainForce(foe, 'perfectDodge');
        foe.riposteT = foe.time;
      }
      ev.push({ type: 'evade', by: j, to: i, perfect, at });
      return;
    }
  }
  // a guard from behind, a held foe and an unblockable strike all meet the blade unguarded
  if (foe.state === 'held') {
    foe.heldT = 0;
    foe.state = 'idle';
  }
  if (foe.state === 'block' && (f.act.unblockable || !inArc(foe, f, PACE.guardArc))) foe.state = 'idle';
  const w = parryWindow(foe.form, foe.parryK ?? 1);
  const raised = foe.time - foe.blockT;
  const moveId = f.act.id;
  const { arc } = arcOfMove(moveId);
  const power = m.power * f.form.dmg;
  const bothAttacking = foe.state === 'attack' && Boolean(foe.act);
  const foeMove = bothAttacking ? MOVES[foe.act.id] : null;
  const foePower = foeMove ? foeMove.power * foe.form.dmg : 0;

  // Heavy simultaneous clash escalates into a Saber Lock (Blade Bind) when off cooldown!
  if (
    shouldTriggerBind({
      powerA: power,
      powerB: foePower,
      bothAttacking,
      cooldown: duel.bindCooldown ?? 0,
      activeBind: Boolean(duel.bind?.active),
    })
  ) {
    duel.bind = createBind({ a: i, b: j, at });
    endStrike(f);
    endStrike(foe);
    f.state = 'bind';
    foe.state = 'bind';
    f.wish = [0, 0];
    foe.wish = [0, 0];
    f.glides = [];
    foe.glides = [];
    f.lastBindPush = 0;
    foe.lastBindPush = 0;
    ev.push({ type: 'bindStart', by: i, to: j, arc, at });
    return;
  }

  // Evaluate directional blade-on-blade parry metadata BEFORE meet() mutates state
  const clashMeta = foe.state === 'block'
    ? evaluateBladeParry({
        raisedFor: raised,
        parryWindow: w,
        perfectWindow: PERFECT_PARRY,
        parryOpen: foe.parryOpen !== false,
        incomingArc: arc,
        guardSide: foe.guardSide,
        chain: foe.parryChain ?? 0,
      })
    : null;
  const r = meet(f, foe, m, foe.time);
  const weight = weightOf(m, f.form);
  if (r.kind === 'parry') {
    const perfect = isPerfectParry(raised, w);
    foe.parryChain = clashMeta?.chain ?? ((foe.parryChain ?? 0) + 1);
    const extraPosture = perfect && clashMeta?.matched ? Math.min(foe.parryChain - 1, 3) * 3 : 0;
    if (extraPosture > 0) f.posture = Math.max(0, f.posture - extraPosture);
    const broken = f.posture <= 0;
    react(f, 'stagger', PACE.react.parried);
    if (broken) f.broken = true;
    gainForce(foe, 'parry');
    // early: how early inside the window the guard went up, 0 at the blow, 1 at the window's first moment
    ev.push({ type: 'parry', by: j, to: i, weight, early: Math.min(1, Math.max(0, raised / w)), perfect, broken: Boolean(f.broken), arc, chain: foe.parryChain, matched: Boolean(clashMeta?.matched), at });
    return;
  }
  if (r.kind === 'block' && clashMeta) {
    foe.parryChain = 0;
    if (clashMeta.glancing) {
      // Reward matching guard side: refund 35% of the posture drain
      foe.posture = Math.min(TUNING.posture, foe.posture + ((15 * power) / foe.form.block) * CLASH_TUNING.dirBlockReduction);
    }
  }
  if (r.kind === 'guardBroken') {
    foe.parryChain = 0;
    if (react(foe, 'stagger', PACE.react.broken)) foe.broken = true;
    gainForce(f, 'guardBreak');
  }
  if (r.kind === 'block' && r.recoil) react(f, 'stagger', PACE.react.recoil);
  if (r.kind !== 'hit') {
    ev.push({ type: r.kind, by: i, to: j, dmg: r.dmg ?? 0, weight, arc, glancing: Boolean(clashMeta?.glancing), at });
    if (r.kind === 'crushed') interruptGiver(duel, j, i, ev);
    if (foe.hp <= 0) ev.push({ type: 'dead', by: i, to: j, how: r.kind, move: moveId, at: [...foe.pos] });
    return;
  }
  foe.parryChain = 0;
  const zone = m.aim > 10 ? 'head' : m.aim < -20 ? 'leg' : 'body';
  const s = strikeDamage(f, foe, m, zone, f.time);
  gainForce(f, 'hit');
  ev.push({ type: 'hit', by: i, to: j, dmg: s.dmg, bonus: s.bonus, zone, heavy: s.heavy, weight, arc, at });
  const cut = interruptGiver(duel, j, i, ev);
  if (s.dead) ev.push({ type: 'dead', by: i, to: j, how: 'strike', move: moveId, zone, at: [...foe.pos] });
  else if (!cut) react(foe, s.heavy ? 'stagger' : 'hit', s.heavy ? PACE.react.heavy : PACE.react.hit);
}

function advance(duel, i, dt, ev) {
  const f = duel.f[i];
  const m = moveOf(f);
  if (!m || f.state !== 'attack') return;
  const ldt = dt * timeScale(f);
  if (f.act.t < m.h0) {
    // the wind-up, stretched over the tell: act.t is the rules' clock, eased to the live edge over act.windup
    f.act.wt += ldt;
    const over = f.act.wt - f.act.windup;
    if (over < 0) {
      f.act.t = m.t0 + (m.h0 - m.t0) * (f.act.wt / f.act.windup);
      if (f.tell) f.tell.in = f.act.windup - f.act.wt;
    } else {
      f.act.t = m.h0 + over * m.rate * f.form.speed;
      f.tell = null;
    }
  } else f.act.t += ldt * m.rate * f.form.speed;

  if (!f.hitDone && live(m, f.act.t)) {
    const half = arcOf(f.act.id);
    const reach = touchOf(f);
    const hit = (j) => duel.f[j].state !== 'taken' && dist(f, duel.f[j]) <= reach && inArc(f, duel.f[j], half);
    const cands = enemies(duel, i).filter(hit);
    if (cands.length) {
      const j = cands.includes(f.target) ? f.target : cands.sort((x, y) => dist(f, duel.f[x]) - dist(f, duel.f[y]))[0];
      f.hitDone = true;
      resolve(duel, i, j, m, ev);
      if (f.state !== 'attack') return;
    }
  }
  if (!f.edgeDone && f.act.t > m.h1) {
    f.edgeDone = true;
    f.edgeEndT = f.time;
    if (!f.hitDone) {
      f.whiffT = f.time;
      ev.push({ type: 'whiff', by: i, at: [...f.pos] });
    }
  }
  if (f.act.t >= m.t1) {
    const next = f.chain?.[f.chainI + 1];
    if (next && (f.queued || f.kind === 'special')) {
      f.chainI++;
      startStrike(duel, i, next, f.kind, true, ev);
    } else endStrike(f);
  }
}

function tick(duel, i, dt, ev) {
  const f = duel.f[i];
  const ldt = dt * timeScale(f);
  f.time += ldt;
  f.wish = [0, 0];
  regen(f, dt);
  regenForce(f, dt);
  tickForce(f, dt);
  if (f.dodgeT > 0) f.dodgeT = Math.max(0, f.dodgeT - ldt);
  if (f.switchT > 0) f.switchT = Math.max(0, f.switchT - ldt);
  if (f.reactT > 0) {
    f.reactT -= ldt;
    if (f.reactT <= 0) {
      f.reactT = 0;
      if (f.state === 'stagger' || f.state === 'hit') f.state = 'idle';
      if (f.broken) {
        f.broken = false;
        restoreGuard(f);
        ev.push({ type: 'guardRestored', by: i, at: [...f.pos] });
      }
    }
  }
  // sevenForms.js's meet and push set a stagger themselves; where react refused it (a grace, the cap spent), it has no
  // time to run and ends here, so nobody is left reeling with nothing to count it down
  if ((f.state === 'stagger' || f.state === 'hit') && f.reactT <= 0) endStrike(f);
  if (f.graceT > 0) f.graceT = Math.max(0, f.graceT - ldt);
  if (f.state === 'stagger' || f.state === 'hit') f.lockT += ldt;
  else if (f.lockT > 0) {
    // lockT is summed a step at a time: a reaction of exactly graceAfter must earn the grace, not miss it by a rounding
    if (f.lockT >= PACE.graceAfter - 1e-9) f.graceT = PACE.grace;
    f.lockT = 0;
  }
  if (!alive(f)) return;
  const t = aim(duel, i);
  if (t) f.yaw = turnToward(f.yaw, Math.atan2(t.pos[0] - f.pos[0], t.pos[1] - f.pos[1]), turnRate({ state: f.state, untilEdge: untilEdge(f) }), ldt);
}

// A strike steps in over its wind-up, where it faces as it turns (so one that
// tracks steps after its target): each step closes toward the blade's touch
// as fast as the time left to the live edge asks, never past the top speed
// (stepFor) nor further than MOTION.stepMax in all.
function stepIn(duel, i, ldt) {
  const f = duel.f[i];
  const m = moveOf(f);
  const t = f.target >= 0 ? duel.f[f.target] : null;
  if (!m || f.state !== 'attack' || !t || f.act.t >= m.h0 || f.act.stepLeft <= 0) return;
  const left = Math.max(ldt, untilEdge(f));
  const d = Math.min(f.act.stepLeft, (stepFor(dist(f, t), touchOf(f), left) * ldt) / left);
  f.act.stepLeft -= d;
  f.pos[0] += Math.sin(f.yaw) * d;
  f.pos[1] += Math.cos(f.yaw) * d;
}

function move(duel, i, dt) {
  const f = duel.f[i];
  const ldt = dt * timeScale(f);
  for (const g of f.glides) {
    const [x, z] = glideStep(g, ldt);
    f.pos[0] += x;
    f.pos[1] += z;
  }
  stepIn(duel, i, ldt);
  f.glides = f.glides.filter((g) => g.t < g.dur);
  if (alive(f) && !STILL.has(f.state) && f.dodgeT <= 0 && f.state !== 'attack' && f.state !== 'stagger' && f.state !== 'hit') {
    f.pos[0] += (f.wish?.[0] ?? 0) * dt;
    f.pos[1] += (f.wish?.[1] ?? 0) * dt;
  }
}

function separate(duel) {
  const n = duel.f.length;
  for (let p = 0; p < n; p++) {
    for (let q = p + 1; q < n; q++) {
      const a = duel.f[p];
      const b = duel.f[q];
      if (!alive(a) || !alive(b)) continue;
      const d = dist(a, b);
      if (d >= PACE.apart) continue;
      const k = (PACE.apart - d) / 2 / (d || 1);
      const dx = d ? (b.pos[0] - a.pos[0]) * k : PACE.apart / 2;
      const dz = d ? (b.pos[1] - a.pos[1]) * k : 0;
      a.pos[0] -= dx; a.pos[1] -= dz; b.pos[0] += dx; b.pos[1] += dz;
    }
  }
}

const teamDown = (duel, team) => duel.f.every((f) => f.team !== team || f.hp <= 0);

export function fightStep(duel, ctl, dt) {
  const ev = [];
  if (duel.over) return ev;
  duel.time += dt;
  if (duel.bindCooldown > 0) duel.bindCooldown = Math.max(0, duel.bindCooldown - dt);
  const n = duel.f.length;
  for (let i = 0; i < n; i++) tick(duel, i, dt, ev);

  // Active Saber Lock (Blade Bind): lock fighters face-to-face at CLASH_TUNING.bindDistance
  // and resolve rapid strike/push tug-of-war before returning to free combat!
  if (duel.bind?.active) {
    const ba = duel.bind.a;
    const bb = duel.bind.b;
    const fa = duel.f[ba];
    const fb = duel.f[bb];
    const ca = ctl?.[ba] ?? IDLE;
    const cb = ctl?.[bb] ?? IDLE;
    // Detect rising-edge taps (or AI steady effort)
    const tapA = (ca.light || ca.heavy || ca.push) ? 1 : 0;
    const tapB = (cb.light || cb.heavy || cb.push) ? 1 : (fb.mind ? 0.14 : 0);
    const pushA = tapA && !fa.lastBindPush ? 1 : 0;
    const pushB = tapB === 1 ? (!fb.lastBindPush ? 1 : 0) : tapB * dt * 8;
    fa.lastBindPush = tapA;
    fb.lastBindPush = tapB === 1 ? 1 : 0;
    const res = stepBind(duel.bind, { pushA, pushB, mightA: fa.might * fa.form.dmg, mightB: fb.might * fb.form.dmg, dt });
    duel.bind = res.bind;
    // Smoothly ease pair toward CLASH_TUNING.bindDistance capped at MOTION.top.step * dt (never teleport!)
    const dx = fb.pos[0] - fa.pos[0];
    const dz = fb.pos[1] - fa.pos[1];
    const d = Math.hypot(dx, dz) || 1;
    const ux = dx / d;
    const uz = dz / d;
    const mx = (fa.pos[0] + fb.pos[0]) / 2;
    const mz = (fa.pos[1] + fb.pos[1]) / 2;
    const half = CLASH_TUNING.bindDistance / 2;
    const maxStep = MOTION.top.step * dt * 0.8;
    const moveToward = (f, tx, tz) => {
      const ex = tx - f.pos[0];
      const ez = tz - f.pos[1];
      const el = Math.hypot(ex, ez);
      if (el <= maxStep || el < 1e-6) { f.pos[0] = tx; f.pos[1] = tz; }
      else { f.pos[0] += (ex / el) * maxStep; f.pos[1] += (ez / el) * maxStep; }
    };
    moveToward(fa, mx - ux * half, mz - uz * half);
    moveToward(fb, mx + ux * half, mz + uz * half);
    fa.yaw = Math.atan2(ux, uz);
    fb.yaw = Math.atan2(-ux, -uz);
    duel.bind.at = [mx, mz];
    if (res.broken) {
      fa.state = 'idle';
      fb.state = 'idle';
      duel.bindCooldown = CLASH_TUNING.bindCooldown;
      if (!res.draw && res.winner != null && res.loser != null) {
        const winF = duel.f[res.winner];
        const loseF = duel.f[res.loser];
        loseF.posture = Math.max(0, loseF.posture - CLASH_TUNING.bindWinPostureShock);
        winF.riposteT = winF.time;
        react(loseF, 'stagger', Math.min(PACE.react.broken, CLASH_TUNING.bindWinStagger));
        if (loseF.posture <= 0) loseF.broken = true;
        shove(loseF, winF, 1.15, MOTION.push, 'push');
      } else {
        shove(fa, fb, 0.75, MOTION.push, 'push');
        shove(fb, fa, 0.75, MOTION.push, 'push');
      }
      ev.push({ type: 'bindBreak', winner: res.winner, loser: res.loser, draw: res.draw, at: [mx, mz] });
      duel.bind = null;
      duel.stopT = Math.max(duel.stopT ?? 0, 0.06);
    } else {
      ev.push({ type: 'bindTick', pressure: duel.bind.pressure, intensity: duel.bind.intensity, at: [mx, mz] });
    }
    return ev;
  }

  for (let i = 0; i < n; i++) {
    const f = duel.f[i];
    const c = ctl?.[i] ?? (f.mind?.decide ? f.mind.decide(duel, i, dt) : null) ?? IDLE;
    control(duel, i, c, ev);
  }
  for (let i = 0; i < n; i++) advance(duel, i, dt, ev);
  for (let i = 0; i < n; i++) {
    const f = duel.f[i];
    if (f.state !== 'finisher' || !f.finisher) continue;
    const j = f.finisher.with;
    const t = duel.f[j];
    const r = stepFinish(f, t, dt * timeScale(f));
    if (!r) continue;
    ev.push({ type: 'finished', by: i, to: j, dmg: r.dmg, weight: 1, at: [...t.pos] });
    if (r.dead) ev.push({ type: 'dead', by: i, to: j, how: 'finisher', at: [...t.pos] });
    else if (!react(t, 'stagger', r.stagger)) t.state = 'idle';
  }
  for (let i = 0; i < n; i++) move(duel, i, dt);
  separate(duel);
  for (const f of duel.f) {
    const [x, z] = inBounds(f.pos, duel.bounds);
    f.pos[0] = x;
    f.pos[1] = z;
  }
  if (teamDown(duel, 0) || teamDown(duel, 1)) duel.over = true;
  for (const e of ev) {
    const stop = e.type === 'hit' ? (e.heavy ? HITSTOP.heavy : 0) : HITSTOP[e.type] ?? 0;
    if (stop) duel.stopT = Math.max(duel.stopT ?? 0, stop);
  }
  for (let i = 0; i < n; i++) if (duel.f[i].mind?.observe) duel.f[i].mind.observe(duel, i, ev);
  return ev;
}

export const createClock = () => ({ acc: 0, alpha: 0 });

export function frames(duel, clock, frameDt, ctlFn) {
  const ev = [];
  clock.acc += Math.max(0, frameDt);
  while (clock.acc >= STEP - 1e-12) {
    clock.acc -= STEP;
    if (duel.stopT > 1e-12) {
      duel.stopT = Math.max(0, duel.stopT - STEP);
      continue;
    }
    for (const e of fightStep(duel, ctlFn(duel), STEP)) ev.push({ ...e, t: duel.time });
  }
  clock.alpha = Math.max(0, clock.acc) / STEP;
  return ev;
}

export const winner = (duel) => (!duel.over ? null : teamDown(duel, 1) && !teamDown(duel, 0) ? 0 : teamDown(duel, 0) && !teamDown(duel, 1) ? 1 : null);
