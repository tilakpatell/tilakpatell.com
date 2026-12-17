// The ship the decks belong to, as the walked rooms read it: the capital
// lane's one `ship` (src/lib/capital/orders.js), held here so a room's lamps
// and consoles show the ship's real state. The rooms never change it: the
// capital lane's scene hands its ship in with `setShip` each time it steps
// it, and until it does the decks stand on a whole Destroyer of their own.
//
//   shipNow() → ship                       the ship the rooms read
//   setShip(ship)                          the capital lane's, each step (null: back to the decks' own)
//   readout(ship, now) → { systems: [{ id, label, share, out }], shields, hull, alarm,
//       course: { yaw, pitch, throttle }, speed, bay: { phase, ready, fighters },
//       batteries: [{ id, kind, heat, locked, out }], order }
//     what a console prints, every number 0 … 1 where it is a share (pure)
//   alarmOf(ship) → 'none' | 'alert' | 'red'
//     alert once any core system is under ALERT_AT of its health; red once one
//     is knocked out or the bridge or the shields are under RED_AT (pure)
//   lampOf(alarm, seconds) → { white, red }
//     how the decks' lamps stand: the white lamps' share and the red battle
//     lamps' share, the red ones pulsing once a second on red alert (pure)

import { createShip } from '../../lib/capital/orders';
import { CORE } from '../../lib/capital/systems';
import { hullOf } from '../../data/hulls';

export const ALERT_AT = 0.75;
export const RED_AT = 0.4;

const LABELS = Object.freeze({ shields: 'SHIELDS', bridge: 'BRIDGE', engines: 'ENGINES', hangar: 'HANGAR', sensors: 'SENSORS', tractor: 'TRACTOR' });

let own = null;
let given = null;
const whole = () => (own ??= createShip({ length: hullOf('destroyer').metres, fighters: 1, flown: true }));

export const shipNow = () => given ?? whole();
export function setShip(ship) {
  given = ship ?? null;
}

const share = (s) => (s && s.max > 0 ? Math.max(0, Math.min(1, s.health / s.max)) : 0);

export function alarmOf(ship) {
  const sys = ship?.systems;
  if (!sys) return 'none';
  let alarm = 'none';
  for (const id of Object.keys(CORE)) {
    const s = sys[id];
    if (!s) continue;
    const at = share(s);
    if (s.out || ((id === 'bridge' || id === 'shields') && at < RED_AT)) return 'red';
    if (at < ALERT_AT) alarm = 'alert';
  }
  return alarm;
}

export function readout(ship) {
  const sys = ship?.systems ?? {};
  const systems = Object.keys(CORE).map((id) => ({ id, label: LABELS[id], share: share(sys[id]), out: Boolean(sys[id]?.out) }));
  const batteries = Object.values(ship?.batteries ?? {}).map((b) => ({
    id: b.id, kind: b.kind, heat: Math.max(0, Math.min(1, (b.heat ?? 0) / 100)), locked: Boolean(b.locked), out: Boolean(sys[`battery:${b.id}`]?.out),
  }));
  const hull = systems.length ? systems.reduce((a, s) => a + s.share, 0) / systems.length : 0;
  return {
    systems,
    shields: share(sys.shields),
    hull,
    alarm: alarmOf(ship),
    course: { yaw: ship?.course?.yaw ?? 0, pitch: ship?.course?.pitch ?? 0, throttle: ship?.course?.throttle ?? 0 },
    speed: ship?.motion?.speed ?? 0,
    bay: { phase: ship?.bay?.phase ?? 'docked', ready: ship?.bay?.ready ?? 0, fighters: ship?.bay?.fighters ?? 0 },
    batteries,
    order: ship?.last?.type ?? null,
  };
}

// The lamps on each alarm: a warship at action stations drops its white
// light and stands under red, so eyes keep the dark beyond the glass.
export function lampOf(alarm, seconds = 0) {
  if (alarm === 'red') {
    const beat = 0.5 + 0.5 * Math.cos(seconds * Math.PI * 2);
    return { white: 0.32, red: 0.55 + 0.45 * beat };
  }
  if (alarm === 'alert') return { white: 0.7, red: 0.35 };
  return { white: 1, red: 0 };
}
