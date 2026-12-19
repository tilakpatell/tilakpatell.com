// The fighter outside as a weapon: what the flown craft carries, how it fights, what it has taken and
// what it has brought down. Pure, no three.js; metres, seconds and radians in space (./space.js's
// frame). The state is changed in place and stepped once a frame beside ./battle.js's fight: the
// player's bolts and torpedoes are this file's, struck against the battle's foes here, so the
// battle's own bolts (the ship's batteries', the foes') are left as they are. The flight is
// ./sortieRules.js's fighter ({ at, yaw, pitch, bank, speed, … }); a hit on it is fed in by whoever
// hears ./damageRules.js's 'fighter-hit' (damageCraft).
//
//   CRAFT_SPECS: { tieadvanced, tie, tieinterceptor } → { hullRow, name, metres, hull, shields,
//     shieldRegen, shieldDelay, laser: { damage, every, speed, guns, linked, colour }, torpedo | null,
//     fly: { cruise, boost, accel, brake, turn, snap, roll } }
//   createSortieCombat(craftKind) → combat
//   stepSortieCombat(combat, { fighter, battle, input, dt, shipPose }) → [event]
//     input (all optional): fire (held), cycleWeapon, cycleTarget, toggleView (each true on the frame
//     its key went down); shipPose: the flown ship's pose, for the tractor's cue
//     event: { type: 'shot' | 'torpedo-away' | 'hit' | 'kill' | 'spent', by: 'player', weapon: 'laser' |
//       'torpedo', at, foe?, shield? }
//   damageCraft(combat, amount) → { shield, dead }   shields first, then the hull; shields wait
//     shieldDelay seconds after a hit before they come back at shieldRegen a second
//   cycleWeapon(combat), toggleView(combat) ('chase' ↔ 'cockpit')
//   pickBestTarget(fighter, foes) → foe | null   the nearest foe, nearer for lying near the nose
//   cycleTarget(combat, fighter, battle) → id | null   the next foe out, nearest first, round again
//   leadPosition(shooterPos, boltSpeed, targetPos, targetVel, shooterVel = [0, 0, 0]) → [x, y, z] | null
//     where a bolt fired now meets a target holding its course (lib/capital/bolts.js's closed-form
//     solve, the quadratic's earliest positive root); null when the bolt cannot catch it
//   stepLockOn(combat, fighter, battle, dt)   a torpedo's lock builds while its target holds in the cone
//   fireTorpedo(combat, fighter) → torpedo | null   only on a full lock, with one left
//   stepTorpedoes(combat, battle, dt, events = []) → events   homing, proximity fuse, shield-piercing splash
//   canTractorRecover(fighter, shipPose, maxDist = 900) → bool   the bay's mouth within the tractor's reach
//   screenOf(point, view) → { x, y, front } | null   a point in space on the screen (−1 … 1 either way)
//     view: { at, yaw, pitch, roll = 0, fov (vertical, radians), aspect }
//   sortieHudSnapshot(combat, fighter, battle, { fov, aspect } = {}) → the HUD's reading, nothing changed

import { HULLS } from '../../../data/hulls';
import { lead } from '../../../lib/capital/bolts';
import { MOUTH, velocityOfFighter } from './sortieRules';
import { forwardOf, fromShip, turnToShip } from './space';

const DEG = Math.PI / 180;

// How each craft flies, from its row (the turn halved as ./sortieRules.js's FIGHTER halves it). The
// table makes the Advanced the quicker turner (an interceptor's row); the TIE/ln is the nimbler in
// how fast a turn builds (snap) and the lighter in its acceleration. The Interceptor shares the
// Advanced's row in the table and is given the edge in speed, the fastest of the three.
const flyOf = (row, { snap, edge = 1 }) => Object.freeze({
  cruise: row.cruise * edge, boost: row.boost * edge, accel: row.accel, brake: row.brake, turn: row.turn * 0.5, snap, roll: row.roll,
});

