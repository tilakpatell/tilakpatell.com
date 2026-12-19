// The fight round the flown ship, as plain state: who is out there, and every bolt in flight. Pure,
// no three.js; metres and seconds in space (./space.js's). The state is changed in place (a fight
// holds hundreds of bolts: nothing is copied a frame) and stepped once a frame; what happened in a
// step comes back as events for whoever draws it.
//
//   createBattle() → battle: { foes: [foe], bolts: [bolt], time }
//   addFoe(battle, { id, kind, small = false, at, velocity = [0, 0, 0], radius, hull, shields = 0, orbit })
//     a foe: a ship (struck anywhere inside its radius) or a fighter (`small`); `orbit`
//     ({ round: () => [x, y, z], r, rate, phase, lift }) flies it round a moving point instead of straight
//   spawnBolt(battle, { kind, at, velocity, by }) → bolt   kind: lib/capital/batteries.js's KINDS; the bolt
//     carries `born` (the battle's time it was fired) and `muzzle` (where it left), for a flash and a sound
//   stepBattle(battle, dt) → [event]   foes moved, bolts flown, hits taken
//     event: { type: 'hit' | 'kill' | 'spent', at, kind, foe, shield: bool }
//     A bolt strikes the first foe whose sphere its step crosses. An ion bolt takes shields and
//     nothing else; a heavy bolt takes shields first and hull after; a point-defence bolt harms only
//     a fighter. A bolt is spent at RANGE metres flown. A point-defence bolt of the ship's is flak: one
//     that passes within FLAK.reach of a fighter without striking it bursts there, and the fighter
//     takes FLAK.share of its damage, less the further off it passed (event: { type: 'hit' | 'kill',
//     flak: true, at, kind, foe }), so the ship's guns can meet a fighter they could never strike square
//   addFriend(battle, { id, kind, at, target }) → friend   one of the ship's own fighters, sent at a foe:
//     it flies to within FRIEND.range of it and fires its own guns (BOLTS.fighter) every FRIEND.every
//     seconds until the foe is gone, then holds where it is
//   A foe with `held` set (a point's velocity: () => [x, y, z]) moves as that point does: a tractor's hold.
//   A bolt laid on one of a foe's guns (bolt.part: its index) passes through the ship's sphere and
//     strikes only that gun, within PART_REACH of the ship's length of its mount: the ship's shields
//     take it first while they stand, then the gun's own health (foe.gunHealth); a gun at nought is
//     out, fires no more, and the event says so: { type: 'part', part, out, foe }
//   gunWorks(foe, i) → bool
//   gunAt(foe, i) → [x, y, z]   where the foe's own gun `i` stands in space (foe.guns: its model's mounts,
//     a unit-long ship's frame); its middle where it has none
//   foeById(battle, id) → foe | null; nearest(battle, at, pick) → the nearest foe `pick` allows | null

import { KINDS } from './batteries';
import { attitudeOf } from './events';
import { stepCapitalManeuver, stepFighterDogfight } from './maneuver';

// what each bolt or blow does: the ship's batteries' (lib/capital), a fighter's light guns, ordnance and collisions
export const BOLTS = Object.freeze({
  ...KINDS,
  fighter: Object.freeze({ speed: 900, damage: 3, against: 'hull', small: false }),
  torpedo: Object.freeze({ speed: 760, damage: 80, against: 'hull', small: false, fuse: 25, splash: 90, share: 0.5, life: 9 }),
  missile: Object.freeze({ speed: 520, damage: 28, against: 'hull', small: false }),
  ram: Object.freeze({ speed: 0, damage: 24, against: 'hull', small: false }),
  rock: Object.freeze({ speed: 0, damage: 32, against: 'hull', small: false }),
});

export const RANGE = 14000;

// point defence as flak: how near a passing bolt must come to a fighter to burst on it, and what share
// of its damage a burst at no distance does (falling to nothing at the edge)
export const FLAK = Object.freeze({ reach: 22, share: 0.8 });

// a foe's gun as a part: its health, and how near a bolt laid on it must pass (a share of the ship's length, PART_MIN at least)
export const GUN_HEALTH = 60;
export const PART_REACH = 0.012;
export const PART_MIN = 12;

export const FRIEND = Object.freeze({ speed: 320, range: 900, every: 0.4 });

