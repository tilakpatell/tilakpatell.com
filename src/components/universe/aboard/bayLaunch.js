// Pure rules for launching character ships and TIE escort squadrons from the
// Star Destroyer’s ventral bay onto the universe map, keeping the Star
// Destroyer parked/patrolling nearby as your flagship, and docking back aboard.
// No three.js: tested directly in Node (bayLaunch.test.js).

import { fromAngles, rotate } from '../../../lib/flight/orient';
import { LENGTH, SHIP_SIZE, sizeOf } from '../scale';
import { TIE_LAUNCH_CRAFT } from '../ships/destroyerCombat';

export const DESTROYER_LENGTH = SHIP_SIZE.destroyer * LENGTH;
export const BAY_LAUNCH_SPEED = 14;
export const ESCORT_CAP = 6;
export const ESCORT_COOLDOWN = 6;
export const FLAGSHIP_DOCK_REACH = DESTROYER_LENGTH * 1.15;
export const FLAGSHIP_PATROL_SPEED = 1.1;
export const FLAGSHIP_PATROL_RADIUS = DESTROYER_LENGTH * 0.55;

export const BAY_SHIPS = Object.freeze([
  ...TIE_LAUNCH_CRAFT.map(({ id, name, short, crew }) => Object.freeze({ id, name, short, crew, tie: true })),
  Object.freeze({ id: 'falcon', name: 'Millennium Falcon', short: 'Falcon', crew: 'Han and Chewie' }),
  Object.freeze({ id: 'xwing', name: 'X-wing', short: 'X-wing', crew: 'Luke and Artoo' }),
  Object.freeze({ id: 'cruiser', name: 'Space cruiser', short: 'Cruiser', crew: 'Rick and Morty' }),
  Object.freeze({ id: 'rv', name: 'The RV', short: 'The RV', crew: 'Walt and Jesse' }),
]);

export const ESCORT_WINGS = Object.freeze([
  Object.freeze({ id: 'tie', label: 'TIE fighter wing', short: 'TIE wing', count: 3 }),
  Object.freeze({ id: 'interceptor', label: 'TIE interceptor wing', short: 'Interceptors', count: 3 }),
  Object.freeze({ id: 'tiebomber', label: 'TIE bomber wing', short: 'Bombers', count: 2 }),
]);

const BAY_SHIP_IDS = new Set(BAY_SHIPS.map((s) => s.id));
const ESCORT_BY_ID = new Map(ESCORT_WINGS.map((w) => [w.id, w]));

export const canLaunchKind = (kind) => typeof kind === 'string' && BAY_SHIP_IDS.has(kind);
export const escortWingOf = (id = 'tie') => ESCORT_BY_ID.get(id) ?? ESCORT_WINGS[0];

// Snapshot a Star Destroyer flight pose into a persistent flagship record that
// holds station and runs a slow, dignified patrol circle right where it stood.
export function createFlagshipState(shipPose) {
  if (!shipPose || !Number.isFinite(shipPose.x) || !Number.isFinite(shipPose.z)) return null;
  const heading = Number.isFinite(shipPose.heading) ? shipPose.heading : 0;
  const pitch = Number.isFinite(shipPose.pitch) ? shipPose.pitch : 0;
  const y = Number.isFinite(shipPose.y) ? shipPose.y : 0;
  // Place patrol circle centre abeam to starboard so the flagship starts tangent to its own heading.
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);
  return {
    kind: 'destroyer',
    x: shipPose.x,
    y,
    z: shipPose.z,
    heading,
    pitch: pitch * 0.25,
    bank: 0,
    anchorX: shipPose.x + rightX * FLAGSHIP_PATROL_RADIUS,
    anchorY: y,
    anchorZ: shipPose.z + rightZ * FLAGSHIP_PATROL_RADIUS,
    orbitAngle: Math.atan2(shipPose.z - (shipPose.z + rightZ * FLAGSHIP_PATROL_RADIUS), shipPose.x - (shipPose.x + rightX * FLAGSHIP_PATROL_RADIUS)),
    speed: FLAGSHIP_PATROL_SPEED,
  };
}

