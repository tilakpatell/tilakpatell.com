// An opponent in a saber fight, as an agent: it sees late, reads the player,
// chooses and acts, every step seeded. It sees the others as they were its
// reaction time ago (a buffer of what it saw), so it meets a strike only once
// it could have seen it, and it can be wrong (its `mistake`). It learns the
// player's habits (sevenFormsRead.js) from how they answer its strikes and
// what they strike with; with `read: false` it learns nothing and answers by
// fixed chances, which is what the tests weigh it against. It chooses, when
// free and holding a turn (sevenFormsSquad.js), by a score for each option
// with a seeded spread: press, delay (a strike held past an early parry's
// window), feint, bait, punish, track (a strike held past a dodge's
// untouchable time), recover, switch (a counter-stance), the Force, a
// finisher. Who it is and how hard it fights come from the living cast
// (sevenFormsCast.js). It draws nothing: it hands sevenFormsFight.js the same
// controls a player's hand would. The design's section 3
// (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md).
//
//   createMind({ level?, persona?, read?, force?, rng?, squad?, forms?, flank? }) → mind   give it to a fighter as `mind`
//     (createDuel's o.mind); fightStep then asks mind.decide(duel, i, dt) for its controls and tells it
//     mind.observe(duel, i, events) what happened
//   COUNTER                             the stance it takes against a habit
//   OPTIONS                             the names of what it may choose, as `intent` shows them
//   mind.counts, mind.answers           how often it chose each option, and met a strike each way (parry, block,
//                                       dodge, or wrongly: early, none); mind.read, what it has learned

import { FORMS, MOVES, parryWindow } from './sevenForms.js';
import { createRead, noteAnswer, noteStrike, noteRange, lean } from './sevenFormsRead.js';
import { mindFor } from './sevenFormsCast.js';
import { want, mayStrike, started, release, places, strikePlace } from './sevenFormsSquad.js';
import { MOTION } from './sevenFormsMotion.js';
import { earned } from './sevenFormsFinish.js';
import { forceCost } from './sevenFormsForce.js';
import { PACE } from './sevenFormsFight.js';

export const OPTIONS = Object.freeze(['press', 'delay', 'feint', 'bait', 'punish', 'track', 'recover', 'switch', 'force', 'finish', 'answer', 'wait']);

// against a player who leans on heavies: Soresu's guard; who holds the guard: Djem So's weight (Niman's push
// for a Force-user); who dodges: Makashi's reach and thrusts; who keeps away: Ataru's leaps
export const COUNTER = Object.freeze({ heavy: 2, guards: 4, guardsForce: 5, dodges: 1, away: 3 });

// how near a strike must be seen to be met; how long a perception is kept; seconds a bait is held
const NOTICE = 3.6;
const KEEP = 1.2;
const BAIT = 1.2;
// a feint is left this near its live edge; a guard is kept up, or not, for a spell this long
const FEINT_LATE = 0.1;
const GUARD_SPELL = [0.6, 1.2];
const GUARD_SHARE = 0.6;
// against a player who strikes often (more than `from` strikes a second): `per` more chance to parry a strike a
// second over it, up to `most`, times the trust in what it has seen
const MASH = Object.freeze({ from: 0.6, per: 0.25, most: 0.5 });
const REST = Object.freeze({ low: 22, high: 58, posture: 30, back: 3.4 });

const IDLE = () => ({ light: false, heavy: false, special: false, push: false, block: false, dodge: false, form: -1, wx: 0, wz: 0, run: false, dx: 0, dz: -1 });
const span = (rng, a, b) => a + rng() * (b - a);
const dist = (a, b) => Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1]);

export function createMind({ level = 'normal', persona = null, read = true, force = false, rng = Math.random, squad = null, forms = null, flank = false } = {}) {
  const n = mindFor({ level, persona, read, force });
  const mind = {
    n,
    rng,
    squad,
    flank,
    forms: forms ?? [0, 1, 2, 3, 4, 5, 6],
    read: createRead({ learn: n.learn }),
    seen: [],
    delay: n.react,
    guard: null,
    plan: null,
    cool: span(rng, 0.3, 0.8),
    formT: span(rng, 6, 10),
    strafe: rng() < 0.5 ? 1 : -1,
    strafeT: span(rng, 1.2, 3),
    resting: false,
    baitT: 0,
    queue: 0,
    chainDelay: 0,
    follow: false,
    guarding: false,
    guardT: 0,
    lastMove: null,
    wasAttacking: false,
    myStrike: null,
    answered: true,
    counts: Object.fromEntries(OPTIONS.map((o) => [o, 0])),
    answers: { parry: 0, block: 0, dodge: 0, early: 0, none: 0 },
  };
  mind.decide = (duel, i, dt) => decide(mind, duel, i, dt);
  mind.observe = (duel, i, ev) => observe(mind, duel, i, ev);
  return mind;
}

