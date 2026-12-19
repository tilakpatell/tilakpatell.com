// Pure rules for launching Imperial squadrons and personal craft from the Star Destroyer’s
// ventral hangar bay (../shipPlan.js’s launchPath and ./sortieRules.js’s MOUTH). Pure, no three.js.

import { HULLS } from '../../../data/hulls';
import { effectsOf } from '../../../lib/capital/systems';
import { BAY, launchPath } from '../shipPlan';
import { addFriend, foeById } from './battle';
import { MOUTH } from './sortieRules';
import { fromShip, turnFromShip } from './space';

// Seconds between consecutive fighters clearing the ventral bay mouth in a staggered wing launch.
export const LAUNCH_STAGGER = 0.45;

// Autonomous Imperial wings launchable from the Bridge Hologram, Flight Control or Hangar Bay.
export const WINGS = Object.freeze({
  fighters: Object.freeze({
    id: 'fighters',
    label: 'TIE Fighter squadron',
    short: 'TIE Squadron',
    kind: 'tie',
    role: 'escort',
    count: 6,
    cooldown: 35,
    squadronIndex: 0,
    speed: HULLS.tie.cruise,
    range: 900,
    every: 0.42,
    damage: 4,
    metres: HULLS.tie.metres,
  }),
  interceptors: Object.freeze({
    id: 'interceptors',
    label: 'TIE Interceptor wing',
    short: 'Interceptors',
    kind: 'interceptor',
    role: 'intercept',
    count: 4,
    cooldown: 45,
    squadronIndex: 1,
    speed: HULLS.interceptor.cruise,
    range: 750,
    every: 0.28,
    damage: 5,
    metres: HULLS.interceptor.metres,
  }),
  bombers: Object.freeze({
    id: 'bombers',
    label: 'TIE Bomber flight',
    short: 'TIE Bombers',
    kind: 'tiebomber',
    role: 'strike',
    count: 3,
    cooldown: 55,
    squadronIndex: 2,
    speed: HULLS.tiebomber.cruise,
    range: 1150,
    every: 1.35,
    damage: 18,
    metres: HULLS.tiebomber.metres,
  }),
});

export const WING_ORDER = Object.freeze(['fighters', 'interceptors', 'bombers']);

// Personal craft the commander can launch and fly directly out of the Star Destroyer’s ventral bay.
export const PERSONAL_CRAFT = Object.freeze({
  tieadvanced: Object.freeze({
    id: 'tieadvanced',
    label: 'TIE Advanced',
    short: 'TIE Advanced',
    hull: 'tieadvanced',
    snap: 5,
    least: 25,
    pitchMax: 1.5,
    canFire: true,
    fireEvery: 0.22,
  }),
  tie: Object.freeze({
    id: 'tie',
    label: 'TIE/ln Fighter',
    short: 'TIE/ln',
    hull: 'tie',
    snap: 5.4,
    least: 24,
    pitchMax: 1.5,
    canFire: true,
    fireEvery: 0.2,
  }),
  interceptor: Object.freeze({
    id: 'interceptor',
    label: 'TIE Interceptor',
    short: 'TIE Interceptor',
    hull: 'interceptor',
    snap: 6.2,
    least: 28,
    pitchMax: 1.5,
    canFire: true,
    fireEvery: 0.18,
  }),
  shuttle: Object.freeze({
    id: 'shuttle',
    label: 'Lambda Shuttle',
    short: 'Lambda Shuttle',
    hull: 'shuttle',
    snap: 2.8,
    least: 18,
    pitchMax: 1.2,
    canFire: true,
    fireEvery: 0.4,
  }),
});

export const PERSONAL_ORDER = Object.freeze(['tieadvanced', 'tie', 'interceptor', 'shuttle']);

// Flight and size specification for any selectable personal launch craft (true metres from HULLS).
export function craftSpec(kind = 'tieadvanced') {
  const row = PERSONAL_CRAFT[kind] ?? PERSONAL_CRAFT.tieadvanced;
  const h = HULLS[row.hull];
  return Object.freeze({
    id: row.id,
    label: row.label,
    short: row.short,
    length: h.metres,
    cruise: h.cruise,
    boost: h.boost,
    accel: h.accel,
    brake: h.brake,
    turn: h.turn * 0.5,
    snap: row.snap,
    least: row.least,
    pitchMax: row.pitchMax,
    canFire: row.canFire,
    fireEvery: row.fireEvery,
  });
}

// Berth ids assigned to a wing from shipPlan.js’s 24-berth bay plan (excluding the player’s berth).
export function berthsForWing(wingId) {
  const w = WINGS[wingId];
  if (!w) return [];
  const pool = BAY.berths.filter((b) => b.squadron === w.squadronIndex && b.id !== BAY.player);
  return pool.slice(0, w.count).map((b) => b.id);
}

// Pick the best initial target in the current battle for a launched wing’s role.
export function pickTargetForRole(battle, shipTarget, role) {
  const foes = battle.foes.filter((f) => f.hull > 0);
  if (!foes.length) return null;
  if (role === 'intercept') {
    const fighter = foes.find((f) => f.small);
    if (fighter) return fighter.id;
  }
  if (shipTarget && foeById(battle, shipTarget)?.hull > 0) return shipTarget;
  if (role === 'strike') {
    const capital = foes.find((f) => !f.small);
    if (capital) return capital.id;
  }
  return foes[0].id;
}

