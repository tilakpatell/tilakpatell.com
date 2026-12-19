// The bridge hologram’s tactical plot: the player’s choice of a unit and their orders, carried out on the
// one battle (./battle.js) and the one ship (lib/capital/flown.js, through the tour’s watch). Pure, no
// three.js and no React. The plot keeps what was chosen and asked; the battle keeps every ship, bolt and
// hit, and the fight (./fight.js) keeps the engagement’s end: the plot reads that end, never calls one, and
// never drains the fight’s events (the view that draws takes them and hands them in).
//
//   createRtsState({ wave = 1, wings = DEFAULT_WINGS }) → rts   wings: the launch table (#3477’s WINGS: an id
//     and the kind its craft carry), handed in and never copied into a table of the plot’s own
//   selectUnit(rts, { type: 'foe' | 'wing' | 'flagship', id } | null) → { ok, why }   why: 'type', 'target', 'wing'
//   issueOrder(rts, order, ctx) → { ok, why }   ctx: { battle, attack(id), launch(id) }; the answer kept as rts.last
//     { type: 'focus', foeId, subsystem = 'hull' }   the batteries laid on a ship, or on her guns (why: 'target',
//       'size' (a fighter: point defence’s, not the batteries’), 'subsystem', 'parts' (nothing of hers to lay on))
//     { type: 'wing-attack', wingId, targetId } | { type: 'wing-move', wingId, at: [x, y, z] (the ship’s frame,
//       brought inside WAYPOINT.far) } | { type: 'wing-escort', wingId }   (why: 'wing', 'undeployed', 'target', 'at')
//     { type: 'power', mode } (POWER_MODES) | { type: 'maneuver', mode } (MANEUVERS)   (why: 'mode')
//     { type: 'ability', id }   handed to the rule that owns it (ctx.attack: attackRules.js’s readyAttack; ctx.launch:
//       #3477’s orderWingLaunch), its answer kept as rts.abilities.last; with no rule handed in, queued once for the
//       scene (why: 'unknown', 'queued', or the owning rule’s own)
//     Every order is refused once the engagement is lost (why: 'lost').
//   pickMeans(rts, pick) → { unit } | { order } | null   one press on the plot (pick: the overlay’s { kind: 'foe' |
//     'wing' | 'flagship' | 'grid', id, shipAt }): a choice, or the chosen unit’s order
//   actionMeans(rts, id, { battle, ship, shipPose }) → { unit } | { order } | null   the same without a pointer, for
//     a key, a button or a touch: RTS_ACTIONS’ ids, on the helm’s own target
//   stepRts(rts, { battle, ship, shipPose, dt, events }) → { events, orders }
//     ship: the tour’s watch (her state and her pose read from it) or her state alone (shipPose then, else the
//     origin); events: the fight’s, as drained by the view. Counts what the battle destroyed ({ type: 'kill', id,
//     kind, small, points }), reads her end ({ type: 'wave-clear', wave, bonus } once a win, { type: 'defeat', why }),
//     carries the wings’ orders out (./rtsWings.js), and a few times a second gives the orders she is to be given
//     (./rtsHelm.js): the caller hands each to watch.give
//   rts.status: 'active', or her end as the fight said it ('victory' for `won`, 'defeat' for `lost`, 'broken-off')
//   nextWave(rts, pose, opts) → spawnNextWave’s plan once a wave is won (the wave counted on), else null: a new
//     engagement on the same ship, made with createFight and armed through fight.arm(plan.side, plan.opts)
//   takeAbilities(rts) → [{ id, kind }]   the queued abilities, taken once; abilityResult(rts, id, { ok, why })
//
// Wave 2 hooks (what nothing applies yet, so the HUD is not told it): the reactor’s routing (rts.power,
// POWER_MODES) is read by lib/capital/orders.js’s stepShip for speed and turn, by ./gunnery.js’s shipFire for the
// fire rate and lib/capital/attacks.js for the heavy recharge; the manoeuvre’s accuracy (MANEUVERS[mode].accuracy)
// by ./damageRules.js’s enemyFire. A friend held by the plot carries `plot` (its role put by): the one field Wave 2
// moves into stepBattle. A foe’s shield generator and drive are parts battle.js does not have yet.