// how fast a wreck tumbles from the blow that made it, radians a second at a square blow
export const SPIN = 1.5;
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
// what the destruction lane draws a hit and a break from (#3001, 7800149028): the way off the plating where the
// bolt met it (from the foe's middle: its sphere until its own shape is tested), the part it met, where the blow
// came from (the bolt's muzzle), and for a kill the wreck's way, attitude and tumble
function blowOf(bolt, foe, where) {
  const normal = unit([where[0] - foe.at[0], where[1] - foe.at[1], where[2] - foe.at[2]]);
  return { normal, part: bolt.part ?? null, from: [...(bolt.muzzle ?? bolt.from ?? bolt.at)] };
}
function wreckOf(foe, blow, bolt) {
  const d = unit(bolt.velocity);
  const n = blow.normal;
  const spin = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]].map((v) => v * SPIN);
  return { velocity: [...foe.velocity], q: attitudeOf(foe.velocity), spin };
}

export const createBattle = () => ({ foes: [], bolts: [], friends: [], time: 0 });

export function addFriend(battle, { id, kind, at, target, role = null, wing = null, speed = FRIEND.speed, range = FRIEND.range, every = FRIEND.every, damage = BOLTS.fighter.damage, metres = null, home = null }) {
  const friend = { id, kind, at: [...at], velocity: [0, 0, 0], target, next: 0, torpNext: 1.5, role, wing, speed, range, every, damage, metres, home, phase: (battle.friends.length * 1.37) % (Math.PI * 2) };
  battle.friends.push(friend);
  return friend;
}

export function addFoe(battle, { id, kind, small = false, at, velocity = [0, 0, 0], radius, hull, shields = 0, orbit = null, metres = null, guns = null, fire = null, ai = null, maneuverSide = 1, phaseOffset = 0 }) {
  const foe = { id, kind, small, at: [...at], velocity: [...velocity], radius, hull, hullMax: hull, shields, shieldsMax: shields, orbit, metres, guns, fire, ai, maneuverSide, phaseOffset, shot: 0, gunHealth: guns ? guns.map(() => GUN_HEALTH) : null };
  battle.foes.push(foe);
  return foe;
}

export function spawnBolt(battle, { kind, at, velocity, by = 'ship' }) {
  // (born and muzzle: a shot's flash and sound are read off the bolt, not an event a shot: lib/capital/events.js)
  const bolt = { kind, at: [...at], velocity: [...velocity], by, flown: 0, born: battle.time, muzzle: [...at] };
  battle.bolts.push(bolt);
  return bolt;
}

// where a foe's own gun `i` stands in space: its mount (a unit-long ship's frame, bow −z) at the
// ship's metres, turned to the way the ship heads (its velocity's, level; bow −z when it lies still)
export function gunAt(foe, i) {
  const g = foe.guns?.[i];
  if (!g) return [...foe.at];
  const m = foe.metres ?? foe.radius * 3;
  const still = Math.hypot(foe.velocity[0], foe.velocity[2]) < 1e-6;
  const yaw = still ? 0 : Math.atan2(foe.velocity[0], -foe.velocity[2]);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const x = g[0] * m, y = g[1] * m, z = g[2] * m;
  return [foe.at[0] + x * c - z * s, foe.at[1] + y, foe.at[2] + x * s + z * c];
}

export const gunWorks = (foe, i) => !foe.gunHealth || foe.gunHealth[i] > 0;

export const foeById = (battle, id) => battle.foes.find((f) => f.id === id) ?? null;

export function nearest(battle, at, pick = () => true) {
  let best = null, d2 = Infinity;
  for (const f of battle.foes) {
    if (!pick(f)) continue;
    const d = (f.at[0] - at[0]) ** 2 + (f.at[1] - at[1]) ** 2 + (f.at[2] - at[2]) ** 2;
    if (d < d2) d2 = d, best = f;
  }
  return best;
}

