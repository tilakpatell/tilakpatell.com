// Pure 3rd-person Star Destroyer combat rules and launchable Imperial TIE craft
// specs for the universe map. No three.js: tested directly in Node.

import { HARDPOINTS, KIT_PLACES } from '../../../lib/capital/destroyerHardpoints';
import { MAP_METRE } from '../../../data/hulls';
import { fromAngles, rotate } from '../../../lib/flight/orient';

// Center offset matching shipModelsCore.js (star-destroyer.glb bbox centre in metres: y = 103.1).
const DESTROYER_MID_Y = 103.1;
const BARREL_LIFT = 18;

const mapAt = ([x, y, z], lift = BARREL_LIFT) => Object.freeze([
  +(x * MAP_METRE).toFixed(4),
  +((y + lift - DESTROYER_MID_Y) * MAP_METRE).toFixed(4),
  +(z * MAP_METRE).toFixed(4),
]);

// Eight heavy octuple barbettes + two dorsal ion cannons in centered Star Destroyer map units (+X starboard, +Y up, −Z bow).
export const DESTROYER_MAP_BATTERIES = Object.freeze([
  ...Object.entries(HARDPOINTS).map(([id, at]) => Object.freeze({
    id,
    kind: 'heavy',
    side: at[0] >= 0 ? 'starboard' : 'port',
    at: mapAt(at, BARREL_LIFT),
  })),
  Object.freeze({ id: 'ion-s1', kind: 'ion', side: 'starboard', at: mapAt(KIT_PLACES['ion-s1'].at, 14) }),
  Object.freeze({ id: 'ion-p1', kind: 'ion', side: 'port', at: mapAt(KIT_PLACES['ion-p1'].at, 14) }),
]);

// Extended targeting envelope scaled for a 43.2-unit capital ship engaging 80–160-unit capitals.
export const CAPITAL_AIM = Object.freeze({
  range: 220,
  cone: 0.95,
  hold: 1.8,
  converge: 110,
  reachFull: 145,
  reachNone: 215,
});

// Capital turbolaser / ion volley tuning in universe map units.
export function capitalShotSpec(weapon) {
  const line = weapon?.line ?? 'primary';
  if (line === 'secondary') {
    return { speed: 135, life: 1.9, punch: (weapon?.punch ?? 1) * 1.4, scale: 2.2 };
  }
  if (line === 'ordnance') {
    return { speed: 75, life: 3.4, punch: (weapon?.punch ?? 6) * 1.5, scale: 1.8 };
  }
  return { speed: 155, life: 1.85, punch: Math.max(3, weapon?.punch ?? 3), scale: 2.4 };
}

// Pick 2 active world-space battery muzzles on the Star Destroyer's bearing flank (or paired forward flanks with no target).
export function selectDestroyerMuzzles(ship, targetPos = null, weaponLine = 'primary', shotIndex = 0) {
  const wantKind = weaponLine === 'secondary' ? 'ion' : 'heavy';
  const pool = DESTROYER_MAP_BATTERIES.filter((b) => b.kind === wantKind);
  const q = fromAngles(ship?.heading || 0, ship?.pitch || 0, ship?.bank || 0);

  let chosen;
  if (targetPos && ship) {
    const dx = (targetPos.x ?? targetPos[0] ?? 0) - ship.x;
    const dy = (targetPos.y ?? targetPos[1] ?? 0) - ship.y;
    const dz = (targetPos.z ?? targetPos[2] ?? 0) - ship.z;
    const right = rotate(q, [1, 0, 0]);
    const sideDot = dx * right[0] + dy * right[1] + dz * right[2];
    const dist = Math.hypot(dx, dy, dz) || 1;
    const ratio = sideDot / dist;
    if (Math.abs(ratio) > 0.28) {
      const side = ratio > 0 ? 'starboard' : 'port';
      const flank = pool.filter((b) => b.side === side);
      const list = flank.length ? flank : pool;
      if (list.length <= 2) chosen = list;
      else {
        const i0 = (shotIndex * 2) % list.length;
        chosen = [list[i0], list[(i0 + 1) % list.length]];
      }
    } else {
      // Target is dead ahead or astern: fire paired port + starboard dorsal batteries.
      const port = pool.filter((b) => b.side === 'port');
      const stbd = pool.filter((b) => b.side === 'starboard');
      const idx = shotIndex % Math.max(1, Math.min(port.length, stbd.length));
      chosen = [port[idx] ?? pool[0], stbd[idx] ?? pool[pool.length - 1]];
    }
  } else {
    const port = pool.filter((b) => b.side === 'port');
    const stbd = pool.filter((b) => b.side === 'starboard');
    const idx = shotIndex % Math.max(1, Math.min(port.length, stbd.length));
    chosen = [port[idx] ?? pool[0], stbd[idx] ?? pool[pool.length - 1]];
  }

  return chosen.map((b) => {
    const off = rotate(q, b.at);
    return {
      id: b.id,
      side: b.side,
      kind: b.kind,
      at: { x: (ship?.x || 0) + off[0], y: (ship?.y || 0) + off[1], z: (ship?.z || 0) + off[2] },
    };
  });
}