import { foeById } from './battle';
import { THINK } from './officer';
import { shipOrders, subsystemsOn } from './rtsHelm';
import { ABILITIES, DEFAULT_WINGS, MANEUVER_ORDER, MANEUVERS, POWER_MODES, SCORE, SUBSYSTEMS, WAYPOINT } from './rtsTables';
import { spawnNextWave } from './rtsWaves';
import { flankAt, noteLaunch, releaseWings, stepWings, wingsOf } from './rtsWings';

export * from './rtsTables';
export { courseFor, subsystemsOn } from './rtsHelm';
export { rtsHudSnapshot } from './rtsHud';
export { layLine, spawnNextWave, waveOf, WAVES } from './rtsWaves';
export { wingOf, wingsOf } from './rtsWings';

const ORIGIN = Object.freeze({ at: Object.freeze([0, 0, 0]), yaw: 0, pitch: 0 });
const ok = { ok: true, why: null };
const no = (why) => ({ ok: false, why });
const FLAGSHIP = Object.freeze({ type: 'flagship', id: 'flagship' });

export function createRtsState({ wave = 1, wings = DEFAULT_WINGS } = {}) {
  return {
    wave,
    status: 'active',
    elapsed: 0,
    score: 0,
    kills: { fighters: 0, capitals: 0 },
    selected: null,
    focus: null,
    power: 'balanced',
    maneuver: 'hold',
    table: wings,
    wings: Object.fromEntries(Object.keys(wings).map((id) => [id, null])),
    launched: {},
    abilities: { queue: [], last: null },
    last: null,
    think: 0,
    sync: { focus: '', ship: null },
    counted: new WeakSet(),
  };
}

export function selectUnit(rts, unit) {
  if (!unit) {
    rts.selected = null;
    return ok;
  }
  if (unit.type === 'flagship') rts.selected = { ...FLAGSHIP };
  else if (unit.type === 'wing') {
    if (!(unit.id in rts.wings)) return no('wing');
    rts.selected = { type: 'wing', id: unit.id };
  } else if (unit.type === 'foe') {
    if (unit.id == null) return no('target');
    rts.selected = { type: 'foe', id: unit.id };
  } else return no('type');
  return ok;
}

function focus(rts, { foeId, subsystem = 'hull' }, battle) {
  if (foeId == null) {
    rts.focus = null;
    return ok;
  }
  if (!(subsystem in SUBSYSTEMS)) return no('subsystem');
  if (!SUBSYSTEMS[subsystem].lays) return no('parts');
  const foe = battle ? foeById(battle, foeId) : null;
  if (!foe || foe.hull <= 0) return no('target');
  if (foe.small) return no('size');
  if (!subsystemsOn(foe).includes(subsystem)) return no('parts');
  rts.focus = { foeId, subsystem };
  rts.think = 0;
  return ok;
}

function wingOrder(rts, o, battle) {
  if (!(o.wingId in rts.wings)) return no('wing');
  if (!wingsOf(rts, battle)[o.wingId].length) return no('undeployed');
  if (o.type === 'wing-attack') {
    const foe = battle ? foeById(battle, o.targetId) : null;
    if (!foe || foe.hull <= 0) return no('target');
    rts.wings[o.wingId] = { type: 'attack', targetId: o.targetId };
  } else if (o.type === 'wing-move') {
    if (!Array.isArray(o.at) || o.at.length !== 3 || !o.at.every(Number.isFinite)) return no('at');
    const n = Math.hypot(o.at[0], o.at[1], o.at[2]);
    const at = n > WAYPOINT.far ? o.at.map((v) => (v / n) * WAYPOINT.far) : [...o.at];
    rts.wings[o.wingId] = { type: 'move', at, arrived: false, ...(o.flank != null ? { flank: o.flank } : {}) };
  } else rts.wings[o.wingId] = { type: 'escort' };
  return ok;
}