function moveFoe(f, dt, time, anchor) {
  if (f.held) {
    f.velocity = [...f.held()];
    for (let i = 0; i < 3; i++) f.at[i] += f.velocity[i] * dt;
    return;
  }
  if (f.ai === 'capital' && anchor) {
    const metres = f.metres ?? f.radius * 3;
    const standOff = Math.max(1800, Math.min(3800, metres * 2.8 + 800));
    const speed = Math.max(14, Math.min(32, 30000 / Math.max(250, metres)));
    stepCapitalManeuver(f, anchor, dt, {
      standOff,
      speed,
      turnRate: Math.max(0.04, Math.min(0.09, 75 / Math.max(250, metres))),
      side: f.maneuverSide ?? 1,
      time,
      phaseOffset: f.phaseOffset ?? 0,
      altAmp: Math.max(45, Math.min(120, metres * 0.08)),
      baseLift: 0,
    });
    return;
  }
  if (f.ai === 'fighter' && anchor) {
    stepFighterDogfight(f, anchor, anchor.at, dt, {
      maxSpeed: 280,
      boltSpeed: BOLTS.fighter.speed,
      engageRange: 1200,
      breakRange: 380,
      breakTime: 2.8,
      turnRate: 1.5,
      time,
      phaseOffset: f.phaseOffset ?? f.orbit?.phase ?? 0,
      orbitRadius: f.orbit?.r ?? 750,
    });
    return;
  }
  if (f.orbit) {
    const o = f.orbit;
    const c = o.round();
    const a = o.phase + o.rate * time;
    const next = [c[0] + Math.cos(a) * o.r, c[1] + (o.lift ?? 0) + Math.sin(a * 0.7) * o.r * 0.25, c[2] + Math.sin(a) * o.r];
    if (dt > 0) f.velocity = [(next[0] - f.at[0]) / dt, (next[1] - f.at[1]) / dt, (next[2] - f.at[2]) / dt];
    f.at = next;
    return;
  }
  for (let i = 0; i < 3; i++) f.at[i] += f.velocity[i] * dt;
}

// where along its step (0 … 1) a bolt first enters a foe's sphere, the foe's own motion taken off; or −1
function crosses(bolt, foe, dt) {
  const px = bolt.at[0] - foe.at[0], py = bolt.at[1] - foe.at[1], pz = bolt.at[2] - foe.at[2];
  const vx = (bolt.velocity[0] - foe.velocity[0]) * dt, vy = (bolt.velocity[1] - foe.velocity[1]) * dt, vz = (bolt.velocity[2] - foe.velocity[2]) * dt;
  const a = vx * vx + vy * vy + vz * vz;
  const b = 2 * (px * vx + py * vy + pz * vz);
  const c = px * px + py * py + pz * pz - foe.radius * foe.radius;
  if (c <= 0) return 0;
  if (a < 1e-12) return -1;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : -1;
}

function strike(bolt, foe) {
  const k = BOLTS[bolt.kind];
  if (k.small && !foe.small) return false;
  const dmg = bolt.damage ?? k.damage;
  if (k.against === 'shields') {
    foe.shields = Math.max(0, foe.shields - dmg);
    return true;
  }
  const through = Math.max(0, dmg - foe.shields);
  foe.shields = Math.max(0, foe.shields - dmg);
  foe.hull = Math.max(0, foe.hull - through);
  return true;
}

// the nearest fighter a flak bolt passes within FLAK.reach of over its step (the foe's own motion taken
// off), where along the step it is nearest and how far off: { foe, d, at } | null
function flakOn(bolt, foes, dt) {
  let best = null;
  for (const foe of foes) {
    if (!foe.small || foe.hull <= 0) continue;
    const px = bolt.at[0] - foe.at[0], py = bolt.at[1] - foe.at[1], pz = bolt.at[2] - foe.at[2];
    const vx = (bolt.velocity[0] - foe.velocity[0]) * dt, vy = (bolt.velocity[1] - foe.velocity[1]) * dt, vz = (bolt.velocity[2] - foe.velocity[2]) * dt;
    const a = vx * vx + vy * vy + vz * vz;
    const raw = a > 1e-12 ? -(px * vx + py * vy + pz * vz) / a : 0;
    // (still closing at the step's end: it may yet strike square, or pass nearer, next step)
    if (raw >= 1) continue;
    const u = Math.max(0, raw);
    const d = Math.hypot(px + vx * u, py + vy * u, pz + vz * u);
    if (d <= FLAK.reach && (!best || d < best.d)) {
      best = { foe, d, at: [bolt.at[0] + bolt.velocity[0] * dt * u, bolt.at[1] + bolt.velocity[1] * dt * u, bolt.at[2] + bolt.velocity[2] * dt * u] };
    }
  }
  return best;
}

