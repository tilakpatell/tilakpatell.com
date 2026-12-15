// A Seven Forms duel, stepped without a canvas: two fighters, their controls
// in (a player's, or sevenFormsAi.js's think), what happened out. It plays a
// strike's clip time, carries a chain, raises and drops the guard, lands the
// push and the dodge, and runs every contact through sevenForms.js. A scene
// draws its state (pos, yaw, act.id at act.t, state) and plays its events as
// sparks, sounds and reactions; the same step runs a fight in a test.
//
//   PACE                walk and run (m/s), the reach of a blade (m), the arena, the seconds a reaction holds (the site's own)
//   createDuel({ a, b }) → duel   a, b: { who? (a STYLES key), form?, pos: [x, z], hp? }
//   fightStep(duel, [ctlA, ctlB], dt) → events[]   ctl: sevenFormsAi's controls shape ({ light, heavy, special, push, block, dodge, form, wx, wz, run, dx, dz })
//     events: { type: 'strike'|'parry'|'block'|'guardBroken'|'crushed'|'hit'|'push'|'dodge'|'form'|'dead', by, to, dmg?, bonus?, at: [x, z] }
//   view(f)             what sevenFormsAi's think reads of a fighter
//   winner(duel)        0 | 1 | null

import {
  MOVES, TUNING, FORMS, createFighter, setForm, tryAttack, raiseGuard, live, meet, strikeDamage, push, tryPush, regen, spend, styleFor,
} from './sevenForms.js';

export const PACE = Object.freeze({
  walk: 1.55,
  run: 3.3,
  reach: 2.4,
  arena: 7.2,
  apart: 0.9,
  react: Object.freeze({ hit: 0.35, heavy: 0.8, parried: 0.9, broken: 1.2, shoved: 0.7, recoil: 0.4 }),
  dodge: 0.45,
});

function fighter(o) {
  const st = styleFor(o.who);
  const f = createFighter({ form: o.form ?? st.form, hp: o.hp, might: st.might });
  return Object.assign(f, {
    who: o.who ?? 'default',
    pace: st.pace,
    pos: [...o.pos],
    yaw: 0,
    time: 0,
    act: null,
    chainI: 0,
    queued: false,
    hitDone: false,
    lastAttackT: -1,
    reactT: 0,
    dodgeT: 0,
    guardHeld: false,
  });
}

export function createDuel({ a, b }) {
  return { f: [fighter(a), fighter(b)], time: 0, over: false };
}

const moveOf = (f) => (f.act ? MOVES[f.act.id] : null);

export function view(f) {
  const m = moveOf(f);
  const speed = m ? m.rate * f.form.speed : 1;
  return {
    pos: f.pos,
    time: f.time,
    state: f.state,
    hp: f.hp,
    stamina: f.stamina,
    posture: f.posture,
    formIndex: f.formIndex,
    kind: f.kind,
    moveId: f.act?.id ?? null,
    busy: f.state === 'attack' || f.state === 'stagger' || f.state === 'hit' || f.dodgeT > 0,
    attacking: f.state === 'attack',
    lastAttackT: f.lastAttackT,
    edgeT: f.act?.t ?? 0,
    liveStart: m?.h0 ?? 0,
    liveEnd: m?.h1 ?? 0,
    timeToHit: m ? Math.max(0, (m.h0 - f.act.t) / speed) : 9,
  };
}

function start(f, id) {
  f.act = { id, t: MOVES[id].t0 };
  f.hitDone = false;
  f.queued = false;
  f.lastAttackT = f.time;
}

function react(f, state, secs) {
  f.state = state;
  f.reactT = Math.max(f.reactT, secs);
  f.act = null;
  f.chain = null;
}

const dist = (a, b) => Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]);

function facing(a, b) {
  const d = dist(a, b) || 1;
  return (Math.sin(a.yaw) * (b.pos[0] - a.pos[0]) + Math.cos(a.yaw) * (b.pos[1] - a.pos[1])) / d;
}

function doPush(duel, i, ev) {
  const [me, foe] = [duel.f[i], duel.f[1 - i]];
  if (!tryPush(me)) return;
  const r = push(me, foe, dist(me, foe), facing(me, foe));
  ev.push({ type: 'push', by: i, to: 1 - i, result: r.kind, dmg: r.dmg, at: [...foe.pos] });
  if (r.kind === 'shoved') react(foe, 'stagger', PACE.react.shoved);
  else if (r.kind === 'guardBroken') react(foe, 'stagger', PACE.react.broken);
  if (r.kick) {
    const d = dist(me, foe) || 1;
    const k = Math.min(r.kick * 0.25, 2);
    foe.pos[0] += ((foe.pos[0] - me.pos[0]) / d) * k;
    foe.pos[1] += ((foe.pos[1] - me.pos[1]) / d) * k;
  }
}

