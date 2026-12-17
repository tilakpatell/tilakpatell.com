// What a seated client does, as numbers (the design's B3 to B9,
// docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md):
// pure, so ride.js (the controller scene.js calls) is only its wiring.
//
//   seatOf(snapshot) → the crew pack's seat (crew/rules.js's view.seat) or null,
//     from the link's snapshot ([{ id, view }])
//   roleOf(seat) → 'gunner' | 'pilot' | null
//   toWorld(dir, ship) → a way in the ship's frame turned into the map's
//     (the ship's heading, pitch and bank, YXZ, as scene.js's orientOf)
//   mountAt(ship, mount, aim, reach) → where the guns' muzzle is in the map:
//     the mount's place on the ship, out `reach` along the aim
//   TURRET_WEAPON[kind]: the weapon a ship's turret fires (lib/arms/ship's
//     WEAPONS id: its damage and its wire code are the existing ones)
//   pickTarget(targets, from, dir, cone, skip) → the target nearest the sight
//     within `cone` radians and AIM.range, or null (never the one `skip` names)
//   leadOf(from, boltSpeed, target) → where to aim to meet it, or null
//   behindOf(targets, ship, skip) → the nearest one closing on the ship from
//     astern (BEHIND: within its cone of the tail and its reach, coming on):
//     { target, dist, clock (1 to 12, the ship's nose at 12), high ('high' |
//     'low' | null), closing (map units a second) } or null; `skip` is a
//     target's id never counted (the pilot's own ship, to their gunner)
//   behindLine(b) → “Closing from behind · 6 o’clock high”
//   targetOf(x, me, own, others) → the target a gunner's `x` names, on the
//     pilot's screen: `h:<me>:<id>` is one of the pilot's own hunters (`own`,
//     hunters.js's targets), anything else one of `others` (pilots.js's)
//   shipFrom(ridden, ship) → the ship's own fields from a ridden pose
//   gunnerLine(seat) → “You’re Morty, on Rick’s guns”
//   pilotLine(seat) → “Gunner: Morty”
//   takenLine(seat) → “You’ve the controls · Gunner: Morty”, as a swap seats you
//   heldBySeat(id, role) → 'crewed' for a power a player on the guns takes over
//     (the Falcon's quad guns, with a gunner aboard), else null
//   BACK: the line over the guns as a seating ends (the pack's feed says why)
//   KITS_MS: how often the scene tells the pack its kit, when nothing changes
//   kitChanged(a, b) → whether the kit (flying, kind, jump, who) changed
//   STEER: the mouse's and the drag's radians a pixel, and a pad stick's and the laying keys' a second
//   zoomed(fov, k) → the sight's lens, `k` of the way to its closest

import { AIM, intercept, nose } from '../targeting';

export const KITS_MS = 1000;
// what counts as closing from behind: within `cone` radians of the tail, `reach` map
// units, coming on faster than `closing` a second; the warning kept `hold` seconds after
export const BEHIND = Object.freeze({ cone: 1.2, reach: 45, closing: 1.5, hold: 1.2 });
export const STEER = { mouse: 0.0022, touch: 0.0045, pad: 2.2, keys: 1.6, zoom: 0.45 };
export const ZOOM = 2.4; // (how much closer the held sight is: the lens narrowed this many times)

export const TURRET_WEAPON = Object.freeze({ falcon: 'blaster', xwing: 'ion', cruiser: 'blaster', rv: 'blaster' });

export function seatOf(snapshot) {
  if (!Array.isArray(snapshot)) return null;
  const crew = snapshot.find((p) => p?.id === 'crew');
  return crew?.view?.seat ?? null;
}

export const roleOf = (seat) => (seat?.role === 'gunner' || seat?.role === 'pilot' ? seat.role : null);

export function toWorld([x, y, z], { heading = 0, pitch = 0, bank = 0 } = {}) {
  // R = Ry(heading)·Rx(pitch)·Rz(−bank), the inverse of rig.js's toShip
  const cb = Math.cos(-bank);
  const sb = Math.sin(-bank);
  const x1 = cb * x - sb * y;
  const y1 = sb * x + cb * y;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = cp * y1 - sp * z;
  const z2 = sp * y1 + cp * z;
  const ch = Math.cos(heading);
  const sh = Math.sin(heading);
  return [ch * x1 + sh * z2, y2, -sh * x1 + ch * z2];
}

export function mountAt(ship, mount, dir, reach = 0) {
  const at = toWorld([mount.at[0] + dir[0] * reach, mount.at[1] + dir[1] * reach, mount.at[2] + dir[2] * reach], ship);
  return [ship.x + at[0], ship.y + at[1], ship.z + at[2]];
}

const dotOf = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function pickTarget(targets, from, dir, cone = AIM.cone, skip = null) {
  let best = null;
  let bestAngle = cone;
  for (const t of targets ?? []) {
    if (skip && t.id === skip) continue;
    const at = t.at;
    const d = [at.x - from[0], at.y - from[1], at.z - from[2]];
    const dist = Math.hypot(d[0], d[1], d[2]);
    if (!(dist > 0) || dist > AIM.range) continue;
    const angle = Math.acos(Math.max(-1, Math.min(1, dotOf(d, dir) / dist)));
    if (angle <= bestAngle) {
      best = t;
      bestAngle = angle;
    }
  }
  return best;
}