const spot = { at: [0, 0, 0], velocity: [0, 0, 0], radius: 1 };

// a torpedo homing turn (radians a second), matching guns.js's steer rate without importing combat/flight
function steerBolt(vel, dir, turn, dt) {
  const spd = Math.hypot(vel[0], vel[1], vel[2]) || 1;
  const cx = vel[0] / spd, cy = vel[1] / spd, cz = vel[2] / spd;
  const dot = Math.max(-1, Math.min(1, cx * dir[0] + cy * dir[1] + cz * dir[2]));
  const ang = Math.acos(dot);
  if (ang < 1e-6) return;
  const k = Math.min(1, (turn * dt) / ang);
  const nx = cx + (dir[0] - cx) * k, ny = cy + (dir[1] - cy) * k, nz = cz + (dir[2] - cz) * k;
  const nl = Math.hypot(nx, ny, nz) || 1;
  vel[0] = (nx / nl) * spd;
  vel[1] = (ny / nl) * spd;
  vel[2] = (nz / nl) * spd;
}

// a bolt that crosses within `r` of a foe (its own motion taken off), returning fraction 0..1 or -1
function crossesRadius(bolt, foe, radius, dt) {
  const px = bolt.at[0] - foe.at[0], py = bolt.at[1] - foe.at[1], pz = bolt.at[2] - foe.at[2];
  const vx = (bolt.velocity[0] - foe.velocity[0]) * dt, vy = (bolt.velocity[1] - foe.velocity[1]) * dt, vz = (bolt.velocity[2] - foe.velocity[2]) * dt;
  const a = vx * vx + vy * vy + vz * vz;
  const b = 2 * (px * vx + py * vy + pz * vz);
  const c = px * px + py * py + pz * pz - radius * radius;
  if (c <= 0) return 0;
  if (a < 1e-12) return -1;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const u = (-b - Math.sqrt(disc)) / (2 * a);
  return u >= 0 && u <= 1 ? u : -1;
}