// Imperial TIE craft launchable directly from the Star Destroyer's ventral bay on the universe map.
export const TIE_LAUNCH_CRAFT = Object.freeze([
  Object.freeze({
    id: 'tieadvanced',
    name: 'TIE Advanced x1',
    short: 'TIE Adv',
    crew: 'Darth Vader',
    boltColour: '#3dff5a',
    arsenal: Object.freeze({ names: Object.freeze(['Twin laser cannons', 'Ion scatter', 'Proton torpedoes']), heavy: '#7fd4ff' }),
    profile: Object.freeze({ id: 'tieadvanced', role: 'Prototype interceptor', mk1: Object.freeze({ engines: 1.24, agility: 1.28, pulse: 1.05, shields: 1.15, scan: 1.1, scanEvery: 7, hold: 4, recharge: 0.95 }), range: Object.freeze([2, 4, 8, 14, 24]), reactor: Object.freeze([0, 1, 2, 3, 5]), signature: null }),
  }),
  Object.freeze({
    id: 'tie',
    name: 'TIE/ln starfighter',
    short: 'TIE Fighter',
    crew: 'Imperial flight',
    boltColour: '#3dff5a',
    arsenal: Object.freeze({ names: Object.freeze(['Twin laser cannons', 'Rapid burst', 'Concussion missiles']), heavy: '#9df06b' }),
    profile: Object.freeze({ id: 'tie', role: 'Starfighter', mk1: Object.freeze({ engines: 1.22, agility: 1.32, pulse: 0.95, shields: 0.72, scan: 1.0, scanEvery: 8, hold: 2, recharge: 1.0 }), range: Object.freeze([2, 4, 8, 14, 24]), reactor: Object.freeze([0, 1, 2, 3, 5]), signature: null }),
  }),
  Object.freeze({
    id: 'interceptor',
    name: 'TIE/IN interceptor',
    short: 'Interceptor',
    crew: 'Imperial flight',
    boltColour: '#3dff5a',
    arsenal: Object.freeze({ names: Object.freeze(['Quad laser cannons', 'Flak scatter', 'Proton torpedoes']), heavy: '#7fd4ff' }),
    profile: Object.freeze({ id: 'interceptor', role: 'Interceptor', mk1: Object.freeze({ engines: 1.32, agility: 1.4, pulse: 1.0, shields: 0.78, scan: 1.05, scanEvery: 7, hold: 2, recharge: 0.95 }), range: Object.freeze([2, 4, 8, 14, 24]), reactor: Object.freeze([0, 1, 2, 3, 5]), signature: null }),
  }),
]);

const TIE_BY_ID = new Map(TIE_LAUNCH_CRAFT.map((c) => [c.id, c]));
export const isTieLaunchCraft = (kind) => typeof kind === 'string' && TIE_BY_ID.has(kind);
export const tieCraftOf = (kind) => TIE_BY_ID.get(kind) ?? null;
