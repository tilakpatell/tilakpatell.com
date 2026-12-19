// The fighter outside as a weapon: what the flown craft carries, how it fights, what it has taken and
// what it has brought down. Pure, no three.js; metres, seconds and radians in space (./space.js's
// frame). Stepped once a frame beside the fight. There is one battle (./battle.js's), and this file
// never writes to it but to fire: its lasers leave through battle.js's spawnBolt (kind `fighter`, by
// `ship`, so the battle strikes them, draws them and puts them on the hologram), each returned bolt
// given its `damage` and `shooter: 'flown'`; what they hit and kill is read back from the fight's own
// events, handed in (`events`), never by a second fight.drain() (the drawing view is its one consumer).
// What it keeps is its own: which gun, the rate of fire, the aim, the weapon and view in hand, the
// target, the torpedo lock and the craft's hull and shields. The flight is ./sortieRules.js's fighter
// ({ at, yaw, pitch, bank, speed, yawRate, pitchRate }); how each craft flies is #3477's craftSpec.
//
// The numbers are the battle's own, as ratios (SCALE): a fighter's guns are a few of a friend fighter's
// (FRIEND: BOLTS.fighter's 3 every 0.4 s, 7.5 a second), a torpedo two heavy turbolaser bolts (BOLTS.heavy,
// 40) and stopped by shields as a heavy bolt is, and the craft's hull and shields so many fighter-bolt
// hits; the foes' fire on it lands only as the shared hit budget allows (src/lib/npc/pressure.js).
//
// Wave 2 (not this file): battle.js's stepBattle copies a bolt's `shooter` onto the `hit` and `kill` it
// raises (one line, and the field in lib/capital/events.js's rows, with a test); BOLTS gains a `torpedo`
// row and stepBattle a fuse-and-splash rule, so a torpedo leaves through spawnBolt too and a ship it kills
// breaks up as any other; fight.js lends a list of listeners for its events (in place of a second drain),
// and the page hands what it hears here. Until then a hit and a kill carry no `shooter`, so nothing is
// counted, and a torpedo's burst is returned as an event (`torpedo-burst`) and applied by nobody.
//
//   SCALE: the ratios, ONE table: { guns: { [kind]: × FIGHTER_DPS }, torpedo: × BOLTS.heavy.damage,
//     hull: { [kind]: fighter-bolt hits }, shields: { [kind]: fighter-bolt hits } }
//   FIGHTER_DPS: a friend fighter's damage a second (battle.js's BOLTS.fighter.damage / FRIEND.every)
//   ARMS: { tie, interceptor, tieadvanced } → { name, hull, shields, shieldRegen, shieldDelay,
//     laser: { damage, every, linked, speed, guns }, torpedo | null }   the kinds and names are
//     ../hangarCraft.js's CRAFT, the one table of the craft (#3477's ids: tie, interceptor, tieadvanced)
//   createSortieCombat(kind, { level = 'normal', hand = 'mouse' }) → combat
//     level: pressure.js's LEVELS row; hand: targeting.js's aimHand ('mouse' | 'pad' | 'touch')
//   stepSortieCombat(combat, { fighter, battle, input, dt, shipPose, tractorWorks, events }) → [event]
//     input (all optional): fire (held), boost (held), cycleWeapon, cycleTarget, toggleView (each true
//     on the frame its key went down); shipPose: the flown ship's pose, for the tractor's cue;
//     tractorWorks: whether the ship's tractor system is working; events: the fight's events this
//     frame (each a `hit` or `kill` with `shooter: 'flown'` is the craft's: counted once a foe)
//     returned: { type: 'torpedo-away' | 'torpedo-burst' | 'torpedo-spent', shooter: 'flown', by: 'flown',
//       at, to }; a burst also { foe, damage, against: 'hull', fuse, splash, share }: not applied
//   takeFire(combat, { by, damage }) → { landed, shield, dead }   a foe's bolt that met the craft
//     (damageRules.js's `fighter-hit`): it lands only when the shooter holds the hit budget's token and
//     its wait is over (pressure.js's shot, with the craft's flying as `you`)
//   damageCraft(combat, amount) → { shield, dead }   shields first, then the hull; shields wait
//     shieldDelay seconds after a hit before they come back at shieldRegen a second
//   cycleWeapon(combat), toggleView(combat) ('chase' ↔ 'cockpit')
//   pickBestTarget(fighter, foes) → foe | null   the nearest foe, nearer for lying near the nose
//   cycleTarget(combat, fighter, battle) → id | null   the next foe out, nearest first, round again
//   leadPosition(shooterPos, boltSpeed, targetPos, targetVel, shooterVel = [0, 0, 0]) → [x, y, z] | null
//     lib/capital/bolts.js's solve: where a bolt fired now meets a target holding its course
//   stepLockOn(combat, fighter, battle, dt) → lock   ordnance.js's missile lock on the target
//   fireTorpedo(combat, fighter) → torpedo | null   only on a full lock, with one left
//   stepTorpedoes(combat, battle, dt, events = []) → events   homing (guns.js's steer), the proximity fuse
//   burstOn(foe, damage) → { shields, hull, through }   what a burst leaves a foe, by the battle's rule
//     for a bolt against hull (shields take it first): read, the foe untouched
//   canTractorRecover(fighter, shipPose, tractorWorks, maxDist = 900) → bool   the tractor working and
//     the bay's mouth within its reach: it gates the `land` order only, beside the bay's own landingOk,
//     and never stands in for either
//   sortieHudSnapshot(combat, fighter, battle) → the HUD's reading, nothing changed: the lead is a point
//     in space, for the view to project with its own camera (src/runtime/hud/fight/meter.js's leadRingOf)
//
// Where the flight core's rules fit, they are used: targeting.js's assist and helpCone bend a shot onto
// the lead (the cone the target's own size, by the hand that aims); ordnance.js's lock acquires, holds
// through its grace and breaks. Where they do not: ordnance.js gates its lock at AIM.range, which is in
// the map's units, so the range is gated here in metres and the lock handed a distance of nought.