function ability(rts, id, ctx) {
  const kind = ABILITIES[id];
  if (!kind) return no('unknown');
  const rule = ctx?.[kind];
  if (typeof rule === 'function') {
    const r = rule(id);
    abilityResult(rts, id, r);
    return { ok: !!r?.ok, why: r?.ok ? null : r?.why ?? 'refused' };
  }
  if (rts.abilities.queue.some((a) => a.id === id)) return no('queued');
  rts.abilities.queue.push({ id, kind });
  return ok;
}

function apply(rts, o, ctx) {
  if (!o || typeof o !== 'object') return no('type');
  const known = ['focus', 'wing-attack', 'wing-move', 'wing-escort', 'power', 'maneuver', 'ability'];
  if (!known.includes(o.type)) return no('type');
  if (rts.status === 'defeat') return no('lost');
  const battle = ctx?.battle ?? null;
  switch (o.type) {
    case 'focus':
      return focus(rts, o, battle);
    case 'power':
      if (!(o.mode in POWER_MODES)) return no('mode');
      rts.power = o.mode;
      return ok;
    case 'maneuver':
      if (!(o.mode in MANEUVERS)) return no('mode');
      rts.maneuver = o.mode;
      rts.think = 0;
      return ok;
    case 'ability':
      return ability(rts, o.id, ctx);
    default:
      return wingOrder(rts, o, battle);
  }
}

export function issueOrder(rts, order, ctx = {}) {
  const r = apply(rts, order, ctx);
  rts.last = { type: order?.type ?? null, ok: r.ok, why: r.why };
  return r;
}

export function takeAbilities(rts) {
  const out = rts.abilities.queue;
  rts.abilities.queue = [];
  return out;
}

export function abilityResult(rts, id, r) {
  rts.abilities.last = { id, ok: !!r?.ok, why: r?.ok ? null : r?.why ?? 'refused' };
}

export function pickMeans(rts, pick) {
  if (!pick) return null;
  const sel = rts.selected;
  const unit = (type, id) => ({ unit: type === 'flagship' ? { ...FLAGSHIP } : { type, id } });
  if (sel?.type === 'wing') {
    if (pick.kind === 'foe') return { order: { type: 'wing-attack', wingId: sel.id, targetId: pick.id } };
    if (pick.kind === 'grid') return { order: { type: 'wing-move', wingId: sel.id, at: [...pick.shipAt] } };
    if (pick.kind === 'flagship') return { order: { type: 'wing-escort', wingId: sel.id } };
    return unit('wing', pick.id);
  }
  if (pick.kind === 'grid') return { unit: null };
  // (the flagship chosen, or the ship pressed a second time: her batteries laid on her)
  if (pick.kind === 'foe' && (sel?.type === 'flagship' || (sel?.type === 'foe' && sel.id === pick.id))) return { order: { type: 'focus', foeId: pick.id, subsystem: 'hull' } };
  return unit(pick.kind, pick.id);
}

const stateOf = (ship) => (typeof ship?.ship === 'function' ? ship.ship() : ship) ?? null;
const poseOf = (ship, shipPose) => shipPose ?? (typeof ship?.ship === 'function' ? ship.pose : null) ?? ORIGIN;
const after = (list, now, step) => list[(((list.indexOf(now) + step) % list.length) + list.length) % list.length];

// the units in turn: the flagship, then each wing that has craft out
function units(rts, battle) {
  const out = wingsOf(rts, battle);
  return [{ ...FLAGSHIP }, ...Object.keys(rts.wings).filter((id) => out[id].length).map((id) => ({ type: 'wing', id }))];
}

