// Scripted players for testing the opponents' minds: each plays the player's
// side with one habit a person falls into, so a fight against it asks whether
// a mind finds the habit out. A bot sees what a player sees (a tell and how
// far along it is, from the opponent's body) and answers after a person's
// reaction, timed by the tell a plain strike of that move would show: it
// does not know a strike is held back until the blade is late, which is the
// mistake a delay is made to catch. Seeded. It draws nothing and is used only
// by tests and the bench (sevenFormsBench.js).
//
//   HABITS, STYLES_OF_PLAY       masher (only light, as fast as it goes), roller (only dodges), punisher (parries,
//                                strikes only into a riposte or an opening); parrier (guards just before the strike it expects), dodger (sidesteps left),
//                                heavy (leans on heavy strikes, blocks), turtle (holds its guard), mixed (any answer)
//   createBot({ habit, rng?, react?, lead?, spread? }) → bot   lead: s before the strike it expects that it acts; spread: ± s
//   botControls(bot, duel, i, dt) → controls for fighter i, as fightStep takes them

import { MOVES } from './sevenForms.js';
import { tellOf } from './sevenFormsTell.js';
import { PACE } from './sevenFormsFight.js';

export const HABITS = Object.freeze(['parrier', 'dodger', 'heavy', 'turtle', 'mixed']);
// the three the three-meter rules are measured by: one that only mashes light, one that only rolls, one that parries
// and punishes (strikes only into a parry's riposte or an opponent left open)
export const STYLES_OF_PLAY = Object.freeze(['masher', 'roller', 'punisher']);

const IDLE = () => ({ light: false, heavy: false, special: false, push: false, block: false, dodge: false, form: -1, wx: 0, wz: 0, run: false, dx: 0, dz: -1 });
const dist = (a, b) => Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]);
const span = (rng, a, b) => a + rng() * (b - a);

// lead: how long before the strike it expects that it acts; a parry window is 0.22 s at normal
const LEAD = Object.freeze({ parrier: 0.12, dodger: 0.15, heavy: 0.3, turtle: 0.3, mixed: 0.12, masher: 0, roller: 0.15, punisher: 0.12 });
// a person's timing is not a clock's: each answer lands within this much either side of the habit
const SPREAD = 0.08;

export function createBot({ habit = 'mixed', rng = Math.random, react = 0.2, lead, spread = SPREAD } = {}) {
  return { habit, rng, react, spread, lead: lead ?? LEAD[habit] ?? 0.12, seen: new Map(), cool: span(rng, 0.4, 1), queue: 0, lastMove: null, answer: null };
}

// the strike it expects: a plain one of that move, its floor counted from the last edge where it is a chain's link
function expected(duel, k) {
  const f = duel.f[k];
  const m = MOVES[f.act.id];
  const since = f.edgeEndT !== null && f.act.start - f.edgeEndT < 0.5 ? f.act.start - f.edgeEndT : 0;
  return tellOf(m, f.form, duel.level, { from: f.tell.from, unblockable: f.tell.kind === 'unblockable', since }).dur;
}

function pickAnswer(bot, unblockable) {
  if (bot.habit === 'masher') return 'none';
  if (unblockable) return 'dodgeB';
  switch (bot.habit) {
    case 'roller':
      return bot.rng() < 0.5 ? 'dodgeL' : 'dodgeR';
    case 'punisher':
      return 'guard';
    case 'parrier':
      return 'guard';
    case 'dodger':
      return 'dodgeL';
    case 'heavy':
    case 'turtle':
      return 'guard';
    default: {
      const r = bot.rng();
      return r < 0.4 ? 'guard' : r < 0.6 ? 'dodgeL' : r < 0.8 ? 'dodgeR' : 'none';
    }
  }
}

