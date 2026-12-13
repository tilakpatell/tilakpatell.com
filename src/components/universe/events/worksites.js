// A work crew belongs to its landmark. The landmark's seed sets its bearing
// and shift, and the shared space clock puts it on its route before we arrive.
import { hash64, fold } from '../../../lib/space/hash64';
import { seeded } from '../../../lib/seeded';
import { fadeIn } from '../arrive';
import { nearestOf } from './zones';

export const WORK = Object.freeze({ salvage: 'derelict', calibration: 'station' });
export const SHIFT = 96;
const TAU = 2 * Math.PI;

export function planWork(kind, ship, zones, solids) {
  const p = [ship.x, ship.y ?? 0, ship.z];
  const host = nearestOf(zones, WORK[kind], p);
  if (!host || host.row?.path) return null;
  const at = [host.at[0], host.at[1] + host.reach + 32, host.at[2]];
  if (Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) > 1800) return null;
  // Reserve the entire working height and turning room, including the hull and its tow.
  const room = kind === 'salvage' ? 36 + 2 * SHIFT + 12 : 32 + 12;
  if (solids.some((s) => Math.abs(at[1] - s.at[1]) < s.r + 12 && Math.hypot(at[0] - s.at[0], at[2] - s.at[2]) < s.r + room)) return null;
  const rand = seeded(fold(hash64(host.id, kind)));
  return { kind, at, bearing: TAU * rand(), offset: SHIFT * rand() };
}

export function workPose(plan, seconds, out) {
  const phase = ((seconds + plan.offset) % SHIFT + SHIFT) % SHIFT;
  const towing = plan.kind === 'salvage';
  const heading = plan.bearing + (towing ? 0 : phase / SHIFT * TAU);
  const dx = Math.sin(heading), dz = Math.cos(heading);
  const radius = towing ? 36 + 2 * phase : 32;
  out.craft[0] = plan.at[0] + radius * dx;
  out.craft[1] = plan.at[1];
  out.craft[2] = plan.at[2] + radius * dz;
  out.target[0] = towing ? out.craft[0] - 24 * dx : plan.at[0];
  out.target[1] = plan.at[1];
  out.target[2] = towing ? out.craft[2] - 24 * dz : plan.at[2];
  out.heading = towing ? heading : heading + Math.PI / 2;
  // Each engine section goes dark at the end of its haul, before the next run starts.
  out.light = towing ? fadeIn(phase, 5) * fadeIn(SHIFT - phase, 7) : 1;
  return out;
}