// what it saw of a fighter: the few fields a person reads off a body
function snap(f, now) {
  const m = f.act ? MOVES[f.act.id] : null;
  const rate = m ? m.rate * f.form.speed : 1;
  const untilEdge = !m || f.state !== 'attack' ? 9 : f.act.t >= m.h0 ? 0 : Math.max(0, f.act.windup - f.act.wt);
  return {
    now,
    pos: [...f.pos],
    yaw: f.yaw,
    state: f.state,
    attacking: f.state === 'attack' && Boolean(m) && f.act.t <= m.h1,
    lastAttackT: f.lastAttackT,
    kind: f.kind,
    power: m ? m.power * f.form.dmg : 0,
    edgeAt: now + untilEdge + (m && f.act.t > m.h0 ? -(f.act.t - m.h0) / rate : 0),
    blockT: f.blockT,
    blocking: f.state === 'block',
    dodging: f.dodgeT > 0,
    hp: f.hp,
    posture: f.posture,
    stamina: f.stamina,
    whiffT: f.whiffT,
    open: f.openT > 0,
    target: f.target,
    form: f.form,
    parryK: f.parryK ?? 1,
  };
}

// the newest thing it saw at least its reaction time ago
function seenOf(mind, now) {
  let best = null;
  for (const s of mind.seen) if (s.now <= now - mind.delay) best = s;
  return best;
}

function answerChoice(mind, s, me, L) {
  const { n, rng } = mind;
  const heavy = s.power >= 1.5;
  const flinch = n.flinches && me.state === 'hit';
  // a player read to strike often is met at the blade: its rhythm is expected
  const rhythm = n.read && L ? Math.min(MASH.most, MASH.per * Math.max(0, L.aggression - MASH.from)) * L.mixTrust : 0;
  let parry = Math.min(0.9, n.parry * (heavy ? 0.6 : 1) * (flinch ? 0.5 : 1) + rhythm);
  let dodge = Math.min(1 - parry, n.dodge + (heavy ? 0.25 : 0));
  if (mind.baitT > 0) [parry, dodge] = [Math.max(parry, 0.8), 0];
  if (rng() < n.mistake) return rng() < 0.5 ? 'early' : 'none';
  const r = rng();
  if (r < parry) return 'parry';
  if (r < parry + dodge) return 'dodge';
  return rng() < n.block ? 'block' : 'none';
}

// meeting a strike it has seen coming
function defend(mind, duel, i, c) {
  const me = duel.f[i];
  const now = duel.time;
  const s = mind.guard;
  if (!s) return false;
  const left = s.edgeAt - now;
  if (left < -0.25 || me.state === 'stagger' || me.state === 'hit') {
    mind.guard = null;
    return false;
  }
  const w = parryWindow(me.form);
  // a guard held past its window only blocks: it drops for a step and comes up fresh, late or not, before the blow
  if (s.type === 'parry') c.block = me.state === 'block' ? me.time - me.blockT <= w : left <= w * 0.5;
  else if (s.type === 'block') c.block = left <= 0.3 || me.state === 'block';
  else if (s.type === 'early') c.block = true;
  else if (s.type === 'dodge' && left <= 0.15 && !s.done) {
    s.done = true;
    const side = mind.n.dodgeSide === 'left' ? -1 : mind.n.dodgeSide === 'right' ? 1 : mind.rng() < 0.5 ? mind.strafe : 0;
    c.dodge = true;
    c.dx = side;
    c.dz = side ? 0 : 1;
  }
  me.intent = 'answer';
  return s.type !== 'none';
}

