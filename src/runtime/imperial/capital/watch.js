// The tour's hold on the flown ship: the one `ship` of this hull (lib/capital/flown.js), which
// station the player stands at, the ship's pose in space, and the officer's turn at command. Every
// view of this folder gives its orders here and nowhere else, so the player's keys and the officer's
// choices reach the one `order`. Pure, no three.js; the tour steps it once a frame whatever it draws.
//
//   createWatch({ hull = 'destroyer', holder = flown(hull, …), deck = TOUR_DECK }) → watch   (the Destroyer's
//     ship is made with her own batteries, ./destroyerGuns.js: eight heavy guns on the hull's real turrets)
//   watch.ship() → the ship; watch.pose → { at, yaw, pitch } (./space.js's); watch.now → its clock, seconds
//   watch.station → 'command' | 'gunnery' | 'hangar' | null   where the player stands
//   watch.spawn(id) → spawnAt's { room, x, z, yaw, station } | null; the player stands there when it
//     is a station (the lift's fallback leaves them at none)
//   watch.stand(id | null)   the station taken or left
//   watch.walk(room, x, z)   told where the player walks: a station walked away from (past REACH of
//     its spot, or out of its room) is left
//   watch.give(o) → { ok, why }   the player's order, from where they stand
//   watch.why → the last refusal's reason (null once an order is accepted)
//   watch.step(dt) → ship   the officer's decisions (every THINK seconds), the ship's step, its pose
//   watch.onStep(fn) → off   told after every step: fn({ ship, pose }) (the decks' lamps, consoles and
//     windows read the ship through this)
//   watch.fighter: the flown fighter's state while it is out (./sortieRules.js's), kept here so the
//     ship and its fighter are one picture from any view

import { HULLS } from '../../../data/hulls';
import { flown } from '../../../lib/capital/flown';
import { createShip } from '../../../lib/capital/orders';
import { destroyerBatteries } from './destroyerGuns';
import { spawnAt } from '../../../lib/capital/stations';
import { REACH, TOUR_DECK } from './deck';
import { officerOrders, THINK } from './officer';
import { stepPose } from './space';

// the Destroyer with her own guns (./destroyerGuns.js); any other hull as the rules lay it out
const shipOf = (hull) => (hull === 'destroyer' ? () => createShip({ length: HULLS.destroyer.metres, batteries: destroyerBatteries(HULLS.destroyer.metres), flown: true }) : undefined);

export function createWatch({ hull = 'destroyer', holder = flown(hull, shipOf(hull)), deck = TOUR_DECK } = {}) {
  let station = null;
  let pose = { at: [0, 0, 0], yaw: 0, pitch: 0 };
  let now = 0;
  let think = 0;
  let why = null;
  const told = new Set();
  return {
    holder,
    fighter: null,
    ship: () => holder.ship(),
    get pose() { return pose; },
    get now() { return now; },
    get station() { return station; },
    get why() { return why; },
    spawn(id) {
      const at = spawnAt(deck, id);
      station = at?.station ?? null;
      return at;
    },
    stand(id) { station = id ?? null; },
    onStep(fn) {
      told.add(fn);
      return () => told.delete(fn);
    },
    walk(room, x, z) {
      const spot = station && deck.stations?.[station];
      if (spot && (spot.room !== room || Math.hypot(x - (spot.x ?? 0), z - (spot.z ?? 0)) > REACH)) station = null;
    },
    give(o) {
      const r = holder.give({ ...o, by: 'player', station }, now);
      why = r.ok ? null : r.why;
      return r;
    },
    step(dt) {
      const t = Math.min(Math.max(0, dt), 0.1);
      now += t;
      think -= t;
      if (think <= 0) {
        think = THINK;
        for (const o of officerOrders(holder.ship(), pose, { fighter: this.fighter?.at })) holder.give({ ...o, by: 'officer' }, now);
      }
      const ship = holder.step(t, now);
      pose = stepPose(pose, ship.motion, t);
      for (const fn of told) fn({ ship, pose });
      return ship;
    },
  };
}
