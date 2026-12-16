// The ship's guns in the scene: a battery laid and fired by hand from the gunnery station, the
// others fired by the ship on the command station's target, a few a frame. Every shot, the
// gunner's and the ship's, is lib/capital/orders.js's `fire` order first (its arc, its reload, its
// heat, whether the battery still works) and a bolt in the fight only when that order is taken.
// Pure, no three.js.
//
//   SLICE: how many batteries the ship's own fire looks at a frame
//   layIn(battery, dir) → [x, y, z]   a direction (ship's frame) brought inside the battery's arc: the
//     way the gun can actually point when the gunner looks past its stops
//   muzzleOf(battery, mounts) → [x, y, z]   where its bolts leave, ship's frame (the scene's mount on
//     the hull's surface where it has one, the layout's place where not)
//   boltFrom(watch, battery, dir, mounts) → { kind, at, velocity }   the bolt, in space: along `dir`
//     at the kind's speed, carrying the ship's own way
//   fireByHand(watch, battle, id, dir, mounts) → { ok, why }   the gunner's shot: the player's `fire`
//     order from where they stand, then the bolt
//   partOf(ship, foe) → index | null   the one of the foe's guns the ship's target names (ship.targetPart,
//     'gun:<n>'), while that gun still works
//   leadOn(watch, battery, foe, mounts, part) → { dir, at, t, bears } | null   lib/capital/bolts.js's lead on a
//     foe (or on one of its guns, `part`) from this battery: the way to lay it (ship's frame), where the two meet, the bolt's time
//     of flight, and whether that way is inside the arc
//   bearing: { [battery id]: { bears, heat, locked } }   what each battery last reported: whether it
//     bears on what it was laid on, and its heat (0 … 1). Kept in place, one object a battery, written
//     as the ship's fire looks at each (bearingOf(ship, bearing) makes the rows once), so a sight or a
//     console reads it every frame without making anything
//   shipFire(watch, battle, cursor, { manned, mounts, slice = SLICE, bearing }) → cursor
//     the ship's own batteries, `slice` of them looked at from `cursor`: heavy and ion guns on the
//     ship's target (never a fighter), point-defence on the nearest fighter; each that bears and may
//     fire does, as the officer's order. The battery the gunner has (`manned`) is left to them.

import { KINDS, inArc } from '../../../lib/capital/batteries';
import { lead } from '../../../lib/capital/bolts';
import { foeById, gunAt, gunWorks, nearest, spawnBolt } from './battle';
import { fromShip, turnFromShip, turnToShip, velocityOf } from './space';

export const SLICE = 3;

const TAU = Math.PI * 2;
const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function layIn(battery, dir) {
  const yaw = Math.atan2(dir[0], -dir[2]);
  const pitch = Math.atan2(dir[1], Math.hypot(dir[0], dir[2]));
  const y = battery.facing + clamp(wrap(yaw - battery.facing), -battery.arc.yaw, battery.arc.yaw);
  const p = clamp(pitch, -battery.arc.down, battery.arc.up);
  return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
}

export const muzzleOf = (battery, mounts) => mounts?.[battery.id] ?? battery.at;

export function boltFrom(watch, battery, dir, mounts) {
  const k = KINDS[battery.kind];
  const way = turnFromShip(watch.pose, dir);
  const own = velocityOf(watch.pose, watch.ship().motion);
  return { kind: battery.kind, at: fromShip(watch.pose, muzzleOf(battery, mounts)), velocity: [way[0] * k.speed + own[0], way[1] * k.speed + own[1], way[2] * k.speed + own[2]] };
}

export function fireByHand(watch, battle, id, dir, mounts) {
  const battery = watch.ship().batteries[id];
  if (!battery) return { ok: false, why: 'battery' };
  const r = watch.give({ type: 'fire', battery: id, target: { dir } });
  if (r.ok) spawnBolt(battle, { ...boltFrom(watch, battery, dir, mounts), by: 'ship' });
  return r;
}

export function leadOn(watch, battery, foe, mounts, part = null) {
  const from = fromShip(watch.pose, muzzleOf(battery, mounts));
  const l = lead(from, { at: part == null ? foe.at : gunAt(foe, part), velocity: foe.velocity }, KINDS[battery.kind].speed, { shooterVelocity: velocityOf(watch.pose, watch.ship().motion) });
  if (!l) return null;
  const dir = turnToShip(watch.pose, l.aim);
  return { dir, at: l.at, t: l.t, bears: inArc(battery, dir) };
}

export function bearingOf(ship, into = {}) {
  for (const id of Object.keys(ship.batteries)) into[id] ??= { bears: false, heat: 0, locked: false };
  return into;
}

export function partOf(ship, foe) {
  const m = /^gun:(\d+)$/.exec(ship.targetPart ?? '');
  const i = m ? Number(m[1]) : null;
  return i != null && foe?.guns?.[i] && gunWorks(foe, i) ? i : null;
}

export function shipFire(watch, battle, cursor, { manned = null, mounts = null, slice = SLICE, bearing = null, marked = null } = {}) {
  const ship = watch.ship();
  const ids = Object.keys(ship.batteries);
  if (!ids.length) return 0;
  const target = ship.target ? foeById(battle, ship.target) : null;
  const eye = watch.pose.at;
  let at = cursor % ids.length;
  for (let n = 0; n < Math.min(slice, ids.length); n++, at = (at + 1) % ids.length) {
    const battery = watch.ship().batteries[ids[at]];
    const row = bearing?.[battery.id];
    if (row) {
      row.heat = battery.heat / KINDS[battery.kind].heatMax;
      row.locked = battery.locked;
    }
    if (battery.id === manned) continue;
    const small = KINDS[battery.kind].small;
    // (point defence takes the fighter the player has marked first, while it lives; else the nearest)
    const mark = small && marked ? foeById(battle, marked) : null;
    const foe = small ? (mark?.small && mark.hull > 0 ? mark : nearest(battle, eye, (f) => f.small)) : target && !target.small ? target : null;
    // (laid on one of its guns where the command station's target names one)
    const part = foe && !small ? partOf(ship, foe) : null;
    const aim = foe ? leadOn(watch, battery, foe, mounts, part) : null;
    if (row) row.bears = Boolean(aim?.bears);
    if (!aim?.bears) continue;
    const r = watch.holder.give({ type: 'fire', by: 'officer', battery: battery.id, target: { dir: aim.dir, small: foe.small } }, watch.now);
    if (r.ok) Object.assign(spawnBolt(battle, { ...boltFrom(watch, battery, aim.dir, mounts), by: 'ship' }), part == null ? null : { part, foe: foe.id });
  }
  return at;
}