export function createLaunchDeck(initialCraft = 'tieadvanced') {
  return {
    selectedCraft: PERSONAL_CRAFT[initialCraft] ? initialCraft : 'tieadvanced',
    readyAt: Object.fromEntries(WING_ORDER.map((id) => [id, 0])),
    queue: [],
    launched: 0,
    seq: 0,
  };
}

export function selectCraft(deck, craftId) {
  if (!PERSONAL_CRAFT[craftId]) return false;
  deck.selectedCraft = craftId;
  return true;
}

export function canLaunchWing(deck, watch, fight, wingId) {
  const wing = WINGS[wingId];
  if (!wing) return { ok: false, why: 'unknown' };
  const ship = watch.ship();
  if (ship.end || fight.end) return { ok: false, why: 'ended' };
  if (!effectsOf(ship.systems).launches) return { ok: false, why: 'hangar' };
  if (watch.now < (deck.readyAt[wingId] ?? 0)) return { ok: false, why: 'cooldown' };
  return { ok: true, why: null };
}

function spawnFromBay(deck, watch, fight, item) {
  const wing = WINGS[item.wingId];
  // Follow the berth’s ventral launch path out through MOUTH so fighters emerge under the keel.
  const path = item.berthId ? launchPath(item.berthId, MOUTH) : null;
  const mouthLocal = path ? path[3] : MOUTH.at;
  const spread = (item.slot - (wing.count - 1) / 2) * 26;
  const drop = 36 + (item.slot % 2) * 18;
  const localPos = [mouthLocal[0] + spread, mouthLocal[1] - drop, mouthLocal[2] - item.slot * 12];
  const worldAt = fromShip(watch.pose, localPos);
  const exitVel = turnFromShip(watch.pose, [MOUTH.axis[0] * 60, MOUTH.axis[1] * 110, -140]);
  const target = pickTargetForRole(fight.battle, watch.ship().target, wing.role);
  const id = `${wing.kind}-${++deck.seq}`;
  const friend = addFriend(fight.battle, {
    id,
    kind: wing.kind,
    at: worldAt,
    target,
    role: wing.role,
    wing: wing.id,
    speed: wing.speed,
    range: wing.range,
    every: wing.every,
    damage: wing.damage,
    metres: wing.metres,
    home: () => watch.pose.at,
  });
  friend.velocity = exitVel;
  deck.launched++;
  return friend;
}

// Queue a full Imperial wing to launch out of the ventral bay; the lead craft clears immediately
// and the rest follow at LAUNCH_STAGGER intervals.
export function orderWingLaunch(deck, watch, fight, wingId) {
  const check = canLaunchWing(deck, watch, fight, wingId);
  if (!check.ok) return { ok: false, why: check.why, count: 0 };
  const wing = WINGS[wingId];
  const berths = berthsForWing(wingId);
  deck.readyAt[wingId] = watch.now + wing.cooldown;
  const now = watch.now;
  // Spawn the lead craft right away so the bridge hologram and outside view react immediately.
  spawnFromBay(deck, watch, fight, { wingId, slot: 0, berthId: berths[0] ?? null });
  for (let i = 1; i < wing.count; i++) {
    deck.queue.push({
      wingId,
      slot: i,
      berthId: berths[i] ?? null,
      due: now + i * LAUNCH_STAGGER,
    });
  }
  return { ok: true, why: null, count: wing.count, wing };
}

// Step the staggered launch queue once a frame; drops queued launches if the hangar goes offline.
export function stepLaunchDeck(deck, watch, fight) {
  if (!deck.queue.length) return 0;
  const ship = watch.ship();
  if (ship.end || fight.end || !effectsOf(ship.systems).launches) {
    deck.queue.length = 0;
    return 0;
  }
  let spawned = 0;
  const rest = [];
  for (const item of deck.queue) {
    if (watch.now >= item.due) {
      spawnFromBay(deck, watch, fight, item);
      spawned++;
    } else rest.push(item);
  }
  deck.queue = rest;
  return spawned;
}

// Read-only summary for the HUD launch strip (Bridge Hologram, Flight Control and Hangar).
export function launchSummary(deck, watch, fight) {
  const ship = watch.ship();
  const hangarOk = Boolean(effectsOf(ship.systems).launches) && !ship.end && !fight.end;
  const wings = WING_ORDER.map((id) => {
    const w = WINGS[id];
    const wait = Math.max(0, Math.ceil((deck.readyAt[id] ?? 0) - watch.now));
    const active = fight.battle.friends.filter((f) => f.wing === id || (!f.wing && id === 'fighters' && f.kind === 'tie')).length;
    const queued = deck.queue.filter((q) => q.wingId === id).length;
    return {
      id,
      label: w.label,
      short: w.short,
      count: w.count,
      active,
      queued,
      wait,
      ready: hangarOk && wait === 0,
    };
  });
  const totalActive = fight.battle.friends.length + (watch.fighter ? 1 : 0);
  return {
    hangarOk,
    bayPhase: ship.bay?.phase ?? 'docked',
    bayReady: ship.bay?.ready ?? 0,
    selectedCraft: deck.selectedCraft,
    craftLabel: PERSONAL_CRAFT[deck.selectedCraft]?.label ?? 'TIE Advanced',
    personalCraft: PERSONAL_ORDER.map((id) => ({ id, label: PERSONAL_CRAFT[id].label, short: PERSONAL_CRAFT[id].short, metres: HULLS[PERSONAL_CRAFT[id].hull].metres })),
    wings,
    totalActive,
    queuedTotal: deck.queue.length,
  };
}