export function botControls(bot, duel, i, dt) {
  const me = duel.f[i];
  const c = IDLE();
  if (me.hp <= 0) return c;
  const now = me.time;

  // the strikes coming at it, each seen from its start
  let soon = null;
  for (let k = 0; k < duel.f.length; k++) {
    const f = duel.f[k];
    if (f.team === me.team || f.hp <= 0 || f.target !== i || f.state !== 'attack' || !f.tell) continue;
    const key = `${k}:${f.lastAttackT}`;
    if (!bot.seen.has(key)) bot.seen.set(key, { k, start: now, edge: now + expected(duel, k), answer: pickAnswer(bot, f.tell.kind === 'unblockable'), off: (bot.rng() * 2 - 1) * bot.spread, done: false });
    const s = bot.seen.get(key);
    if (!soon || s.edge < soon.edge) soon = s;
  }
  for (const [key, s] of bot.seen) if (now - s.edge > 1) bot.seen.delete(key);

  if (soon && now >= soon.start + bot.react) {
    const at = soon.edge - bot.lead + soon.off;
    if (soon.answer === 'guard') c.block = now >= at && now <= soon.edge + 0.35;
    else if (soon.answer.startsWith('dodge') && !soon.done && now >= at) {
      soon.done = true;
      c.dodge = true;
      c.dx = soon.answer === 'dodgeL' ? -1 : soon.answer === 'dodgeR' ? 1 : 0;
      c.dz = soon.answer === 'dodgeB' ? 1 : 0;
    }
  }
  if (bot.habit === 'turtle' && !c.dodge) c.block = c.block || (me.target >= 0 && dist(me, duel.f[me.target]) < 3.2 && bot.rng() < 0.98);

  const tgt = me.target >= 0 ? duel.f[me.target] : null;
  if (!tgt) return c;
  const d = dist(me, tgt);
  const ux = (tgt.pos[0] - me.pos[0]) / (d || 1);
  const uz = (tgt.pos[1] - me.pos[1]) / (d || 1);
  if (d > 2) {
    c.wx = ux;
    c.wz = uz;
    c.run = d > 3.5;
  }

  if (bot.habit === 'roller') return c;
  if (bot.habit === 'masher') {
    c.light = !c.dodge;
    return c;
  }
  // its own strikes: carry a chain on, and start one when the way is clear
  if (me.state === 'attack') {
    if (bot.queue > 0 && me.kind === 'light' && me.act.id !== bot.lastMove && me.act.t > MOVES[me.act.id].h0) {
      bot.lastMove = me.act.id;
      bot.queue--;
      c.light = true;
    }
    return c;
  }
  bot.cool -= dt;
  const incoming = soon && soon.edge - now < 0.6;
  const reeling = tgt.state === 'stagger' || tgt.state === 'hit';
  if (bot.habit === 'punisher') {
    // only into a riposte it earned or an opponent left open, and never into a strike coming
    const opening = reeling || tgt.openT > 0 || now - me.riposteT < 0.6;
    if (!opening || incoming || d > PACE.reach * (me.form.reach ?? 1)) return c;
    c.block = false;
    c[reeling ? 'heavy' : 'light'] = true;
    bot.queue = reeling ? 0 : 1;
    bot.lastMove = null;
    return c;
  }
  // a turtle lowers its guard only to strike
  const guarded = c.block && !(bot.habit === 'turtle' && !(soon && soon.edge - now < 0.6));
  if (bot.cool <= 0 && !guarded && !c.dodge && !incoming && d <= PACE.reach * (me.form.reach ?? 1)) {
    c.block = false;
    const heavy = bot.habit === 'heavy' ? bot.rng() < 0.7 : reeling || bot.rng() < 0.2;
    c[heavy ? 'heavy' : 'light'] = true;
    bot.queue = heavy ? 0 : Math.floor(span(bot.rng, 0, 2.99));
    bot.lastMove = null;
    bot.cool = span(bot.rng, 0.7, 1.6) * (bot.habit === 'turtle' ? 1.8 : 1);
  }
  return c;
}
