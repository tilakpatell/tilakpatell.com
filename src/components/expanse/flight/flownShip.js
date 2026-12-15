// The ship the visitor flies round the map, flown here: the same hull, paint
// and parts, its own model and (the cruiser's) its crew aboard, in the
// wedge's place (./scene.js's `wear`), at the size it is beside whoever
// steps out of it (the map's units scaled back to metres, as ./walker.js
// scales the figure). It comes from the universe's face (shared/ship.js),
// loaded lazily behind the first frames, so the flight's chunk carries no
// hull; the wedge flies until it is in and its shaders are made (`warm`, the
// module's, as the walker's), and flies on where it can't be had.
//
// Its engines glow with the ship's speed and go out once it's parked; the
// crew sat aboard are put away while someone is out walking (the one who
// walks is one of them).
//
//   throttleOf(speed, drive) → 0…1: how hard the engines burn at a speed
//   PARKED: the landing's phases (./landing.js) the ship stands on the ground in
//   CHASE: how far behind it the chase camera sits, of the wedge's; chaseOf(hero): that for a ship of its size
//   createFlownShip(view, { load, warm }) → { ready: Promise<boolean> (worn, or the wedge stays),
//     kind (null until it's worn), step(dt, ship, phase), dispose() }

import { SHIP, driveOf } from './flightRules';
import { LAND } from '../../../lib/land/flight/touchdown';
import { METRE } from '../../universe/shared/foot';

export const PARKED = Object.freeze(['down', 'walk']);
// (the map's ships are about ten metres long, the wedge twelve and its wings fourteen across:
// the chase sits nearer, so the ship is as much of the picture as the wedge was)
export const CHASE = 0.72;
// (and as far back again as the ship is longer than one ship length, scale.js's SHIP_SIZE, never nearer: a ship drawn
// at its true length, a Falcon's 34.75 m or a Star Destroyer's, is framed as a ten-metre one was, not filling the view)
export const chaseOf = (hero) => CHASE * Math.max(1, Number(hero?.size) || 1);
export const throttleOf = (speed, drive = SHIP) => Math.max(0, Math.min(1, ((Number(speed) || 0) - drive.speedMin) / (drive.speedMax - drive.speedMin)));

// (nowhere to draw it: a check in Node flies the wedge)
const faceOf = () => (typeof document === 'undefined' ? Promise.resolve(null) : import('../../universe/shared/ship'));

export function createFlownShip(view, { load = faceOf, warm = () => {} } = {}) {
  let hero = null;
  let worn = null;
  let gone = false;
  let phase = null;
  let t = 0;
  const dress = () => {
    hero.park(PARKED.includes(phase));
    hero.seated(phase !== 'walk');
  };
  const ready = (async () => {
    try {
      const face = await load();
      if (!face || gone) return false;
      const got = await face.loadHeroShip({ ready: warm });
      // (the stand-in's own shaders, before it's shown)
      if (!gone) await Promise.resolve(warm(got.group)).catch(() => {});
      if (gone) {
        got.dispose();
        return false;
      }
      hero = got;
      worn = view.wear(hero.group, { scale: 1 / METRE, rest: LAND.rest, chase: chaseOf(hero) });
      dress();
      // (its own model is another shape than the stand-in's: stood on the ground again)
      hero.whole.then((ok) => {
        if (!ok || gone) return;
        worn.fit();
        dress();
      });
      return true;
    } catch {
      return false; // (none to be had: the wedge flies on)
    }
  })();

  return {
    ready,
    get kind() {
      return hero?.kind ?? null;
    },
    step(dt, ship, now) {
      const changed = now !== phase;
      phase = now;
      if (!hero) return;
      if (changed) dress();
      t += dt;
      hero.setThrottle(PARKED.includes(phase) ? 0 : throttleOf(ship.speed, driveOf(hero.kind)));
      hero.update(t);
    },
    dispose() {
      gone = true;
      worn?.off();
      worn = null;
      hero?.dispose();
      hero = null;
    },
  };
}