export function actionMeans(rts, id, { battle = null, ship = null, shipPose = null } = {}) {
  const sel = rts.selected;
  const wing = sel?.type === 'wing' ? sel.id : null;
  const target = stateOf(ship)?.target ?? null;
  switch (id) {
    case 'unitNext':
    case 'unitLast': {
      const list = units(rts, battle);
      const at = list.findIndex((u) => sel && u.type === sel.type && u.id === sel.id);
      const step = id === 'unitNext' ? 1 : -1;
      return { unit: list[at < 0 ? (step > 0 ? 0 : list.length - 1) : (((at + step) % list.length) + list.length) % list.length] };
    }
    case 'order':
      if (target == null) return null;
      return { order: wing ? { type: 'wing-attack', wingId: wing, targetId: target } : { type: 'focus', foeId: target, subsystem: 'hull' } };
    case 'recall':
      return wing ? { order: { type: 'wing-escort', wingId: wing } } : null;
    case 'flank': {
      const foe = battle && target != null ? foeById(battle, target) : null;
      if (!wing || !foe) return null;
      const now = rts.wings[wing];
      const n = now?.type === 'move' && now.flank != null ? now.flank + 1 : 0;
      return { order: { type: 'wing-move', wingId: wing, at: flankAt(poseOf(ship, shipPose), foe.at, n), flank: n } };
    }
    case 'maneuver':
      return { order: { type: 'maneuver', mode: after(MANEUVER_ORDER, rts.maneuver, 1) } };
    case 'subsystem': {
      const foe = rts.focus && battle ? foeById(battle, rts.focus.foeId) : null;
      if (!foe) return null;
      return { order: { type: 'focus', foeId: foe.id, subsystem: after(subsystemsOn(foe), rts.focus.subsystem, 1) } };
    }
    default:
      return null;
  }
}

function count(rts, foe, out) {
  if (!foe || typeof foe !== 'object' || rts.counted.has(foe)) return;
  rts.counted.add(foe);
  const small = !!foe.small;
  const points = small ? SCORE.fighter : Math.round((foe.metres ?? foe.radius * 3) * SCORE.metre);
  rts.kills[small ? 'fighters' : 'capitals'] += 1;
  rts.score += points;
  out.push({ type: 'kill', id: foe.id, kind: foe.kind, small, points });
}

// her end as the fight said it: read once, at the step it first shows
function readEnd(rts, end, battle, out) {
  if (!end) {
    if (rts.status !== 'active') rts.status = 'active';
    return;
  }
  if (rts.status !== 'active') return;
  if (end.how === 'won') {
    rts.status = 'victory';
    rts.score += SCORE.wave;
    out.push({ type: 'wave-clear', wave: rts.wave, bonus: SCORE.wave });
  } else if (end.how === 'lost') {
    rts.status = 'defeat';
    releaseWings(rts, battle);
    out.push({ type: 'defeat', why: end.why ?? null });
  } else rts.status = end.how ?? 'ended';
}

export function stepRts(rts, { battle, ship = null, shipPose = null, dt = 0, events = [] } = {}) {
  const out = { events: [], orders: [] };
  const t = Math.max(0, dt);
  for (const e of events ?? []) {
    if (e?.type === 'launch') noteLaunch(rts, e);
    else if (e?.type === 'kill') count(rts, e.foe, out.events);
  }
  const state = stateOf(ship);
  readEnd(rts, state?.end ?? null, battle, out.events);
  if (rts.status !== 'active') return out;
  rts.elapsed += t;
  const foes = battle?.foes ?? [];
  if (rts.selected?.type === 'foe' && !foes.some((f) => f.id === rts.selected.id && f.hull > 0)) rts.selected = null;
  if (rts.focus && !foes.some((f) => f.id === rts.focus.foeId && f.hull > 0)) {
    rts.focus = null;
    rts.sync.focus = '';
  }
  const pose = poseOf(ship, shipPose);
  if (battle) out.events.push(...stepWings(rts, battle, pose, t));
  if (state) {
    rts.think -= t;
    if (rts.think <= 0) {
      rts.think = THINK;
      out.orders = shipOrders(rts, battle ?? { foes: [] }, state, pose);
    }
  }
  return out;
}

export function nextWave(rts, pose, opts) {
  if (rts.status !== 'victory') return null;
  rts.wave += 1;
  return spawnNextWave(rts.wave, pose, opts);
}