import { lead } from '../../../lib/capital/bolts';
import { steer } from '../../../lib/combat/flight/guns';
import { createMissileLock, homingId, stepMissileLock } from '../../../lib/combat/flight/ordnance';
import { assist, helpCone } from '../../../lib/combat/flight/targeting';
import { createPressure } from '../../../lib/npc/pressure';
import { CRAFT } from '../hangarCraft';
import { BOLTS, FRIEND, spawnBolt } from './battle';
import { SCORE } from './rtsTables';
import { MOUTH, velocityOfFighter } from './sortieRules';
import { forwardOf, fromShip } from './space';

export { SCORE };

export const FIGHTER_DPS = BOLTS.fighter.damage / FRIEND.every;

export const SCALE = Object.freeze({
  guns: Object.freeze({ tie: 2, interceptor: 2.5, tieadvanced: 3 }),
  torpedo: 2,
  hull: Object.freeze({ tie: 8, interceptor: 8, tieadvanced: 10 }),
  shields: Object.freeze({ tie: 0, interceptor: 0, tieadvanced: 8 }),
});

// Each craft's guns, in its own frame (+x right, +y up, −z the nose), fired one at a time in turn: a
// fighter's bolt each (BOLTS.fighter.damage), as fast as its share of FIGHTER_DPS asks.
const GUNS = Object.freeze({
  tie: Object.freeze([[-0.6, -0.9, -1.4], [0.6, -0.9, -1.4]]),
  // four guns at the dagger tips, upper pair then lower
  interceptor: Object.freeze([[-3.2, 0.9, -3], [3.2, 0.9, -3], [-3.2, -0.9, -3], [3.2, -0.9, -3]]),
  tieadvanced: Object.freeze([[-0.45, -0.8, -1.6], [0.45, -0.8, -1.6]]),
});

// the Advanced's eight torpedoes: a lock in 1.4 s, a 2.2 rad/s turn, a fuse 25 m off and a splash of 90 m
// at half the warhead, falling to nothing at its edge (the burst event carries them for battle.js's rule)
const TORPEDO = Object.freeze({ count: 8, lock: 1.4, turn: 2.2, speed: 760, reload: 0.9, range: 3000, fuse: 25, splash: 90, share: 0.5, life: 9, tube: Object.freeze([0, -1, -2]) });

