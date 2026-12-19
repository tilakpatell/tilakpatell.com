// The ship the decks belong to, as the walked rooms read it: the capital
// lane's one `ship` (src/lib/capital/orders.js), held here so a room's lamps
// and consoles show the ship's real state. The rooms never change it: the
// capital lane's scene hands its ship in with `setShip` each time it steps
// it, and until it does the decks stand on a whole Destroyer of their own.
//
//   shipNow() → ship                       the ship the rooms read
//   setShip(ship)                          the capital lane's, each step (null: back to the decks' own)
//   setShip(ship, { hull, sections }?)       with the hull's sections' health and ids, when the scene has them
//   readout(ship) → reading
//     what a console prints: src/lib/capital/reading.js's read() of that ship, the one reading the
//     fight's screen prints too (#3001, ruling 7800605465); the decks' own ship reads its own whole
//     sections; nothing as a dark reading, never a throw (pure)
//   alarmOf(ship) → 'none' | 'alert' | 'red'
//     alert once any core system is under ALERT_AT of its health; red once one
//     is knocked out or the bridge or the shields are under RED_AT (pure)
//   lampOf(alarm, seconds) → { white, red }
//     how the decks' lamps stand: the white lamps' share and the red battle
//     lamps' share, the red ones pulsing once a second on red alert (pure)

import { createShip } from '../../lib/capital/orders';
import { read } from '../../lib/capital/reading';
import { createSectionHealth, sectionsOf } from '../../lib/capital/sections';
import { CORE } from '../../lib/capital/systems';
import { partsOf } from '../../lib/combat/shipParts';
import { hullOf } from '../../data/hulls';

export const ALERT_AT = 0.75;
export const RED_AT = 0.4;

let own = null;
let given = null;
let givenHull = null;
const whole = () => (own ??= createShip({ length: hullOf('destroyer').metres, fighters: 1, flown: true }));
// her hull's sections, whole: what the decks read of a ship handed in with no sections of its own
let wholeHull = null;
const ownHull = () => {
  if (wholeHull) return wholeHull;
  const sections = sectionsOf(partsOf('destroyer'));
  return (wholeHull = { hull: createSectionHealth(sections), sections: sections.hull.map((h) => h.id) });
};

export const shipNow = () => given ?? whole();
export function setShip(ship, { hull = null, sections = null } = {}) {
  given = ship ?? null;
  givenHull = given && hull && sections ? { hull, sections } : null;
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

// (a dark board: every core system at nought, nothing aboard, no alarm)
const DARK = Object.freeze({
  ship: { heading: 0, pitch: 0, speed: { value: 0, max: 0 }, turn: { ordered: 0, making: 0, max: 0 }, ordered: { turn: 0, pitch: 0, throttle: 0 },
    hull: { value: 0, max: 0 }, last: null, engines: 0, shields: { value: 0, max: 0 },
    systems: Object.keys(CORE).map((id) => ({ id, value: 0, max: 0, state: 'out' })), sections: [], alarm: 'none' },
  incoming: { foes: [], bolts: [] }, batteries: [], targets: [],
  bay: { complement: 0, ready: 0, out: 0, rows: [{ id: 'own', state: 'docked', seconds: 0 }], landing: null },
  attacks: {}, engagement: { phase: 'quiet', objective: { code: 'none', id: null }, end: null }, orders: [],
});

export function readout(ship) {
  if (!ship?.systems || !ship.helm) return DARK;
  const { hull, sections } = (ship === given && givenHull) || ownHull();
  return read({ ship, hull, sections });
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