function counterForm(mind, L, me) {
  if (L.mixTrust < 0.4 && L.trust < 0.4) return -1;
  let want = -1;
  if (L.heavy > 0.5 && L.mixTrust >= 0.4) want = COUNTER.heavy;
  else if (L.guards > 0.6 && L.trust >= 0.4) want = me.forceUser ? COUNTER.guardsForce : COUNTER.guards;
  else if (L.dodges > 0.5 && L.trust >= 0.4) want = COUNTER.dodges;
  else if (L.range > 3.6) want = COUNTER.away;
  return mind.forms.includes(want) && want !== me.formIndex ? want : -1;
}

function choose(mind, duel, i, tgt, s, L) {
  const { n, rng } = mind;
  const me = duel.f[i];
  const reeling = s.state === 'stagger' || s.state === 'hit' || s.state === 'held';
  const whiffed = s.now - s.whiffT < 0.6 || s.open;
  const reads = n.read;
  const answers = L.answer.parry + L.dodges;
  const score = {
    // a plain strike is worth less the more surely the player is read to meet it
    press: n.press * (0.6 + 0.4 * (1 - s.posture / 100)) * (reads ? 1 - 0.8 * L.trust * answers : 1),
    delay: reads && L.leadTrust > 0.3 && L.answer.parry > 0.35 ? L.answer.parry * L.leadTrust * (0.9 + 0.6 * n.patience) : 0,
    feint: n.feint ? (reads ? answers * L.trust : 0.15) * (0.5 + 0.4 * n.patience) : 0,
    bait: reads && L.aggression > 0.4 && mind.baitT <= 0 ? 0.5 * Math.min(1, L.aggression) * n.patience : 0,
    punish: reeling || whiffed ? 0.95 : 0,
    track: reads && L.dodgeSide && L.dodges > 0.4 ? L.dodges * L.trust * 1.2 : 0,
    switch: reads && mind.formT <= 0 && counterForm(mind, L, me) >= 0 ? 0.6 : 0,
    force: me.forceUser && me.force >= forceCost('push', me.form) && (s.blocking || L.guards > 0.6) ? 0.35 : 0,
  };
  let best = 'press';
  let top = -1;
  for (const [k, v] of Object.entries(score)) {
    const x = v > 0 ? v + rng() * 0.15 : -1;
    if (x > top) [best, top] = [k, x];
  }
  return best;
}

function strike(mind, duel, i, c, kind, opts = {}) {
  const { n, rng } = mind;
  const me = duel.f[i];
  c[kind] = true;
  if (opts.delay) c.delay = opts.delay;
  mind.chainDelay = opts.delay ?? 0;
  const id = me.form[kind]?.[0];
  if (kind !== 'light' && n.unblockables && id && MOVES[id] && MOVES[id].power >= 2 && rng() < 0.4) c.unblockable = true;
  mind.queue = kind === 'light' ? Math.floor(span(rng, 0, n.chain + 0.99)) : 0;
  mind.lastMove = null;
  mind.myStrike = { feint: Boolean(opts.feint), at: duel.time };
  if (mind.squad) started(mind.squad, i, duel.time, { dodging: duel.f[me.target]?.dodgeT > 0 });
  mind.cool = span(rng, 0.25, 0.9) / Math.max(0.3, n.press);
  mind.answered = false;
}