// Advance the parked flagship gently along its holding circle while you fly a launched craft.
export function flagshipPatrolStep(flagship, dt) {
  if (!flagship) return null;
  const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  if (step === 0) return { ...flagship };
  const omega = (flagship.speed ?? FLAGSHIP_PATROL_SPEED) / FLAGSHIP_PATROL_RADIUS;
  const orbitAngle = (flagship.orbitAngle ?? 0) + omega * step;
  const x = flagship.anchorX + Math.cos(orbitAngle) * FLAGSHIP_PATROL_RADIUS;
  const z = flagship.anchorZ + Math.sin(orbitAngle) * FLAGSHIP_PATROL_RADIUS;
  const vx = -Math.sin(orbitAngle);
  const vz = Math.cos(orbitAngle);
  // Hero ship forward vector is (−sin(heading), 0, −cos(heading)), so heading = atan2(−vx, −vz).
  const heading = Math.atan2(-vx, -vz);
  return {
    ...flagship,
    x,
    y: flagship.anchorY ?? flagship.y ?? 0,
    z,
    heading,
    pitch: 0,
    bank: 0.04,
    orbitAngle,
  };
}

// Compute the exit pose of a craft bursting straight out of the Star Destroyer’s
// ventral main hangar bay, clear of the belly plates and aligned with her bow.
export function ventralLaunchPose(flagship, craftKind = 'tieadvanced') {
  if (!flagship || !canLaunchKind(craftKind)) return null;
  const q = fromAngles(flagship.heading || 0, flagship.pitch || 0, flagship.bank || 0);
  // In the ship’s local frame bow is −z, starboard +x, up +y.
  // The ventral hangar bay sits below the hull forward of midships.
  const craftLength = sizeOf(craftKind) * LENGTH;
  const drop = -(DESTROYER_LENGTH * 0.16 + craftLength * 0.9);
  const forward = -(DESTROYER_LENGTH * 0.24 + craftLength * 1.1);
  const offset = rotate(q, [0, drop, forward]);
  return {
    x: flagship.x + offset[0],
    y: (flagship.y ?? 0) + offset[1],
    z: flagship.z + offset[2],
    heading: flagship.heading || 0,
    pitch: (flagship.pitch || 0) - 0.05,
    bank: 0,
    speed: BAY_LAUNCH_SPEED,
  };
}

// Whether a launched craft is close enough to dock back into the flagship’s ventral bay.
export function canDockFlagship(shipPose, flagship, currentKind) {
  if (!shipPose || !flagship || currentKind === 'destroyer') {
    return { canDock: false, near: false, distance: Infinity, bearing: 0 };
  }
  const dx = flagship.x - shipPose.x;
  const dy = (flagship.y ?? 0) - (shipPose.y ?? 0);
  const dz = flagship.z - shipPose.z;
  const distance = Math.hypot(dx, dy, dz);
  const bearing = Math.atan2(-dx, -dz) - (shipPose.heading || 0);
  const near = distance <= FLAGSHIP_DOCK_REACH;
  return { canDock: true, near, distance, bearing };
}

// Rate limit and squadron cap for scrambling TIE escort wings from the command deck.
export function escortOrderState({ activeCount = 0, lastLaunchAt = -Infinity, now = 0, wingId = 'tie' } = {}) {
  const wing = escortWingOf(wingId);
  const slots = Math.max(0, ESCORT_CAP - Math.max(0, activeCount));
  if (slots <= 0) {
    return { ready: false, remaining: 0, slots: 0, count: 0, wing, reason: 'cap' };
  }
  const elapsed = now - lastLaunchAt;
  if (Number.isFinite(lastLaunchAt) && elapsed < ESCORT_COOLDOWN) {
    return { ready: false, remaining: Math.max(0, ESCORT_COOLDOWN - elapsed), slots, count: 0, wing, reason: 'cooldown' };
  }
  return { ready: true, remaining: 0, slots, count: Math.min(wing.count, slots), wing, reason: 'ready' };
}