export function stepBattle(battle, dt) {
  const t = Math.max(0, dt);
  const events = [];
  // (the bolts are tried against where the foes were at the step's start, each foe's motion in the test)
  const kept = [];
  for (const bolt of battle.bolts) {
    const friendly = bolt.by === 'ship' || bolt.by === 'fighter';
    let first = null, at = 2;
    let part = false;
    if (friendly && bolt.kind === 'torpedo') {
      const k = BOLTS.torpedo;
      bolt.age = (bolt.age ?? 0) + t;
      const target = bolt.target != null ? battle.foes.find((f) => f.id === bolt.target && f.hull > 0) : null;
      if (target && bolt.turn > 0) {
        const d = unit([target.at[0] - bolt.at[0], target.at[1] - bolt.at[1], target.at[2] - bolt.at[2]]);
        steerBolt(bolt.velocity, d, bolt.turn, t);
      }
      const fuse = bolt.fuse ?? k.fuse;
      if (bolt.age > 0.25) {
        for (const foe of battle.foes) {
          if (foe.hull <= 0) continue;
          const u = crossesRadius(bolt, foe, foe.radius + fuse, t);
          if (u >= 0 && (u < at || (foe === target && u <= at))) at = u, first = foe;
        }
      }
      if (first) {
        const where = [bolt.at[0] + bolt.velocity[0] * t * at, bolt.at[1] + bolt.velocity[1] * t * at, bolt.at[2] + bolt.velocity[2] * t * at];
        const dmg = bolt.damage ?? k.damage;
        const splash = bolt.splash ?? k.splash;
        const share = bolt.share ?? k.share;
        const applyDmg = (foe, amount, isSplash) => {
          const shield = foe.shields > 0;
          const through = Math.max(0, amount - foe.shields);
          foe.shields = Math.max(0, foe.shields - amount);
          foe.hull = Math.max(0, foe.hull - through);
          const blow = blowOf(bolt, foe, where);
          const base = { at: where, kind: bolt.kind, by: bolt.by, foe, shield, ...(isSplash ? { splash: true } : {}), ...blow };
          events.push(foe.hull <= 0 ? { type: 'kill', ...base, ...wreckOf(foe, blow, bolt) } : { type: 'hit', ...base });
        };
        applyDmg(first, dmg, false);
        for (const other of battle.foes) {
          if (other === first || other.hull <= 0) continue;
          const dist = Math.hypot(other.at[0] - where[0], other.at[1] - where[1], other.at[2] - where[2]);
          const fall = Math.max(0, 1 - dist / Math.max(1, splash));
          if (fall > 0) applyDmg(other, dmg * share * fall, true);
        }
        continue;
      }
      for (let i = 0; i < 3; i++) bolt.at[i] += bolt.velocity[i] * t;
      bolt.flown += Math.hypot(bolt.velocity[0], bolt.velocity[1], bolt.velocity[2]) * t;
      if (bolt.age < (bolt.life ?? k.life) && bolt.flown < RANGE) kept.push(bolt);
      continue;
    }
    if (friendly && bolt.part != null) {
      // laid on one gun: only that gun stops it
      const foe = battle.foes.find((f) => f.id === bolt.foe);
      if (foe?.guns?.[bolt.part] && gunWorks(foe, bolt.part)) {
        spot.at = gunAt(foe, bolt.part);
        spot.velocity = foe.velocity;
        spot.radius = Math.max(PART_MIN, (foe.metres ?? foe.radius * 3) * PART_REACH);
        let u = crosses(bolt, spot, t);
        if (u < 0 && foe.shields > 0) u = crosses(bolt, foe, t);
        if (u >= 0) at = u, first = foe, part = true;
      }
    } else if (friendly) {
      for (const foe of battle.foes) {
        const u = crosses(bolt, foe, t);
        if (u >= 0 && u < at) at = u, first = foe;
      }
    }
    if (first && part) {
      const where = [bolt.at[0] + bolt.velocity[0] * t * at, bolt.at[1] + bolt.velocity[1] * t * at, bolt.at[2] + bolt.velocity[2] * t * at];
      const k = BOLTS[bolt.kind];
      const shield = first.shields > 0;
      const through = k.against === 'shields' ? 0 : Math.max(0, k.damage - first.shields);
      first.shields = Math.max(0, first.shields - k.damage);
      first.gunHealth[bolt.part] = Math.max(0, first.gunHealth[bolt.part] - through);
      events.push({ type: 'part', at: where, kind: bolt.kind, by: bolt.by, foe: first, part: bolt.part, shield, out: first.gunHealth[bolt.part] <= 0, from: blowOf(bolt, first, where).from });
      continue;
    }
    if (first) {
      const where = [bolt.at[0] + bolt.velocity[0] * t * at, bolt.at[1] + bolt.velocity[1] * t * at, bolt.at[2] + bolt.velocity[2] * t * at];
      const shield = first.shields > 0;
      const blow = blowOf(bolt, first, where);
      if (strike(bolt, first)) events.push(first.hull <= 0 ? { type: 'kill', at: where, kind: bolt.kind, by: bolt.by, foe: first, shield, ...blow, ...wreckOf(first, blow, bolt) } : { type: 'hit', at: where, kind: bolt.kind, by: bolt.by, foe: first, shield, ...blow });
      else events.push({ type: 'spent', at: where, kind: bolt.kind, by: bolt.by, foe: first, shield: false });
      continue;
    }
    const burst = friendly && bolt.part == null && BOLTS[bolt.kind]?.small ? flakOn(bolt, battle.foes, t) : null;
    if (burst) {
      const k = BOLTS[bolt.kind];
      const dealt = k.damage * FLAK.share * (1 - burst.d / FLAK.reach);
      const shield = burst.foe.shields > 0;
      const through = Math.max(0, dealt - burst.foe.shields);
      burst.foe.shields = Math.max(0, burst.foe.shields - dealt);
      burst.foe.hull = Math.max(0, burst.foe.hull - through);
      const blow = blowOf(bolt, burst.foe, burst.at);
      events.push(burst.foe.hull <= 0 ? { type: 'kill', flak: true, at: burst.at, kind: bolt.kind, by: bolt.by, foe: burst.foe, shield, ...blow, ...wreckOf(burst.foe, blow, bolt) } : { type: 'hit', flak: true, at: burst.at, kind: bolt.kind, by: bolt.by, foe: burst.foe, shield, ...blow });
      continue;
    }
    for (let i = 0; i < 3; i++) bolt.at[i] += bolt.velocity[i] * t;
    bolt.flown += Math.hypot(bolt.velocity[0], bolt.velocity[1], bolt.velocity[2]) * t;
    if (bolt.flown < RANGE) kept.push(bolt);
  }
  battle.bolts = kept;
  battle.time += t;
  for (const foe of battle.foes) moveFoe(foe, t, battle.time, battle.anchor);
  for (const fr of battle.friends) {
    // Tactical plot waypoint/screen steering handled inside the one battle step.
    if (fr.plotGoal && !fr.target) {
      const to = fr.plotGoal.to;
      const speed = fr.plotGoal.speed ?? fr.speed ?? FRIEND.speed;
      const dx = to[0] - fr.at[0], dy = to[1] - fr.at[1], dz = to[2] - fr.at[2];
      const n = Math.hypot(dx, dy, dz);
      const reach = speed * t;
      const next = n <= reach ? [to[0], to[1], to[2]] : [fr.at[0] + (dx / n) * reach, fr.at[1] + (dy / n) * reach, fr.at[2] + (dz / n) * reach];
      fr.velocity = t > 0 ? [(next[0] - fr.at[0]) / t, (next[1] - fr.at[1]) / t, (next[2] - fr.at[2]) / t] : [0, 0, 0];
      fr.at = next;
      continue;
    }
    let foe = battle.foes.find((f) => f.id === fr.target && f.hull > 0);
    if (!foe && fr.role && !fr.plot) {
      // Autonomous launched wings re-acquire according to their role when a target falls.
      const wantSmall = fr.role === 'intercept';
      const wantCap = fr.role === 'strike';
      foe = nearest(battle, fr.at, (f) => f.hull > 0 && (wantSmall ? f.small : wantCap ? !f.small : true))
        ?? nearest(battle, fr.at, (f) => f.hull > 0);
      fr.target = foe?.id ?? null;
    }
    const homePos = fr.home ? fr.home() : battle.anchor?.at ?? null;
    const engage = fr.range ?? FRIEND.range;
    const speed = fr.speed ?? FRIEND.speed;
    const res = stepFighterDogfight(fr, foe ?? null, homePos, t, {
      maxSpeed: speed,
      boltSpeed: BOLTS.fighter.speed,
      engageRange: foe ? engage + foe.radius : engage,
      breakRange: foe ? Math.max(180, foe.radius * 1.45) : 180,
      breakTime: 2.2,
      runLimit: 5.5,
      turnRate: fr.role === 'strike' ? 1.35 : 1.9,
      time: battle.time,
      phaseOffset: fr.phase ?? 0,
      orbitRadius: 680,
    });
    if (!foe) continue;
    const d = [foe.at[0] - fr.at[0], foe.at[1] - fr.at[1], foe.at[2] - fr.at[2]];
    const n = Math.hypot(d[0], d[1], d[2]) || 1;
    // Strike craft (TIE Bombers) fire homing proton torpedoes against capitals
    if (fr.role === 'strike' && !foe.small && res.phase === 'attack-run' && n <= engage + foe.radius + 900 && battle.time >= (fr.torpNext ?? 1.5)) {
      fr.torpNext = battle.time + 5.5;
      const aim = res.aim ? unit([res.aim[0] - fr.at[0], res.aim[1] - fr.at[1], res.aim[2] - fr.at[2]]) : unit(d);
      battle.bolts.push({
        kind: 'torpedo',
        at: [...fr.at],
        velocity: aim.map((v) => v * BOLTS.torpedo.speed),
        by: 'ship',
        target: foe.id,
        turn: 2.2,
        age: 0,
        flown: 0,
        born: battle.time,
        muzzle: [...fr.at],
      });
    }
    if (res.fireReady && battle.time >= fr.next) {
      fr.next = battle.time + (fr.every ?? FRIEND.every);
      const aim = res.aim ? unit([res.aim[0] - fr.at[0], res.aim[1] - fr.at[1], res.aim[2] - fr.at[2]]) : unit(d);
      battle.bolts.push({
        kind: 'fighter',
        damage: fr.damage ?? BOLTS.fighter.damage,
        at: [...fr.at],
        velocity: aim.map((v, i) => v * BOLTS.fighter.speed + foe.velocity[i] * 0.25),
        by: 'ship',
        flown: 0,
        born: battle.time,
        muzzle: [...fr.at],
      });
    }
  }
  if (events.some((e) => e.type === 'kill')) battle.foes = battle.foes.filter((f) => f.hull > 0);
  return events;
}