export const CRAFT_SPECS = Object.freeze({
  tieadvanced: Object.freeze({
    hullRow: 'tieadvanced', name: 'TIE Advanced x1', metres: HULLS.tieadvanced.metres,
    hull: 140, shields: 100, shieldRegen: 8, shieldDelay: 3.5,
    laser: Object.freeze({ damage: 18, every: 0.13, speed: 1100, linked: 2, colour: 'green', guns: Object.freeze([[-0.45, -0.8, -1.6], [0.45, -0.8, -1.6]]) }),
    torpedo: Object.freeze({ count: 8, damage: 140, lock: 1.4, turn: 2.2, speed: 760, reload: 0.9, range: 3000, cone: 14 * DEG, fuse: 25, splash: 90, life: 9, tube: Object.freeze([0, -1, -2]) }),
    fly: flyOf(HULLS.tieadvanced, { snap: 5 }),
  }),
  tie: Object.freeze({
    hullRow: 'tie', name: 'TIE/ln Fighter', metres: HULLS.tie.metres,
    hull: 85, shields: 0, shieldRegen: 0, shieldDelay: Infinity,
    laser: Object.freeze({ damage: 11, every: 0.14, speed: 1100, linked: 2, colour: 'green', guns: Object.freeze([[-0.6, -0.9, -1.4], [0.6, -0.9, -1.4]]) }),
    torpedo: null,
    fly: flyOf(HULLS.tie, { snap: 6.5 }),
  }),
  tieinterceptor: Object.freeze({
    hullRow: 'interceptor', name: 'TIE Interceptor', metres: HULLS.interceptor.metres,
    hull: 95, shields: 0, shieldRegen: 0, shieldDelay: Infinity,
    // four guns at the dagger tips, fired a pair at a time, upper then lower
    laser: Object.freeze({ damage: 14, every: 0.1, speed: 1100, linked: 2, colour: 'green', guns: Object.freeze([[-3.2, 0.9, -3], [3.2, 0.9, -3], [-3.2, -0.9, -3], [3.2, -0.9, -3]]) }),
    torpedo: null,
    fly: flyOf(HULLS.interceptor, { snap: 6, edge: 1.08 }),
  }),
});

// A laser bolt's life (its reach: 1,100 m/s for 1.6 s), how far off the nose a lead is taken for the
// guns rather than the nose itself, and how far the player's shot hits score.
export const LASER_LIFE = 1.6;
export const ASSIST = 3 * DEG;
export const SCORE = Object.freeze({ fighter: 100, capital: 1000 });
const MAX_SHOTS = 8; // a step's most shots, however long the step

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const alive = (f) => f && f.hull > 0;

