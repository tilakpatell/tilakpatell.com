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
//   pickTarget(targets, from, dir, cone) → the target nearest the sight
//     within `cone` radians and AIM.range, or null
//   leadOf(from, boltSpeed, target) → where to aim to meet it, or null
//   shipFrom(ridden, ship) → the ship's own fields from a ridden pose
//   gunnerLine(seat) → “You’re Morty, on Rick’s guns”
//   pilotLine(seat) → “Gunner: Morty”
//   BACK: the line over the guns as a seating ends (the pack's feed says why)
//   KITS_MS: how often the scene tells the pack its kit, when nothing changes
//   kitChanged(a, b) → whether the kit (flying, kind, jump) changed
//   STEER: the mouse's and the drag's radians a pixel, and a pad stick's a second
//   zoomed(fov, k) → the sight's lens, `k` of the way to its closest

import { AIM, intercept } from '../targeting';

export const KITS_MS = 1000;
export const STEER = { mouse: 0.0022, touch: 0.0045, pad: 2.2, zoom: 0.45 };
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

export function pickTarget(targets, from, dir, cone = AIM.cone) {
  let best = null;
  let bestAngle = cone;
  for (const t of targets ?? []) {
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

export const BACK = 'Back in your own ship';

export const kitChanged = (a, b) => !a || !b || a.flying !== b.flying || a.kind !== b.kind || a.jump !== b.jump;

export const zoomed = (fov, k) => fov / (1 + (ZOOM - 1) * Math.max(0, Math.min(1, k)));