function decide(mind, duel, i, dt) {
  const { n, rng, squad } = mind;
  const me = duel.f[i];
  const c = IDLE();
  const now = duel.time;
  const tgt = me.target >= 0 ? duel.f[me.target] : null;
  if (!tgt || tgt.hp <= 0 || me.hp <= 0) return c;

  mind.seen.push(snap(tgt, now));
  while (mind.seen.length && mind.seen[0].now < now - KEEP) mind.seen.shift();
  noteRange(mind.read, dist(me, tgt), dt);
  const s = seenOf(mind, now);

  // a strike seen coming at it
  if (s?.attacking && s.target === i && s.lastAttackT !== mind.seenStrike && dist(me, tgt) < NOTICE) {
    mind.seenStrike = s.lastAttackT;
    // a strike it baited is one it expects, and it sees it sooner
    mind.delay = n.react * span(rng, 0.8, 1.2) * (mind.baitT > 0 ? 0.5 : 1);
    mind.guard = { type: answerChoice(mind, s, me, lean(mind.read, now)), edgeAt: s.edgeAt, seenAt: now };
    mind.answers[mind.guard.type]++;
  }

  // its own strike: carry a chain on, leave a feint, let the turn go when it ends
  const attacking = me.state === 'attack';
  // a feint is left late, once the player has answered it; the real strike follows at once
  if (attacking && mind.myStrike?.feint && me.tell && me.tell.in < FEINT_LATE) {
    c.feint = true;
    mind.myStrike.feint = false;
    mind.follow = true;
    return c;
  }
  if (attacking && mind.queue > 0 && me.kind === 'light' && me.act && me.act.id !== mind.lastMove && me.act.t > MOVES[me.act.id].h0) {
    mind.lastMove = me.act.id;
    mind.queue--;
    c.light = true;
    if (mind.chainDelay) c.delay = mind.chainDelay;
  }
  // a feint keeps its turn for the strike that follows it
  if (mind.wasAttacking && !attacking && squad && !mind.follow) release(squad, i);
  mind.wasAttacking = attacking;
  if (defend(mind, duel, i, c) && !attacking) return c;
  if (!s || attacking || me.state === 'stagger' || me.state === 'hit' || me.dodgeT > 0 || me.openT > 0 || me.state === 'held' || me.state === 'taken' || me.state === 'finisher') return c;
  const L = lean(mind.read, now);

  mind.cool -= dt;
  mind.formT -= dt;
  mind.baitT = Math.max(0, mind.baitT - dt);
  if ((mind.strafeT -= dt) < 0) {
    mind.strafeT = span(rng, 1.2, 3) / n.strafe;
    mind.strafe = rng() < 0.5 ? 1 : -1;
  }
  if (me.stamina < REST.low || me.posture < REST.posture) mind.resting = true;
  else if (me.stamina > REST.high && me.posture > 50) mind.resting = false;

  const d = dist(me, tgt);
  const ux = (tgt.pos[0] - me.pos[0]) / (d || 1);
  const uz = (tgt.pos[1] - me.pos[1]) / (d || 1);
  const reeling = s.state === 'stagger' || s.state === 'hit' || s.state === 'held';

  // turns: one that covers a hurt ally asks first
  let holds = true;
  let place = null;
  if (squad) {
    const mates = duel.f.map((f, k) => k).filter((k) => duel.f[k].team === me.team && duel.f[k].hp > 0 && duel.f[k].mind?.squad === squad);
    const hurt = mates.some((k) => k !== i && ['stagger', 'taken'].includes(duel.f[k].state));
    const busy = new Set(mates.filter((k) => duel.f[k].state === 'attack'));
    holds = !mind.resting && want(squad, i, now, { priority: hurt || reeling, attacking: busy });
    // the squad's places, worked out once a step for all of it
    if (squad.placedAt !== now) {
      squad.placedAt = now;
      squad.placed = places(squad, tgt, mates.map((k) => ({ id: k, pos: duel.f[k].pos, form: duel.f[k].form, flank: duel.f[k].mind?.flank })), duel.bounds);
    }
    place = squad.placed.get(i)?.pos ?? null;
  }

  // where to stand
  let gx;
  let gz;
  if (mind.resting) {
    me.intent = 'recover';
    mind.counts.recover += dt;
    gx = tgt.pos[0] - ux * REST.back;
    gz = tgt.pos[1] - uz * REST.back;
    c.block = d < 3;
    if (squad) release(squad, i);
  } else if (mind.baitT > 0) {
    me.intent = 'bait';
    const stand = PACE.reach * tgt.form.reach * 0.7 + 0.2;
    gx = tgt.pos[0] - ux * stand;
    gz = tgt.pos[1] - uz * stand;
    c.block = false;
  } else if (place) {
    [gx, gz] = place;
  } else {
    const stand = holds ? strikePlace(me.form) : strikePlace(me.form) + 0.8;
    gx = tgt.pos[0] - ux * stand;
    gz = tgt.pos[1] - uz * stand;
  }
  const mx = gx - me.pos[0];
  const mz = gz - me.pos[1];
  const md = Math.hypot(mx, mz);
  if (md > 0.25) {
    c.wx = mx / md;
    c.wz = mz / md;
    c.run = md > 2.5;
  } else {
    c.wx = -uz * mind.strafe * 0.4;
    c.wz = ux * mind.strafe * 0.4;
  }
  if (mind.resting) return c;

  // a guard kept up, or not, a spell at a time, while the player could reach it
  if ((mind.guardT -= dt) <= 0) {
    mind.guardT = span(rng, ...GUARD_SPELL);
    mind.guarding = rng() < n.block * GUARD_SHARE;
  }
  if (mind.guarding && mind.baitT <= 0 && d <= PACE.reach * (tgt.form.reach ?? 1) + 0.4) c.block = true;

  // a finisher, earned, is taken
  if (holds && earned(me, tgt, d, (Math.sin(me.yaw) * (tgt.pos[0] - me.pos[0]) + Math.cos(me.yaw) * (tgt.pos[1] - me.pos[1])) / (d || 1), MOTION.touch * (me.form.reach ?? 1))) {
    c.finish = true;
    me.intent = 'finish';
    mind.counts.finish++;
    return c;
  }

  const inRange = d <= PACE.reach * me.form.reach;
  // the strike a feint drew the answer for, at once, on the same turn
  if (mind.follow) {
    mind.follow = false;
    if (inRange) {
      me.intent = 'press';
      c.block = false;
      strike(mind, duel, i, c, 'light');
      return c;
    }
  }
  const canStrike = squad ? holds && mayStrike(squad, i, now) : mind.cool <= 0;
  if (!canStrike || !inRange || mind.cool > 0 || (s.attacking && s.target === i)) {
    if (!me.intent || me.intent === 'answer') me.intent = 'wait';
    return c;
  }
  const pick = choose(mind, duel, i, tgt, s, L);
  me.intent = pick;
  mind.counts[pick]++;
  c.block = false;
  const w = parryWindow(s.form, s.parryK);
  switch (pick) {
    case 'punish':
      strike(mind, duel, i, c, reeling ? 'heavy' : 'light');
      break;
    case 'delay':
      strike(mind, duel, i, c, rng() < 0.7 ? 'light' : 'heavy', { delay: Math.min(0.45, Math.max(0.08, w - L.lead + 0.1)) });
      break;
    case 'track':
      // held past the dodge's untouchable time; the step in follows where it went
      strike(mind, duel, i, c, 'light', { delay: 0.32 });
      break;
    case 'feint':
      strike(mind, duel, i, c, 'light', { feint: true });
      break;
    case 'bait':
      mind.baitT = BAIT;
      mind.cool = BAIT * 0.5;
      break;
    case 'switch': {
      c.form = counterForm(mind, L, me);
      mind.formT = span(rng, 8, 12);
      break;
    }
    case 'force':
      c.push = true;
      mind.cool = 0.6;
      break;
    default: {
      const r = rng();
      strike(mind, duel, i, c, r < n.special ? 'special' : r < n.special + 0.22 ? 'heavy' : 'light');
    }
  }
  return c;
}

