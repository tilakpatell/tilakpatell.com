// The duel game's opponent (the owner's Seven Forms), as a pure brain: the
// fighter it plays and the one it faces in, the controls it would press out.
// Its three levels and every chance are the game's own. Seeded: pass `rng`
// and the same fight fences the same way. A scene reads the controls and runs
// them through sevenForms.js exactly as it runs the player's.
//
//   LEVELS                 Initiate, Knight, Master: { react s, block, parry, dodge, aggro, chain, special }
//   createBrain({ level = 1, forms = all seven, rng = Math.random }) → b
//   think(b, me, foe, dt) → controls { light, heavy, special, push, block, dodge, form (-1 or 0…6), wx, wz (walk, world, ≤1), run, dx, dz }
//     me / foe: { pos: [x, z], time, state, hp, stamina, posture, formIndex, kind?, moveId?, busy?,
//                 attacking?, lastAttackT?, timeToHit?, edgeT? (clip seconds), liveStart?, liveEnd? (its strike's live edge) }

import { FORMS } from './sevenForms.js';

export const LEVELS = Object.freeze([
  Object.freeze({ name: 'Initiate', react: 0.34, block: 0.5, parry: 0.06, dodge: 0.1, aggro: 0.42, chain: 1, special: 0.06 }),
  Object.freeze({ name: 'Knight', react: 0.22, block: 0.78, parry: 0.22, dodge: 0.16, aggro: 0.7, chain: 2, special: 0.14 }),
  Object.freeze({ name: 'Master', react: 0.13, block: 0.93, parry: 0.46, dodge: 0.2, aggro: 0.95, chain: 3, special: 0.2 }),
]);

// How near it fences, how far it stands off to get its breath, where it runs.
export const RANGES = Object.freeze({ notice: 3.6, strike: 3.3, run: 4.5, rest: 3.4, base: 2.1, restLow: 22, restHigh: 58 });

const span = (rng, a, b) => a + rng() * (b - a);

export function createBrain({ level = 1, forms = [0, 1, 2, 3, 4, 5, 6], rng = Math.random } = {}) {
  return {
    L: LEVELS[level],
    forms,
    rng,
    plan: null,
    seen: -1,
    cool: span(rng, 0.6, 1.4),
    queue: 0,
    lastMove: null,
    strafe: rng() < 0.5 ? 1 : -1,
    strafeT: span(rng, 1.2, 3),
    formT: span(rng, 7, 12),
    blockHold: 0,
    rest: false,
  };
}

export function idleControls() {
  return { light: false, heavy: false, special: false, push: false, block: false, dodge: false, form: -1, wx: 0, wz: 0, run: false, dx: 0, dz: -1 };
}

export function think(b, me, foe, dt) {
  const { L, rng } = b;
  const c = idleControls();
  const ax = foe.pos[0] - me.pos[0];
  const az = foe.pos[1] - me.pos[1];
  const dist = Math.hypot(ax, az) || 0.001;
  const ux = ax / dist;
  const uz = az / dist;
  if (foe.hp <= 0 || me.hp <= 0) return c;

  // a strike seen coming: decide once how to meet it, after its reaction time
  if (foe.attacking && foe.lastAttackT !== b.seen && dist < RANGES.notice) {
    b.seen = foe.lastAttackT;
    const r = rng();
    const type = r < L.parry ? 'parry' : r < L.parry + L.dodge ? 'dodge' : r < L.parry + L.dodge + L.block * (1 - L.parry - L.dodge) ? 'block' : 'none';
    b.plan = { type, at: me.time + L.react * span(rng, 0.8, 1.3) };
  }
  if (foe.state === 'cast' && !b.plan && rng() < L.block * dt * 8) b.plan = { type: 'block', at: me.time + L.react, cast: true };

  const p = b.plan;
  if (p) {
    const pending = (foe.attacking && foe.edgeT < foe.liveEnd + 0.08) || (p.cast && foe.state === 'cast');
    if (pending) {
      if (me.time >= p.at) {
        if (p.type === 'block') c.block = true;
        else if (p.type === 'parry') c.block = foe.timeToHit < 0.1;
        else if (p.type === 'dodge' && foe.timeToHit < 0.2 && !p.done) {
          p.done = true;
          c.dodge = true;
          c.dx = rng() < 0.55 ? 0 : b.strafe;
          c.dz = c.dx ? 0 : -1;
        }
      }
    } else {
      b.plan = null;
      b.blockHold = 0.12;
    }
  }
  if (b.blockHold > 0) {
    b.blockHold -= dt;
    c.block = true;
  }
  // a light chain carried on, one link a strike
  if (me.state === 'attack' && b.queue > 0 && me.kind === 'light' && me.moveId !== b.lastMove && me.edgeT > me.liveStart) {
    b.lastMove = me.moveId;
    b.queue--;
    c.light = true;
  }
  if (me.busy) return c;

  if ((b.formT -= dt) < 0) {
    b.formT = span(rng, 8, 14);
    let f = b.forms[Math.floor(rng() * b.forms.length)];
    if (me.hp < 35 && b.forms.includes(2) && rng() < 0.5) f = 2;
    if (foe.posture < 45 && b.forms.includes(4) && rng() < 0.5) f = 4;
    c.form = f;
  }
  if ((b.strafeT -= dt) < 0) {
    b.strafeT = span(rng, 1.2, 3.2);
    b.strafe = rng() < 0.5 ? 1 : -1;
  }
  if (me.stamina < RANGES.restLow) b.rest = true;
  else if (me.stamina > RANGES.restHigh) b.rest = false;

  const want = b.rest ? RANGES.rest : RANGES.base + 0.5 * (1 - L.aggro);
  const sx = -uz * b.strafe;
  const sz = ux * b.strafe;
  const close = dist > want + 0.3 ? 1 : dist < want - 0.5 ? -0.8 : 0;
  c.wx = ux * close + sx * 0.55;
  c.wz = uz * close + sz * 0.55;
  const m = Math.hypot(c.wx, c.wz);
  if (m > 1) {
    c.wx /= m;
    c.wz /= m;
  }
  c.run = dist > RANGES.run && !b.rest;
  if (p && me.time >= p.at) return c;

  const reeling = foe.state === 'stagger' || foe.state === 'hit' || foe.state === 'recoil';
  b.cool -= dt * (reeling ? 5 : 1);
  if (b.cool < 0 && !b.rest && dist < RANGES.strike && !foe.attacking) {
    b.cool = span(rng, 0.35, 1.3) / L.aggro;
    const r = rng();
    b.lastMove = null;
    const pushes = FORMS[me.formIndex].special[0] === 'PUSH';
    if (reeling && r < 0.5) c.heavy = true;
    else if (r < L.special) {
      if (pushes) c.push = true;
      else c.special = true;
    } else if (r < L.special + 0.2) c.heavy = true;
    else if (r < L.special + 0.26 && foe.state === 'block') c.push = true;
    else {
      c.light = true;
      b.queue = Math.floor(span(rng, 0, L.chain + 0.99));
    }
  }
  return c;
}
