// The gunner's seat, as rules: which battery they have, the way their eye is turned as the way the
// gun is laid, what the gun's own gauge reads, and which foe the lead's mark is drawn on. Pure.
//
//   SLEW: how fast the keys and the stick turn the gun (radians a second)
//   lookOf(yaw, pitch) → [x, y, z]   the eye's way in the ship's frame, from the camera's turn about the
//     ship's up (three's: positive to port) and its tilt
//   turnOf(dir) → { yaw, pitch }     its inverse
//   nextBattery(ship, id, step = 1) → id   the next battery along the ship's list that still works
//   gaugeOf(battery, now) → { heat: 0 … 1, locked, reload: 0 … 1 }   reload: the share still to go
//   markedFoe(battle, from, way, { small }) → foe | null   the foe nearest the line of sight, within
//     MARK of it (space; `small`: only fighters, or only ships, for the kind of gun)

import { KINDS } from '../../../lib/capital/batteries';

export const SLEW = 0.6;
export const MARK = 0.35;

export const lookOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const turnOf = (d) => ({ yaw: Math.atan2(-d[0], -d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) });

export function nextBattery(ship, id, step = 1) {
  const ids = Object.keys(ship.batteries);
  const works = (b) => !ship.systems?.[`battery:${b}`]?.out;
  let at = Math.max(0, ids.indexOf(id));
  for (let n = 0; n < ids.length; n++) {
    at = (at + step + ids.length) % ids.length;
    if (works(ids[at])) return ids[at];
  }
  return id;
}

export function gaugeOf(battery, now) {
  const k = KINDS[battery.kind];
  return { heat: Math.min(1, battery.heat / k.heatMax), locked: battery.locked, reload: Math.min(1, Math.max(0, (battery.next - now) / k.reload)) };
}

export function markedFoe(battle, from, way, { small = false } = {}) {
  let best = null, least = MARK;
  for (const f of battle.foes) {
    if (Boolean(f.small) !== small) continue;
    const d = [f.at[0] - from[0], f.at[1] - from[1], f.at[2] - from[2]];
    const n = Math.hypot(d[0], d[1], d[2]) || 1;
    const off = Math.acos(Math.min(1, Math.max(-1, (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / n)));
    if (off < least) least = off, best = f;
  }
  return best;
}