export function createSortieCombat(craftKind = 'tieadvanced') {
  const spec = CRAFT_SPECS[craftKind];
  if (!spec) throw new Error(`sortieCombat.js has no craft “${craftKind}”`);
  return {
    kind: craftKind, spec,
    hull: spec.hull, shields: spec.shields, sinceHit: Infinity, dead: false,
    weapons: spec.torpedo ? ['lasers', 'torpedoes'] : ['lasers'], weapon: 'lasers',
    cooldown: 0, torpedoCooldown: 0, shot: 0,
    torpedoes: spec.torpedo?.count ?? 0,
    target: null, lock: { target: null, progress: 0, locked: false },
    bolts: [], torps: [],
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

export function cycleWeapon(c) {
  const i = c.weapons.indexOf(c.weapon);
  c.weapon = c.weapons[(i + 1) % c.weapons.length];
  if (c.weapon === 'torpedoes' && c.torpedoes <= 0) c.weapon = 'lasers';
  resetLock(c);
  return c.weapon;
}

export function toggleView(c) {
  c.viewMode = c.viewMode === 'chase' ? 'cockpit' : 'chase';
  return c.viewMode;
}

function resetLock(c) {
  c.lock.target = c.target;
  c.lock.progress = 0;
  c.lock.locked = false;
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
    resetLock(c);
    return null;
  }
  live.sort((a, b) => len(sub(a.at, fighter.at)) - len(sub(b.at, fighter.at)));
  const i = live.findIndex((f) => f.id === c.target);
  c.target = live[(i + 1) % live.length].id;
  resetLock(c);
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

// the way the guns fire: along the nose, or onto the target's lead when it lies within ASSIST of it
function aimOf(c, fighter, battle, muzzle) {
  const nose = forwardOf(fighter);
  const foe = targetOf(c, battle);
  if (!foe) return nose;
  const l = lead(muzzle, foe, c.spec.laser.speed, { shooterVelocity: velocityOfFighter(fighter) });
  return l && dot(l.aim, nose) >= Math.cos(ASSIST) ? l.aim : nose;
}

function fireLasers(c, fighter, battle, events) {
  const { laser } = c.spec;
  const v = velocityOfFighter(fighter);
  const n = laser.guns.length;
  for (let k = 0; k < laser.linked; k++) {
    const gun = (c.shot * laser.linked + k) % n;
    const muzzle = fromShip(poseOf(fighter), laser.guns[gun]);
    const aim = aimOf(c, fighter, battle, muzzle);
    c.bolts.push({ kind: 'player', colour: laser.colour, at: muzzle, muzzle: [...muzzle], velocity: aim.map((a, i) => a * laser.speed + v[i]), damage: laser.damage, life: LASER_LIFE, gun, born: c.time });
  }
  c.shot++;
  events.push({ type: 'shot', by: 'player', weapon: 'laser', at: [...fighter.at] });
}

export function stepLockOn(c, fighter, battle, dt) {
  const t = Math.max(0, dt);
  const spec = c.spec.torpedo;
  const foe = targetOf(c, battle);
  if (c.lock.target !== c.target) resetLock(c);
  if (!spec || c.weapon !== 'torpedoes' || c.torpedoes <= 0 || !foe || !fighter) {
    c.lock.progress = 0;
    c.lock.locked = false;
    return c.lock;
  }
  const b = bearing(fighter, foe.at);
  const held = b.dist <= spec.range && b.cos >= Math.cos(spec.cone);
  // (a lock held builds over spec.lock seconds; one let slip falls away twice as fast)
  c.lock.progress = Math.min(1, Math.max(0, c.lock.progress + (held ? t / spec.lock : (-2 * t) / spec.lock)));
  c.lock.locked = c.lock.progress >= 1;
  return c.lock;
}

export function fireTorpedo(c, fighter) {
  const spec = c.spec.torpedo;
  if (!spec || !fighter || c.dead || !c.lock.locked || c.torpedoes <= 0 || c.torpedoCooldown > 0) return null;
  const at = fromShip(poseOf(fighter), spec.tube);
  const v = velocityOfFighter(fighter);
  const nose = forwardOf(fighter);
  const torp = { kind: 'torpedo', at, muzzle: [...at], velocity: nose.map((a, i) => a * spec.speed + v[i]), target: c.lock.target, age: 0, born: c.time };
  c.torps.push(torp);
  c.torpedoes--;
  c.torpedoCooldown = spec.reload;
  // (the next one locks afresh)
  c.lock.progress = 0;
  c.lock.locked = false;
  if (c.torpedoes <= 0) c.weapon = 'lasers';
  return torp;
}

// where along a step (0 … 1) a point moving at `v` first comes within `r` of a foe (its own motion
// taken off), or −1: ./battle.js's test, for the player's bolts and torpedoes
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

function credit(c, foe, events, at, weapon, shield) {
  if (foe.hull > 0) {
    events.push({ type: 'hit', by: 'player', weapon, at, foe, shield });
    return;
  }
  if (foe.creditedTo) return;
  foe.creditedTo = 'player';
  if (foe.small) c.kills.fighters++;
  else c.kills.capitals++;
  c.kills.total++;
  c.score += foe.small ? SCORE.fighter : SCORE.capital;
  events.push({ type: 'kill', by: 'player', weapon, at, foe, shield, velocity: [...foe.velocity] });
}

function stepBolts(c, battle, dt, events) {
  const foes = battle?.foes ?? [];
  const kept = [];
  for (const bolt of c.bolts) {
    let first = null, u = 2;
    for (const foe of foes) {
      if (!alive(foe)) continue;
      const w = crossing(bolt.at, bolt.velocity, foe, foe.radius, dt);
      if (w >= 0 && w < u) u = w, first = foe;
    }
    if (first) {
      const at = bolt.at.map((p, i) => p + bolt.velocity[i] * dt * u);
      const shield = first.shields > 0;
      const through = Math.max(0, bolt.damage - first.shields);
      first.shields = Math.max(0, first.shields - bolt.damage);
      first.hull = Math.max(0, first.hull - through);
      credit(c, first, events, at, 'laser', shield);
      continue;
    }
    for (let i = 0; i < 3; i++) bolt.at[i] += bolt.velocity[i] * dt;
    bolt.life -= dt;
    if (bolt.life > 0) kept.push(bolt);
  }
  c.bolts = kept;
}

// a unit way `a` turned towards `b` by at most `max` radians
function turnToward(a, b, max) {
  const cos = Math.min(1, Math.max(-1, dot(a, b)));
  const ang = Math.acos(cos);
  if (ang <= max) return [...b];
  let perp = sub(b, a.map((x) => x * cos));
  if (len(perp) < 1e-9) perp = Math.abs(a[1]) < 0.9 ? [-a[2], 0, a[0]] : [0, a[2], -a[1]];
  perp = unit(perp);
  const k = Math.cos(max), s = Math.sin(max);
  return unit(a.map((x, i) => x * k + perp[i] * s));
}

// a torpedo goes off: its target (or whatever set it off) takes the whole warhead through its shields,
// everything else within the splash half of it, less the further off
function detonate(c, torp, struck, foes, events) {
  const spec = c.spec.torpedo;
  for (const foe of foes) {
    if (!alive(foe)) continue;
    const d = Math.max(0, len(sub(foe.at, torp.at)) - foe.radius);
    const dealt = foe === struck ? spec.damage : d < spec.splash ? spec.damage * 0.5 * (1 - d / spec.splash) : 0;
    if (dealt <= 0) continue;
    foe.hull = Math.max(0, foe.hull - dealt);
    credit(c, foe, events, [...torp.at], 'torpedo', false);
  }
}

export function stepTorpedoes(c, battle, dt, events = []) {
  const spec = c.spec.torpedo;
  if (!spec) return events;
  const t = Math.max(0, dt);
  const foes = battle?.foes ?? [];
  const kept = [];
  for (const torp of c.torps) {
    torp.age += t;
    const target = foes.find((f) => f.id === torp.target && alive(f));
    let way = unit(torp.velocity);
    if (target) {
      const to = leadPosition(torp.at, spec.speed, target.at, target.velocity) ?? target.at;
      way = turnToward(way, unit(sub(to, torp.at)), spec.turn * t);
    }
    torp.velocity = way.map((w) => w * spec.speed);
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
      detonate(c, torp, struck, foes, events);
      continue;
    }
    for (let i = 0; i < 3; i++) torp.at[i] += torp.velocity[i] * t;
    if (torp.age < spec.life) kept.push(torp);
    else events.push({ type: 'spent', by: 'player', weapon: 'torpedo', at: [...torp.at] });
  }
  c.torps = kept;
  return events;
}

export function canTractorRecover(fighter, shipPose, maxDist = 900) {
  if (!fighter || !shipPose) return false;
  return len(sub(fighter.at, fromShip(shipPose, MOUTH.at))) <= maxDist;
}

export function stepSortieCombat(c, { fighter, battle, input = {}, dt, shipPose = null } = {}) {
  const t = Math.max(0, dt ?? 0);
  const events = [];
  c.time += t;
  if (input.toggleView) toggleView(c);
  if (input.cycleWeapon) cycleWeapon(c);
  if (input.cycleTarget) cycleTarget(c, fighter, battle);
  // a target lost (brought down, or none yet) is found again
  if (!targetOf(c, battle)) {
    c.target = pickBestTarget(fighter, battle?.foes)?.id ?? null;
    resetLock(c);
  }
  c.sinceHit += t;
  if (!c.dead && c.sinceHit >= c.spec.shieldDelay) c.shields = Math.min(c.spec.shields, c.shields + c.spec.shieldRegen * t);
  c.torpedoCooldown = Math.max(0, c.torpedoCooldown - t);
  stepLockOn(c, fighter, battle, t);
  const firing = Boolean(input.fire) && !c.dead && Boolean(fighter);
  c.cooldown -= t;
  if (firing && c.weapon === 'lasers') {
    // (shots at the craft's own rate, however the frames fall: the rest carried to the next step)
    for (let n = 0; c.cooldown <= 0 && n < MAX_SHOTS; n++) {
      fireLasers(c, fighter, battle, events);
      c.cooldown += c.spec.laser.every;
    }
  }
  c.cooldown = Math.max(firing ? -c.spec.laser.every : 0, c.cooldown);
  if (firing && c.weapon === 'torpedoes') {
    const torp = fireTorpedo(c, fighter);
    if (torp) events.push({ type: 'torpedo-away', by: 'player', weapon: 'torpedo', at: [...torp.at], target: torp.target });
  }
  stepBolts(c, battle, t, events);
  stepTorpedoes(c, battle, t, events);
  // what the player brought down leaves the fight now (./battle.js clears only its own kills)
  if (battle && events.some((e) => e.type === 'kill')) battle.foes = battle.foes.filter(alive);
  c.tractor = fighter && shipPose ? { ready: canTractorRecover(fighter, shipPose), distance: len(sub(fighter.at, fromShip(shipPose, MOUTH.at))) } : null;
  return events;
}

export function screenOf(point, { at, yaw, pitch, roll = 0, fov = 55 * DEG, aspect = 16 / 9 }) {
  // into the eye's frame (./space.js's ship frame: +x right, +y up, −z ahead)
  const p = turnToShip({ yaw, pitch }, sub(point, at));
  if (p[2] >= -1e-6) return { x: 0, y: 0, front: false };
  const f = 1 / Math.tan(fov / 2);
  const x0 = (p[0] / -p[2]) * (f / aspect), y0 = (p[1] / -p[2]) * f;
  // the eye rolled with the craft: the screen turns the other way
  const cr = Math.cos(-roll), sr = Math.sin(-roll);
  return { x: x0 * cr - y0 * sr, y: x0 * sr + y0 * cr, front: true };
}

export function sortieHudSnapshot(c, fighter, battle, { fov = 55 * DEG, aspect = 16 / 9 } = {}) {
  const foe = targetOf(c, battle);
  let target = null;
  if (foe && fighter) {
    const leadAt = leadPosition(fighter.at, c.spec.laser.speed, foe.at, foe.velocity, velocityOfFighter(fighter));
    target = {
      id: foe.id, kind: foe.kind, small: Boolean(foe.small), distance: len(sub(foe.at, fighter.at)),
      hull: { value: foe.hull, max: foe.hullMax ?? foe.hull }, shields: { value: foe.shields ?? 0, max: foe.shieldsMax ?? foe.shields ?? 0 },
      lead: leadAt,
      pip: leadAt ? screenOf(leadAt, { at: fighter.at, yaw: fighter.yaw, pitch: fighter.pitch, roll: fighter.bank ?? 0, fov, aspect }) : null,
    };
  }
  return {
    craft: c.kind, name: c.spec.name, viewMode: c.viewMode, dead: c.dead,
    hull: { value: c.hull, max: c.spec.hull }, shields: { value: c.shields, max: c.spec.shields },
    weapon: c.weapon, torpedoes: { count: c.torpedoes, max: c.spec.torpedo?.count ?? 0 },
    lock: { target: c.lock.target, progress: c.lock.progress, locked: c.lock.locked },
    target, kills: { ...c.kills }, score: c.score,
    tractor: c.tractor ? { ...c.tractor } : null,
  };
}