// the side a dodge went, by the dodger's own facing
function sideOf(f) {
  const [x, z] = f.dodgeDir ?? [0, 0];
  const right = Math.cos(f.yaw) * x - Math.sin(f.yaw) * z;
  return right > 0.4 ? 'dodgeR' : right < -0.4 ? 'dodgeL' : 'dodgeB';
}

function observe(mind, duel, i, ev) {
  const me = duel.f[i];
  const t = me.target >= 0 ? duel.f[me.target] : null;
  if (!t || !mind.n.read) return;
  const j = me.target;
  for (const e of ev) {
    if (e.by === j && e.type === 'strike' && (e.kind === 'light' || e.kind === 'heavy' || e.kind === 'special')) noteStrike(mind.read, e.kind, duel.time);
    if (e.by === j && (e.type === 'push' || e.type === 'force')) noteStrike(mind.read, 'force', duel.time);
    if (mind.answered) continue;
    const lead = t.time - t.blockT;
    if (e.type === 'parry' && e.by === j && e.to === i) noteAnswer(mind.read, 'parry', lead);
    else if (e.type === 'block' && e.by === i && e.to === j) noteAnswer(mind.read, 'block', lead < 0.6 ? lead : undefined);
    else if (e.type === 'evade' && e.by === j && e.to === i) noteAnswer(mind.read, sideOf(t));
    else if (e.type === 'hit' && e.by === i && e.to === j) noteAnswer(mind.read, 'none');
    else if (e.type === 'whiff' && e.by === i && t.dodgeEndT > duel.time - 0.6) noteAnswer(mind.read, sideOf(t));
    else continue;
    mind.answered = true;
  }
}

export const formName = (k) => FORMS[k]?.name ?? null;