function control(duel, i, c, dt, ev) {
  const f = duel.f[i];
  if (f.hp <= 0) return;
  const free = f.state !== 'attack' && f.state !== 'stagger' && f.state !== 'hit' && f.dodgeT <= 0;
  if (c.form >= 0 && free && c.form !== f.formIndex) {
    setForm(f, c.form);
    ev.push({ type: 'form', by: i, form: FORMS[f.formIndex].name });
  }
  if (f.state === 'attack') {
    if (c[f.kind]) f.queued = true;
    return;
  }
  if (!free) return;
  if (c.dodge && f.stamina >= TUNING.dodgeCost) {
    spend(f, TUNING.dodgeCost);
    f.dodgeT = PACE.dodge;
    f.state = 'idle';
    const s = PACE.run * 1.6 * PACE.dodge;
    const cx = Math.cos(f.yaw) * c.dx + Math.sin(f.yaw) * -c.dz;
    const cz = -Math.sin(f.yaw) * c.dx + Math.cos(f.yaw) * -c.dz;
    f.pos[0] += cx * s;
    f.pos[1] += cz * s;
    ev.push({ type: 'dodge', by: i });
    return;
  }
  if (c.push) return doPush(duel, i, ev);
  for (const kind of ['special', 'heavy', 'light']) {
    if (!c[kind]) continue;
    if (kind === 'special' && f.form.special[0] === 'PUSH') return doPush(duel, i, ev);
    const chain = tryAttack(f, kind);
    if (chain) {
      f.chainI = 0;
      start(f, chain[0]);
      ev.push({ type: 'strike', by: i, kind, move: chain[0] });
      return;
    }
  }
  if (c.block) {
    raiseGuard(f, f.time);
  } else if (f.state === 'block') f.state = 'idle';
  const sp = (c.run ? PACE.run : PACE.walk) * f.form.move * f.pace;
  f.pos[0] += c.wx * sp * dt;
  f.pos[1] += c.wz * sp * dt;
}

function advance(duel, i, dt, ev) {
  const f = duel.f[i];
  const foe = duel.f[1 - i];
  const m = moveOf(f);
  if (!m || f.state !== 'attack') return;
  f.act.t += dt * m.rate * f.form.speed;
  if (!f.hitDone && live(m, f.act.t) && dist(f, foe) <= PACE.reach && facing(f, foe) > 0.3 && foe.hp > 0) {
    f.hitDone = true;
    if (foe.dodgeT > 0 && foe.dodgeT > PACE.dodge - TUNING.dodgeIFrames[1]) return;
    const r = meet(f, foe, m, foe.time);
    const at = [(f.pos[0] + foe.pos[0]) / 2, (f.pos[1] + foe.pos[1]) / 2];
    if (r.kind === 'parry') {
      react(f, 'stagger', PACE.react.parried);
      ev.push({ type: 'parry', by: 1 - i, to: i, at });
      return;
    }
    if (r.kind === 'guardBroken') react(foe, 'stagger', PACE.react.broken);
    if (r.kind === 'block' && r.recoil) react(f, 'stagger', PACE.react.recoil);
    if (r.kind !== 'hit') {
      ev.push({ type: r.kind, by: i, to: 1 - i, dmg: r.dmg ?? 0, at });
      if (foe.hp <= 0) ev.push({ type: 'dead', by: i, to: 1 - i, at: [...foe.pos] });
      return;
    }
    const zone = m.aim > 10 ? 'head' : m.aim < -20 ? 'leg' : 'body';
    const s = strikeDamage(f, foe, m, zone, f.time);
    ev.push({ type: 'hit', by: i, to: 1 - i, dmg: s.dmg, bonus: s.bonus, zone, at });
    if (s.dead) ev.push({ type: 'dead', by: i, to: 1 - i, at: [...foe.pos] });
    else react(foe, s.heavy ? 'stagger' : 'hit', s.heavy ? PACE.react.heavy : PACE.react.hit);
    return;
  }
  if (f.act.t >= m.t1) {
    const next = f.chain?.[f.chainI + 1];
    if (next && (f.queued || f.kind === 'special')) {
      f.chainI++;
      start(f, next);
      ev.push({ type: 'strike', by: i, kind: f.kind, move: next });
    } else {
      f.state = 'idle';
      f.act = null;
      f.chain = null;
    }
  }
}

export function fightStep(duel, ctl, dt) {
  const ev = [];
  if (duel.over) return ev;
  duel.time += dt;
  for (const [i, f] of duel.f.entries()) {
    f.time += dt;
    regen(f, dt);
    if (f.dodgeT > 0) f.dodgeT = Math.max(0, f.dodgeT - dt);
    if (f.reactT > 0) {
      f.reactT -= dt;
      if (f.reactT <= 0) {
        f.reactT = 0;
        f.state = 'idle';
      }
    }
    const foe = duel.f[1 - i];
    f.yaw = Math.atan2(foe.pos[0] - f.pos[0], foe.pos[1] - f.pos[1]);
    control(duel, i, ctl[i], dt, ev);
  }
  for (let i = 0; i < 2; i++) advance(duel, i, dt, ev);
  const [a, b] = duel.f;
  const d = dist(a, b);
  if (d < PACE.apart) {
    const k = (PACE.apart - d) / 2 / (d || 1);
    const dx = (b.pos[0] - a.pos[0]) * k;
    const dz = (b.pos[1] - a.pos[1]) * k;
    a.pos[0] -= dx; a.pos[1] -= dz; b.pos[0] += dx; b.pos[1] += dz;
  }
  for (const f of duel.f) {
    const r = Math.hypot(f.pos[0], f.pos[1]);
    if (r > PACE.arena) { f.pos[0] *= PACE.arena / r; f.pos[1] *= PACE.arena / r; }
  }
  if (a.hp <= 0 || b.hp <= 0) duel.over = true;
  return ev;
}

export const winner = (duel) => (!duel.over ? null : duel.f[0].hp > 0 ? 0 : duel.f[1].hp > 0 ? 1 : null);