const armsOf = (kind) => {
  const hit = BOLTS.fighter.damage;
  const shields = SCALE.shields[kind] * hit;
  return Object.freeze({
    name: CRAFT[kind].name,
    hull: SCALE.hull[kind] * hit,
    shields,
    // (shields back at a hit's worth every two seconds, after 3.5 s unhit: under the hit budget's pace, never)
    shieldRegen: shields > 0 ? hit / 2 : 0,
    shieldDelay: shields > 0 ? 3.5 : Infinity,
    laser: Object.freeze({ damage: hit, linked: 1, every: hit / (SCALE.guns[kind] * FIGHTER_DPS), speed: BOLTS.fighter.speed, guns: GUNS[kind] }),
    torpedo: kind === 'tieadvanced' ? Object.freeze({ ...TORPEDO, damage: SCALE.torpedo * BOLTS.heavy.damage }) : null,
  });
};
export const ARMS = Object.freeze(Object.fromEntries(Object.keys(CRAFT).map((kind) => [kind, armsOf(kind)])));

const MAX_SHOTS = 8; // a step's most shots, however long the step
// how the craft is flown, for the hit budget: under STRAIGHT rad/s of turn it is flying straight, over JINK jinking
const STRAIGHT = 0.05;
const JINK = 0.8;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const alive = (f) => f && f.hull > 0;
const idOf = (foe) => (foe && typeof foe === 'object' ? foe.id : foe) ?? null;

export function createSortieCombat(kind = 'tieadvanced', { level = 'normal', hand = 'mouse' } = {}) {
  const spec = ARMS[kind];
  if (!spec) throw new Error(`sortieCombat.js has no craft “${kind}”`);
  return {
    kind, spec, hand,
    hull: spec.hull, shields: spec.shields, sinceHit: Infinity, dead: false,
    weapons: spec.torpedo ? ['lasers', 'torpedoes'] : ['lasers'], weapon: 'lasers',
    cooldown: 0, torpedoCooldown: 0, shot: 0,
    torpedoes: spec.torpedo?.count ?? 0,
    target: null, lock: createMissileLock(),
    torps: [],
    pressure: createPressure({ level }),
    you: { straightFor: 0, jinking: false, boosting: false },
    hits: 0, credited: new Set(),
    kills: { fighters: 0, capitals: 0, total: 0 }, score: 0,
    viewMode: 'chase', tractor: null, time: 0,
  };
}

export function damageCraft(c, amount) {
  if (c.dead || !(amount > 0)) return { shield: false, dead: c.dead };
  const shield = c.shields > 0;
  const through = Math.max(0, amount - c.shields);
  c.shields = Math.max(0, c.shields - amount);
  c.hull = Math.max(0, c.hull - through);
  c.sinceHit = 0;
  c.dead = c.hull <= 0;
  return { shield, dead: c.dead };
}

export function takeFire(c, { by = 'foe', damage = BOLTS.fighter.damage } = {}) {
  if (c.dead) return { landed: false, shield: false, dead: true };
  c.pressure.want(by, c.time);
  if (c.pressure.shot(by, c.time, c.you) !== 'hit') return { landed: false, shield: false, dead: false };
  return { landed: true, ...damageCraft(c, damage) };
}

export function cycleWeapon(c) {
  const i = c.weapons.indexOf(c.weapon);
  c.weapon = c.weapons[(i + 1) % c.weapons.length];
  if (c.weapon === 'torpedoes' && c.torpedoes <= 0) c.weapon = 'lasers';
  return c.weapon;
}

export function toggleView(c) {
  c.viewMode = c.viewMode === 'chase' ? 'cockpit' : 'chase';
  return c.viewMode;
}

// how far off the nose a point lies (its cosine) and how far away
function bearing(fighter, at) {
  const d = sub(at, fighter.at), n = len(d);
  return { cos: n > 1e-9 ? dot(d, forwardOf(fighter)) / n : 1, dist: n };
}

