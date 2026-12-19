// Pure tactical flight control helpers shared by the universe map and the galaxy:
//   - nextMuzzle(ship, mouth, nextSide, out): exact 3D world muzzle of the next barrel to fire,
//     rotated through the ship's full (heading, pitch, bank) attitude for parallax-accurate hot pips;
//   - nextWingOrder(currentKind, lockTarget): cycles tactical wingman commands ('attack' when an
//     enemy lock is held, 'cover', 'form', 'free') and formats the HUD confirmation label;
//   - countermeasureNote(res, cm) and subtargetNote(target): concise HUD status readouts.

import { NOSE, RIGHT, fromAngles, rotate } from '../../flight/orient';
import { sideOf } from './targeting';

export const WING_ORDERS = Object.freeze(['attack', 'cover', 'form', 'free']);

export const WING_ORDER_LABELS = Object.freeze({
  attack: 'Wingmen · Attack my target',
  cover: 'Wingmen · Cover my tail',
  form: 'Wingmen · Form on my wing',
  free: 'Wingmen · Engage at will',
});

export function nextMuzzle(ship, mouth, nextSide = -1, out = { x: 0, y: 0, z: 0 }) {
  if (!ship || !mouth) return null;
  const q = fromAngles(ship.heading || 0, ship.pitch || 0, ship.bank || 0);
  const ahead = rotate(q, NOSE);
  const right = rotate(q, RIGHT);
  const side = mouth.out ? (nextSide < 0 ? -1 : 1) * mouth.out : 0;
  const fwd = mouth.ahead || 0;
  out.x = ship.x + ahead[0] * fwd + right[0] * side;
  out.y = ship.y + ahead[1] * fwd + right[1] * side;
  out.z = ship.z + ahead[2] * fwd + right[2] * side;
  return out;
}

export function shipVelocity(ship, out = { x: 0, y: 0, z: 0 }) {
  if (!ship) {
    out.x = out.y = out.z = 0;
    return out;
  }
  const q = fromAngles(ship.heading || 0, ship.pitch || 0, ship.bank || 0);
  const ahead = rotate(q, NOSE);
  const v = ship.speed || 0;
  const slip = ship.slip;
  out.x = ahead[0] * v + (slip?.[0] || 0);
  out.y = ahead[1] * v + (ship.lift || 0) + (slip?.[1] || 0);
  out.z = ahead[2] * v + (slip?.[2] || 0);
  return out;
}

export function nextWingOrder(currentKind, lockTarget = null) {
  const foeLock = Boolean(lockTarget && sideOf(lockTarget) !== 'friend' && lockTarget.id !== undefined && lockTarget.id !== null);
  const idx = WING_ORDERS.indexOf(currentKind);
  for (let step = 1; step <= WING_ORDERS.length; step++) {
    const kind = WING_ORDERS[(idx + step) % WING_ORDERS.length];
    if (kind === 'attack' && !foeLock) continue;
    const targetId = kind === 'attack' ? lockTarget.id : null;
    const label = kind === 'attack' && lockTarget.name ? `${WING_ORDER_LABELS.attack} (${lockTarget.name})` : WING_ORDER_LABELS[kind];
    return { kind, targetId, label };
  }
  return { kind: 'free', targetId: null, label: WING_ORDER_LABELS.free };
}

export function countermeasureNote(res, cm) {
  const max = cm?.maxCharges ?? 3;
  const left = cm?.charges ?? 0;
  if (res?.deployed) {
    if (res.spoofed?.length > 0) return `Flare deployed · Missile spoofed (${left}/${max})`;
    return `Flare deployed (${left}/${max})`;
  }
  if ((cm?.cool ?? 0) > 0 && left > 0) return `Flares cycling (${left}/${max})`;
  return 'Flares recharging';
}

export function subtargetNote(target) {
  if (!target) return 'No capital subsystems in range';
  const raw = target.name || target.label || target.kind || String(target.id);
  return `Subtarget · ${raw}`;
}
