// The Star Destroyer flown on the map holds the one ship of her hull (lib/capital/flown.js), the
// same the bridge, the batteries and the hangar hold (runtime/imperial/capital/watch.js): her wheel
// and throttle go to it as a course order from the command station, and her turns come back from
// its motion, so a course set on the bridge is her course outside and the other way round, and what
// is left of her engines slows her turn as it does aboard. Her speed stays the map's drive
// ([the decision](docs/decisions/2026-12-15-the-bridge-and-the-map-are-one-helm.md)): the throttle
// the map's drive is opened by is hers. Pure, no three.js; the scene calls `drive` once a frame
// while she is flown and the map is not frozen (the lift's decks step the ship then, never both).
//
//   holdsOne(kind) → whether the hull flown on the map holds the one ship (the Destroyer's alone)
//   destroyerShip() → a new ship made as the tour makes her (her own batteries, destroyerGuns.js),
//     so whichever asks for the holder first makes the same ship; her helm is the flown one (lib/capital/helm.js's
//     FLOWN), on the bridge and the map alike
//   createFlownHelm({ hull = 'destroyer', holder = flown(hull, destroyerShip) }) → helm
//   helm.drive(input, dt, { agility = 1 }) → { motion, throttle, thrust, strafe, hover, ship }
//     input: the map's { turn, climb, throttle, strafe, hover } (turn to the left +, climb nose up +, throttle −1 … 1,
//     strafe starboard +, hover dorsal +);
//     agility: the crew's tiers and the visitor's sensitivity, a share of the wheel (never past ±1:
//     her true turn is the most she has). A course order is given only when the map's controls move;
//     while they stay where they were after a course was set elsewhere (the bridge, the officer),
//     that course is followed and `throttle` is its throttle. motion: the ship's { yawRate, pitchRate }
//     (radians a second, helm.js's), stepped here once a call on the helm's own clock.
//   helm.now → that clock, seconds: the map's whole frame, stepped in pieces of MAX_DT at most (the map
//     moves her on the whole frame, so her turn must build over it too, a slow device's long frames
//     included), and no frame past MAX_FRAME
//   helm.holder → the hull's holder

import { HULLS } from '../../../data/hulls';
import { holdsOne } from './holdsOne';
import { flown } from '../../../lib/capital/flown';
import { createShip } from '../../../lib/capital/orders';
import { effectsOf } from '../../../lib/capital/systems';
import { destroyerBatteries } from '../../../runtime/imperial/capital/destroyerGuns';

export const MAX_DT = 0.1;
export const MAX_FRAME = 1;
const EPS = 1e-6;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, Number(x) || 0));
const same = (a, b) =>
  Boolean(a && b) &&
  Math.abs((a.yaw ?? 0) - (b.yaw ?? 0)) < EPS &&
  Math.abs((a.pitch ?? 0) - (b.pitch ?? 0)) < EPS &&
  Math.abs((a.throttle ?? 0) - (b.throttle ?? 0)) < EPS &&
  Math.abs((a.strafe ?? 0) - (b.strafe ?? 0)) < EPS &&
  Math.abs((a.hover ?? 0) - (b.hover ?? 0)) < EPS;

export { holdsOne };

export const destroyerShip = () => createShip({ length: HULLS.destroyer.metres, batteries: destroyerBatteries(HULLS.destroyer.metres), flown: true });

// the wheel the map's controls ask for, as the helm takes it
const wheelOf = (input, k) => ({
  yaw: clamp(-(input?.turn ?? 0) * k, -1, 1),
  pitch: clamp((input?.climb ?? 0) * k, -1, 1),
  throttle: clamp(input?.throttle ?? 0, 0, 1),
  strafe: clamp(input?.strafe ?? 0, -1, 1),
  hover: clamp(input?.hover ?? 0, -1, 1),
});

export function createFlownHelm({ hull = 'destroyer', holder = flown(hull, destroyerShip) } = {}) {
  let now = 0;
  let given = null; // (the course this helm last gave, while it is still hers)
  let held; // (the map's controls when a course set elsewhere was found: followed till they move; undefined till first looked)
  return {
    holder,
    get now() { return now; },
    drive(input, dt, { agility = 1 } = {}) {
      let left = Math.min(Math.max(0, Number(dt) || 0), MAX_FRAME);
      const t = Math.min(left, MAX_DT);
      left -= t;
      now += t;
      const want = wheelOf(input, Math.max(0, Number(agility) || 0));
      const course = holder.ship().course;
      // (someone else set her course: at the first look, a course already under way; after, one not ours)
      if (held === undefined) held = course.yaw || course.pitch || course.throttle || course.strafe || course.hover ? want : null;
      else if (given && !same(course, given)) held = want;
      if (held && same(want, held)) given = null;
      else {
        held = null;
        if (!same(want, course)) holder.give({ type: 'course', by: 'player', station: 'command', ...want }, now);
        given = want;
      }
      let ship = holder.step(t, now);
      while (left > 1e-9) {
        const piece = Math.min(left, MAX_DT);
        left -= piece;
        now += piece;
        ship = holder.step(piece, now);
      }
      const { thrust } = effectsOf(ship.systems);
      const raw = given ? input?.throttle ?? 0 : ship.course.throttle;
      const rawStrafe = given ? (input?.strafe ?? 0) : (ship.course.strafe ?? 0);
      const rawHover = given ? (input?.hover ?? 0) : (ship.course.hover ?? 0);
      return {
        motion: ship.motion,
        throttle: thrust > 0 ? raw : 0,
        thrust,
        strafe: thrust > 0 ? clamp(rawStrafe, -1, 1) : 0,
        hover: thrust > 0 ? clamp(rawHover, -1, 1) : 0,
        ship,
      };
    },
  };
}