export function pickBestTarget(fighter, foes) {
  if (!fighter) return null;
  let best = null, score = Infinity;
  for (const f of foes ?? []) {
    if (!alive(f)) continue;
    const b = bearing(fighter, f.at);
    // a foe straight ahead counts at its distance, one abeam at four times it, one astern at seven
    const s = b.dist * (1 + 3 * (1 - b.cos));
    if (s < score) score = s, best = f;
  }
  return best;
}

export function cycleTarget(c, fighter, battle) {
  const live = (battle?.foes ?? []).filter(alive);
  if (!live.length || !fighter) {
    c.target = null;
    return null;
  }
  live.sort((a, b) => len(sub(a.at, fighter.at)) - len(sub(b.at, fighter.at)));
  const i = live.findIndex((f) => f.id === c.target);
  c.target = live[(i + 1) % live.length].id;
  return c.target;
}

const targetOf = (c, battle) => {
  const f = c.target == null ? null : (battle?.foes ?? []).find((x) => x.id === c.target);
  return alive(f) ? f : null;
};

export function leadPosition(shooterPos, boltSpeed, targetPos, targetVel = [0, 0, 0], shooterVel = [0, 0, 0]) {
  return lead(shooterPos, { at: targetPos, velocity: targetVel }, boltSpeed, { shooterVelocity: shooterVel })?.at ?? null;
}

const poseOf = (f) => ({ at: f.at, yaw: f.yaw, pitch: f.pitch });

// the way a gun fires: down the nose, bent onto the target's lead by targeting.js's assist, inside the
// cone its helpCone gives the hand that aims for a target that size at that distance
const help = { assist: 0, edge: 0, nudge: false, friction: false };
function aimOf(c, fighter, battle, muzzle) {
  const nose = forwardOf(fighter);
  const foe = targetOf(c, battle);
  if (!foe) return nose;
  const l = lead(muzzle, foe, c.spec.laser.speed, { shooterVelocity: velocityOfFighter(fighter) });
  if (!l) return nose;
  return assist(nose, l.aim, 1, helpCone(c.hand, foe.metres ?? foe.radius * 2, len(sub(foe.at, muzzle)), help));
}

function fireLasers(c, fighter, battle) {
  const { laser } = c.spec;
  const v = velocityOfFighter(fighter);
  const n = laser.guns.length;
  for (let k = 0; k < laser.linked; k++) {
    const gun = (c.shot * laser.linked + k) % n;
    const muzzle = fromShip(poseOf(fighter), laser.guns[gun]);
    const aim = aimOf(c, fighter, battle, muzzle);
    // the battle's own bolt: struck, drawn and shown as every other; attributed to the flown fighter
    const bolt = spawnBolt(battle, { kind: 'fighter', at: muzzle, velocity: aim.map((a, i) => a * laser.speed + v[i]), by: 'fighter' });
    bolt.damage = laser.damage;
    bolt.gun = gun;
  }
  c.shot++;
}

export function stepLockOn(c, fighter, battle, dt) {
  const spec = c.spec.torpedo;
  const foe = targetOf(c, battle);
  if (!spec || c.weapon !== 'torpedoes' || c.torpedoes <= 0 || !foe || !fighter) {
    stepMissileLock(c.lock, null, Math.max(0, dt));
    return c.lock;
  }
  const b = bearing(fighter, foe.at);
  // (out of the torpedo's reach counts as out of the cone: a lock held rides its grace, as off the nose)
  const off = b.dist <= spec.range ? Math.acos(Math.max(-1, Math.min(1, b.cos))) : Math.PI;
  stepMissileLock(c.lock, { id: foe.id, off, dist: 0, alive: true, need: spec.lock }, Math.max(0, dt));
  return c.lock;
}

