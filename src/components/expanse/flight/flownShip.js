// The ship the visitor flies round the map, flown here: the same hull, paint
// and parts, its own model and (the cruiser's) its crew aboard, in the
// wedge's place (./scene.js's `wear`), at the size it is beside whoever
// steps out of it (the map's units scaled back to metres, as ./walker.js
// scales the figure). It comes from the universe's face (shared/ship.js),
// loaded lazily behind the first frames, so the flight's chunk carries no
// hull; the wedge is hidden as it starts and nothing is shown until the
// ship's own model is mounted and its shaders made (`warm`, the module's, as
// the walker's): never the wedge, nor the built hull turning into the model.
// A model that never comes leaves the built hull to fly. A Destroyer must
// have the actual hull and bay, so the flight waits on the berth and both
// models before revealing it.
//
// Its engines glow with the ship's speed and go out once it's parked; the
// crew sat aboard are put away while someone is out walking (the one who
// walks is one of them).
//
//   throttleOf(speed, drive) → 0…1: how hard the engines burn at a speed
//   PARKED: the landing's phases (./landing.js) the ship stands on the ground in
//   CHASE: how far behind it the chase camera sits, of the wedge's; chaseOf(hero): that for a ship of its size
//   createFlownShip(view, { load, warm, capital }) → { ready: Promise<boolean>, whole (model ready),
//     deploy(site) (a Destroyer held over a world, with its fighter worn, or worn itself),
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

const fromBay = () => import('./arrive/fighter').then((m) => m.loadFighter());

export function createFlownShip(view, { load = faceOf, warm = () => {}, capital = null, fighter = fromBay } = {}) {
  let pending = null;
  let hero = null;
  let worn = null;
  let site = null;
  let launched = null;
  let pilot = null;
  let gone = false;
  let phase = null;
  let t = 0;
  // The site can arrive before or after the GLB. Keep one promise for
  // callers that started waiting before the terrain worker answered.
  let deployment = null;
  let placed;
  const atSite = capital ? new Promise((resolve) => { placed = resolve; }) : null;
  view.hideStandIn?.(); // (the wedge never shown first: the ship's own model, or the wedge back only if no ship comes)
  const dress = () => {
    hero.park(site?.mode !== 'hover' && PARKED.includes(phase));
    hero.seated(phase !== 'walk');
  };
  const mount = () => {
    const hold = site?.mode === 'hover' ? { site } : {};
    worn = view.wear(hero.group, { scale: 1 / METRE, rest: LAND.rest, chase: chaseOf(hero), ...hold });
    dress();
  };
  let asked = null; // (the kind loaded: a Destroyer's wedge stays hidden, it must have its own hull)
  const ready = (async () => {
    try {
      const face = await load();
      if (!face || gone) return false;
      pending = await face.loadHeroShip({ ready: warm, ...(capital ? { kind: 'destroyer' } : {}) });
      if (gone || !pending) return false;
      asked = pending.kind;
      // Every ship is shown as itself or not at all (the owner, 2026-12-16: “the underlying ship loads before the
      // actual ship loads”): the wedge is hidden and the built hull never worn till its own model is mounted over it
      // (loadHeroShip's `whole`, its shaders made by `warm`). A Destroyer must have its model; another ship whose
      // model never comes flies on its built hull, warmed first.
      const whole = await pending.whole;
      if (gone) return false;
      if (pending.kind === 'destroyer' && !whole) return false;
      if (!whole) {
        const group = pending.group;
        await Promise.resolve().then(() => warm(group)).catch(() => {});
        if (gone) return false;
      }
      hero = pending;
      pending = null;
      if (!capital) mount();
      return true;
    } catch {
      return false;
    } finally {
      pending?.dispose();
      pending = null;
    }
  })();
  // (no ship to be had at all: the wedge flies, as it always could)
  ready.then((ok) => {
    if (!ok && !gone && !capital && asked !== 'destroyer') view.showStandIn?.();
  });

  const release = () => {
    pilot?.off();
    launched?.dispose();
    launched = pilot = null;
    worn?.off();
    worn = null;
  };
  const attach = async () => {
    if (site.mode === 'hover') {
      const got = await fighter();
      if (!got) return false;
      if (gone) {
        got.dispose();
        return false;
      }
      launched = got;
      await warm(got.group);
    }
    if (!(await ready) || gone) return false;
    mount();
    if (launched) {
      launched.park(true);
      pilot = view.wear(launched.group, { scale: 1 / METRE, rest: LAND.rest, chase: CHASE });
    }
    return true;
  };
  return {
    ready,
    whole: ready.then((ok) => ok && !gone ? atSite ?? hero.whole : false),
    deploy(berth) {
      if (!capital || gone || !berth) return Promise.resolve(false);
      if (!deployment) {
        site = berth;
        deployment = attach().catch(() => false).then((ok) => {
          if (!ok) release();
          placed(ok);
          return ok;
        });
      }
      return deployment;
    },
    get chase() {
      return capital && !hero ? undefined : chaseOf(hero);
    },
    get kind() {
      return pilot ? 'tie' : worn ? hero.kind : null;
    },
    step(dt, ship, now) {
      const changed = now !== phase;
      phase = now;
      launched?.park(PARKED.includes(phase) || ship.engines === false);
      if (!hero) return;
      if (changed) dress();
      t += dt;
      hero.setThrottle(site?.mode === 'hover' ? 0 : PARKED.includes(phase) ? 0 : throttleOf(ship.speed, driveOf(hero.kind)));
      hero.update(t);
    },
    dispose() {
      gone = true;
      placed?.(false);
      release();
      pending?.dispose();
      pending = site = null;
      hero?.dispose();
      hero = null;
    },
  };
}
