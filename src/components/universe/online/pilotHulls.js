// The hit shapes of the other pilots’ ships, each made from the ship it is
// drawn as (lib/three/drawnHull.js): their own hull, in their garage build,
// in the model that has loaded for it. A pilot’s ship is built for them
// (shipModels.js), not handed out by the fleet, so its hull is made from
// their own model, once a kind, build and model, in a slice of the page’s
// spare time and never in the frame that asked. Until it is made (and for a
// ship with nothing solid to make it of) there is none, and the pilot is
// the ball round their middle they always were.
//
// createPilotHulls({ idle, maxTris }) → { of(sh) → Hull | null, dispose() }
//   sh: pilots.js’s record of a ship ({ kind, hull (its build’s key), mounted,
//   model: { group, pivot } }). The hull is in the frame of the ship’s group
//   (its own place, turn and scale left out), so it is met at
//   drawnPose(sh.model.group, sh.model.group.scale.x).

import { drawnHull } from '../../../lib/three/drawnHull';

const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 0));

export function createPilotHulls({ idle = later, maxTris = 900 } = {}) {
  const made = new Map(); // key → Hull | null
  const asked = new Set();
  let dead = false;
  const keyOf = (sh) => `${sh.kind}|${sh.hull ?? ''}|${sh.mounted ? 1 : 0}`;
  return {
    of(sh) {
      const key = keyOf(sh);
      const have = made.get(key);
      if (have !== undefined || asked.has(key) || dead) return have ?? null;
      asked.add(key);
      idle(() => {
        if (dead) return;
        let hull = null;
        // (as it sits level: the bank it flies with is the group’s turn, not the hull’s)
        const pivot = sh.model.pivot;
        const was = pivot?.rotation.clone();
        try {
          pivot?.rotation.set(0, 0, 0);
          hull = drawnHull(sh.model.group, { own: false, maxTris, name: sh.kind });
        } catch {
          hull = null; // (nothing to make one of: the ball stays)
        }
        if (was) pivot.rotation.copy(was);
        made.set(key, hull);
      });
      return null;
    },
    dispose() {
      dead = true;
      made.clear();
      asked.clear();
    },
  };
}