export function fireTorpedo(c, fighter, battle = null) {
  const spec = c.spec.torpedo;
  const target = homingId(c.lock, c.target);
  if (!spec || !fighter || c.dead || target == null || c.torpedoes <= 0 || c.torpedoCooldown > 0) return null;
  const at = fromShip(poseOf(fighter), spec.tube);
  const v = velocityOfFighter(fighter);
  const nose = forwardOf(fighter);
  const velocity = nose.map((a, i) => a * spec.speed + v[i]);
  const torp = battle
    ? Object.assign(spawnBolt(battle, { kind: 'torpedo', at, velocity, by: 'fighter' }), {
        target, age: 0, turn: spec.turn, damage: spec.damage, fuse: spec.fuse, splash: spec.splash, share: spec.share, life: spec.life,
      })
    : { kind: 'torpedo', at, muzzle: [...at], velocity, target, age: 0, born: c.time, by: 'fighter' };
  if (!battle) c.torps.push(torp);
  c.torpedoes--;
  c.torpedoCooldown = spec.reload;
  // (the next one locks afresh)
  stepMissileLock(c.lock, null, 0);
  if (c.torpedoes <= 0) c.weapon = 'lasers';
  return torp;
}

// where along a step (0 … 1) a point moving at `v` first comes within `r` of a foe (its own motion
// taken off), or −1: the torpedo's fuse, until battle.js's stepBattle has a torpedo's own
function crossing(at, v, foe, r, dt) {
  const p = sub(at, foe.at);
  const d = [(v[0] - foe.velocity[0]) * dt, (v[1] - foe.velocity[1]) * dt, (v[2] - foe.velocity[2]) * dt];
  const a = dot(d, d), b = 2 * dot(p, d), cc = dot(p, p) - r * r;
  if (cc <= 0) return 0;
  if (a < 1e-12) return -1;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return -1;
  const u = (-b - Math.sqrt(disc)) / (2 * a);
  return u >= 0 && u <= 1 ? u : -1;
}

export function burstOn(foe, damage) {
  const shields = foe.shields ?? 0;
  const through = Math.max(0, damage - shields);
  return { shields: Math.max(0, shields - damage), hull: Math.max(0, foe.hull - through), through };
}

const said = (type, at, to, more = {}) => ({ type, by: 'fighter', at: [...at], to, ...more });

export function stepTorpedoes(c, battle, dt, events = []) {
  const spec = c.spec.torpedo;
  if (!spec) return events;
  const t = Math.max(0, dt);
  const foes = battle?.foes ?? [];
  const kept = [];
  for (const torp of c.torps) {
    torp.age += t;
    const target = foes.find((f) => f.id === torp.target && alive(f));
    if (target) {
      const to = leadPosition(torp.at, spec.speed, target.at, target.velocity) ?? target.at;
      steer(torp.velocity, unit(sub(to, torp.at)), spec.turn, t);
    }
    // the proximity fuse: the target first, then anything it passes close to (once clear of the tube)
    let struck = null, u = 2;
    if (torp.age > 0.25) {
      for (const foe of foes) {
        if (!alive(foe)) continue;
        const w = crossing(torp.at, torp.velocity, foe, foe.radius + spec.fuse, t);
        if (w >= 0 && (w < u || (foe === target && w <= u))) u = w, struck = foe;
      }
    }
    if (struck) {
      for (let i = 0; i < 3; i++) torp.at[i] += torp.velocity[i] * t * u;
      events.push(said('torpedo-burst', torp.at, struck.id, { foe: struck, damage: spec.damage, against: 'hull', fuse: spec.fuse, splash: spec.splash, share: spec.share }));
      continue;
    }
    for (let i = 0; i < 3; i++) torp.at[i] += torp.velocity[i] * t;
    if (torp.age < spec.life) kept.push(torp);
    else events.push(said('torpedo-spent', torp.at, torp.target));
  }
  c.torps = kept;
  return events;
}

export function canTractorRecover(fighter, shipPose, tractorWorks, maxDist = 900) {
  if (tractorWorks !== true || !fighter || !shipPose) return false;
  return len(sub(fighter.at, fromShip(shipPose, MOUTH.at))) <= maxDist;
}

// the fight's events, read: the craft's own hits and kills (a foe counted once), and every kill's foe let go
// of the hit budget
function tally(c, events) {
  for (const e of events ?? []) {
    if (e?.type === 'kill') c.pressure.drop(idOf(e.foe));
    if (e?.by !== 'fighter') continue;
    if (e.type === 'hit') c.hits++;
    if (e.type !== 'kill') continue;
    const id = idOf(e.foe);
    if (id == null || c.credited.has(id)) continue;
    c.credited.add(id);
    const small = Boolean(e.foe?.small);
    if (small) c.kills.fighters++;
    else c.kills.capitals++;
    c.kills.total++;
    c.score += small ? SCORE.fighter : SCORE.capital;
  }
}