export function leadOf(from, boltSpeed, target, shipVel = [0, 0, 0]) {
  if (!target) return null;
  // (the bolt carries the ship's own velocity: in the ship's frame the target moves at its velocity less the ship's)
  const v = target.vel ?? { x: 0, y: 0, z: 0 };
  return intercept(from, boltSpeed, target.at, [v.x - shipVel[0], v.y - shipVel[1], v.z - shipVel[2]]);
}

const noseBuf = [0, 0, 0];

export function behindOf(targets, ship, skip = null) {
  if (!ship) return null;
  const n = nose(ship, noseBuf);
  const side = toWorld([1, 0, 0], ship);
  const up = toWorld([0, 1, 0], ship);
  // (the ship's own way, as hunterRules.js's shipVelocity)
  const sp = ship.speed || 0;
  const vx = n[0] * sp;
  const vy = Number.isFinite(ship.vy) ? ship.vy : n[1] * sp;
  const vz = n[2] * sp;
  const minDot = Math.cos(BEHIND.cone);
  let best = null;
  for (const t of targets ?? []) {
    if (!t?.at || (skip && t.id === skip)) continue;
    const dx = t.at.x - ship.x;
    const dy = t.at.y - ship.y;
    const dz = t.at.z - ship.z;
    const dist = Math.hypot(dx, dy, dz);
    if (!(dist > 0) || dist > BEHIND.reach || (best && dist >= best.dist)) continue;
    if (-(dx * n[0] + dy * n[1] + dz * n[2]) / dist < minDot) continue;
    // coming on: its way less the ship's, toward the ship
    const tv = t.vel ?? { x: 0, y: 0, z: 0 };
    const closing = -((tv.x - vx) * dx + (tv.y - vy) * dy + (tv.z - vz) * dz) / dist;
    if (!(closing > BEHIND.closing)) continue;
    best = { target: t, dist, closing, dx, dy, dz };
  }
  if (!best) return null;
  const { dx, dy, dz, dist } = best;
  const ahead = dx * n[0] + dy * n[1] + dz * n[2];
  const right = dx * side[0] + dy * side[1] + dz * side[2];
  const rise = (dx * up[0] + dy * up[1] + dz * up[2]) / dist;
  // (clockwise from the nose, seen from above: 3 o'clock is the right)
  const turn = Math.atan2(right, ahead);
  const clock = ((Math.round((turn / (Math.PI * 2)) * 12) % 12) + 12) % 12 || 12;
  const high = rise > 0.42 ? 'high' : rise < -0.42 ? 'low' : null;
  return { target: best.target, dist, clock, high, closing: best.closing };
}

export const behindLine = (b) => (b ? `Closing from behind · ${b.clock} o’clock${b.high ? ` ${b.high}` : ''}` : '');

export function targetOf(x, me, own, others) {
  if (!x) return null;
  const mine = me ? `h:${me}:` : null;
  if (mine && x.startsWith(mine)) {
    const id = x.slice(mine.length);
    for (const t of own ?? []) if (String(t.id) === id) return t;
    return null;
  }
  for (const t of others ?? []) if (t.id === x) return t;
  return null;
}

// the ship's own fields from a ridden pose (ride.js's rideAt): where it is,
// which way round, how fast; turning and leaning as the pilot's ship does
export function shipFrom(ridden, ship) {
  ship.x = ridden.x;
  ship.y = ridden.y;
  ship.z = ridden.z;
  ship.heading = ridden.heading;
  ship.pitch = ridden.pitch;
  ship.bank = ridden.bank;
  ship.speed = ridden.speed;
  ship.vy = ridden.vy;
  ship.rate = 0;
  ship.tipRate = 0;
  ship.lean = 0;
  return ship;
}

export function gunnerLine(seat) {
  if (!seat?.pair) return 'On the guns';
  return `You’re ${seat.pair.gunner}, on ${seat.pair.pilot}’s guns`;
}

export function pilotLine(seat) {
  if (!seat?.pair) return 'A gunner aboard';
  return `Gunner: ${seat.pair.gunner}`;
}

export const takenLine = (seat) => `You’ve the controls · ${pilotLine(seat)}`;

// a power the seat takes over: the Falcon's quad guns are the gunner's while one is aboard
// (`role`: this player's seat, ride.seated()), so the AI's Chewie isn't offered
export const heldBySeat = (id, role) => (id === 'quad' && role === 'pilot' ? 'crewed' : null);

export const BACK = 'Back in your own ship';

export const kitChanged = (a, b) => !a || !b || a.flying !== b.flying || a.kind !== b.kind || a.jump !== b.jump || (a.who ?? null) !== (b.who ?? null);

export const zoomed = (fov, k) => fov / (1 + (ZOOM - 1) * Math.max(0, Math.min(1, k)));
