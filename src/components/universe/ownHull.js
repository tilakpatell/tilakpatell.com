// Your own ship’s hull, for where a shot at you lands. Whether a laser hits
// you is the hunters’ rule (a ball round your middle, hunterRules.js’s
// SHIP_R: the fight’s balance); where it shows is here: on the plating
// nearest the bolt, of the ship as it is drawn (lib/three/drawnHull.js), so
// the spark and the scorch are on a wing or the tail and not in the air
// beside you.
//
// The hull is made from the ship’s pivot (the part that banks), in the
// pivot’s own frame, so it rides every turn of the ship with no pose to keep
// in step; once a model, and again when what is drawn under it changes (the
// stand-in swapped for the loaded ship), in a slice of the page’s spare time
// and never in the frame that asked. Until then there is none, and the
// caller’s own place for the hit stands.
//
// createOwnHull({ idle, maxTris }) → {
//   landed(model, world) → { local, normal, point, facing, size } | null:
//     `model` the ship’s ({ pivot }), `world` a Vector3 in the world where
//     the bolt was when it hit. local, normal: the point of the hull nearest
//     it and the way out from there toward the bolt, in the pivot’s frame
//     (for a mark put on the pivot); point, facing: the same in the world;
//     size: the hull’s reach in the pivot’s units (to size a mark by). The
//     vectors are reused: read them before the next call.
//   dispose() }

import * as THREE from 'three';
import { nearestOn } from '../../lib/combat/hulls';
import { drawnHull, solid } from '../../lib/three/drawnHull';

const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 0));

export function createOwnHull({ idle = later, maxTris = 900 } = {}) {
  const made = new WeakMap(); // model → { drawn (how many solid meshes it was made from), hull, asked }
  let dead = false;
  const out = { local: new THREE.Vector3(), normal: new THREE.Vector3(), point: new THREE.Vector3(), facing: new THREE.Vector3(), size: 1 };
  const P = new THREE.Vector3();
  const drawnUnder = (root) => {
    let n = 0;
    root.traverse((o) => {
      if (solid(o)) n += 1; // (what a hull is made of: a mark lying on the plating, or a glow, coming and going changes nothing)
    });
    return n;
  };
  const hullOf = (model) => {
    const pivot = model?.pivot;
    if (!pivot || dead) return null;
    const drawn = drawnUnder(pivot);
    let rec = made.get(model);
    if (!rec || rec.drawn !== drawn) {
      rec = { drawn, hull: null, asked: false };
      made.set(model, rec);
    }
    if (!rec.asked) {
      rec.asked = true;
      idle(() => {
        if (dead || made.get(model) !== rec) return;
        try {
          rec.hull = drawnHull(pivot, { own: false, maxTris, name: 'you' });
        } catch {
          rec.hull = null; // (a model with nothing to make one of: the ball stands)
        }
      });
    }
    return rec.hull;
  };
  return {
    landed(model, world) {
      const hull = hullOf(model);
      if (!hull) return null;
      const pivot = model.pivot;
      pivot.updateWorldMatrix(true, false);
      const on = nearestOn(hull, pivot.worldToLocal(P.copy(world)).toArray());
      if (!on) return null;
      out.local.fromArray(on.point);
      // out from the plating toward the bolt (straight up off it where the bolt is on it)
      out.normal.copy(P).sub(out.local);
      if (out.normal.lengthSq() < 1e-12) out.normal.set(0, 1, 0);
      out.normal.normalize();
      pivot.localToWorld(out.point.copy(out.local));
      pivot.localToWorld(out.facing.copy(out.local).add(out.normal)).sub(out.point).normalize();
      out.size = hull.radius;
      return out;
    },
    dispose() {
      dead = true;
    },
  };
}