// how the craft is being flown, as the hit budget reads it
function flying(c, fighter, input, t) {
  const turn = fighter ? Math.abs(fighter.yawRate ?? 0) + Math.abs(fighter.pitchRate ?? 0) : 0;
  c.you.jinking = turn > JINK;
  c.you.boosting = Boolean(input.boost);
  c.you.straightFor = turn < STRAIGHT && !c.you.boosting ? c.you.straightFor + t : 0;
}

export function stepSortieCombat(c, { fighter, battle, input = {}, dt, shipPose = null, tractorWorks = false, events: heard = [] } = {}) {
  const t = Math.max(0, dt ?? 0);
  const events = [];
  c.time += t;
  tally(c, heard);
  flying(c, fighter, input, t);
  if (input.toggleView) toggleView(c);
  if (input.cycleWeapon) cycleWeapon(c);
  if (input.cycleTarget) cycleTarget(c, fighter, battle);
  // a target lost (brought down, or none yet) is found again
  if (!targetOf(c, battle)) c.target = pickBestTarget(fighter, battle?.foes)?.id ?? null;
  c.sinceHit += t;
  if (!c.dead && c.sinceHit >= c.spec.shieldDelay) c.shields = Math.min(c.spec.shields, c.shields + c.spec.shieldRegen * t);
  c.torpedoCooldown = Math.max(0, c.torpedoCooldown - t);
  stepLockOn(c, fighter, battle, t);
  const firing = Boolean(input.fire) && !c.dead && Boolean(fighter) && Boolean(battle);
  c.cooldown -= t;
  if (firing && c.weapon === 'lasers') {
    // (shots at the craft's own rate, however the frames fall: the rest carried to the next step)
    for (let n = 0; c.cooldown <= 0 && n < MAX_SHOTS; n++) {
      fireLasers(c, fighter, battle);
      c.cooldown += c.spec.laser.every;
    }
  }
  c.cooldown = Math.max(firing ? -c.spec.laser.every : 0, c.cooldown);
  if (firing && c.weapon === 'torpedoes') {
    const torp = fireTorpedo(c, fighter, battle);
    if (torp) events.push(said('torpedo-away', torp.at, torp.target));
  }
  stepTorpedoes(c, battle, t, events);
  c.tractor = fighter && shipPose ? { ready: canTractorRecover(fighter, shipPose, tractorWorks), works: tractorWorks === true, distance: len(sub(fighter.at, fromShip(shipPose, MOUTH.at))) } : null;
  return events;
}

export function sortieHudSnapshot(c, fighter, battle) {
  const foe = targetOf(c, battle);
  let target = null;
  if (foe && fighter) {
    target = {
      id: foe.id, kind: foe.kind, small: Boolean(foe.small), distance: len(sub(foe.at, fighter.at)),
      hull: { value: foe.hull, max: foe.hullMax ?? foe.hull }, shields: { value: foe.shields ?? 0, max: foe.shieldsMax ?? foe.shields ?? 0 },
      // (a point in space: the view projects it with its own camera, chase or cockpit)
      lead: leadPosition(fighter.at, c.spec.laser.speed, foe.at, foe.velocity, velocityOfFighter(fighter)),
    };
  }
  return {
    craft: c.kind, name: c.spec.name, viewMode: c.viewMode, dead: c.dead,
    hull: { value: c.hull, max: c.spec.hull }, shields: { value: c.shields, max: c.spec.shields },
    weapon: c.weapon, torpedoes: { count: c.torpedoes, max: c.spec.torpedo?.count ?? 0 },
    lock: { target: c.lock.id, state: c.lock.state, progress: c.lock.fill, locked: c.lock.state === 'locked' },
    target, hits: c.hits, kills: { ...c.kills }, score: c.score,
    tractor: c.tractor ? { ...c.tractor } : null,
  };
}

