// The ship's own hull, seen from inside it: the fleet's 1,600 m Destroyer
// (lib/three/destroyer's loadDestroyer: the model as the hull's lane dresses it) stood round a room
// at its true size, so the bridge's windows look down the real bow. The
// room's frame is the ship's turned by nothing: bow along −z, a metre a unit.
//
//   BRIDGE_AT: where the bridge's deck origin sits in the hull's frame (metres):
//     the middle of the tower head's forward face (measured on the model: the
//     head spans y 255 … 330, its face z 496 … 503), with the room's arc of
//     windows standing clear of that face
//   offsetOf(roomAt) → [x, y, z]   where the hull's origin goes in the room (pure)
//   CLEAR: the room's z (metres) aft of which the hull is not drawn: the model's
//     own tower stands where the room is, and only what lies forward of the
//     rearmost window can be seen through the glass
//   GUNNERY_TURRET, GUNNERY_AT: the battery control room, in the foremost port turret's own stack
//     (lib/three/destroyerTurrets' HARDPOINTS), under its gun house, its viewport in the drum's forward face
//   createBow(renderer, roomAt = BRIDGE_AT, clear = CLEAR) → Promise<{ root, space, triangles, dispose() }>
//     space: an empty group in the hull's own frame (metres, bow −z, the hull's origin its own), for
//     whatever else is outside: other ships, bolts, fighters. What a lane adds to it is seen through
//     the room's glass at its true place and size, drawn after space and never clipped as the hull is;
//     the room's corner shading and its deck's mirror leave it out, as they do the hull.
//   spaceOf(room) → that group for a room built with a bow, or null (pure)
//     the hull, its materials its own copies (the room's lamps and
//     reflections are no part of it: it is lit by the room's sun, in the
//     hull's own dress), drawn behind everything in the room.

import { Group, Plane, Vector3 } from 'three';
import { loadDestroyer } from '../../lib/three/destroyer';
import { HARDPOINTS } from '../../lib/three/destroyerTurrets';
import { BRIDGE_AT, CLEAR } from './bridgePlan';

export const GUNNERY_TURRET = 'port-1';

// (both the bridge's own plan's: ./bridgePlan.js)
export { BRIDGE_AT, CLEAR };
// (the stack's top drum is 30 m across: the room's deck 7.4 m under the gun
// house, its viewport half a metre proud of the drum's forward face)
const GUN = HARDPOINTS[GUNNERY_TURRET];
export const GUNNERY_AT = Object.freeze([GUN[0], GUN[1] - 7.4, GUN[2] - 15 - 0.5 + 4.6]);
export const offsetOf = (roomAt = BRIDGE_AT) => [-roomAt[0], -roomAt[1], -roomAt[2]];

export async function createBow(renderer, roomAt = BRIDGE_AT, clear = CLEAR) {
  const root = await loadDestroyer();
  if (!root) throw new Error('Could not load the Imperial hull');
  root.name = 'Imperial hull outside';
  const own = new Map();
  const forward = [new Plane(new Vector3(0, 0, -1), clear)];
  const clipped = renderer.localClippingEnabled;
  renderer.localClippingEnabled = true;
  let triangles = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const from = Array.isArray(o.material) ? o.material : [o.material];
    const mine = from.map((m) => {
      if (!own.has(m)) {
        const copy = m.clone();
        copy.envMapIntensity = 0;
        copy.clippingPlanes = forward;
        own.set(m, copy);
      }
      return own.get(m);
    });
    o.material = Array.isArray(o.material) ? mine : mine[0];
    o.userData.outside = true;
    triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  });
  root.position.fromArray(offsetOf(roomAt));
  root.updateMatrixWorld(true);
  const space = new Group();
  space.name = 'outside-space';
  space.position.copy(root.position);
  space.renderOrder = -4;
  space.userData.outside = true;
  space.updateMatrixWorld(true);
  return {
    root,
    space,
    triangles,
    dispose() {
      renderer.localClippingEnabled = clipped;
      root.parent?.remove(root);
      space.parent?.remove(space);
      own.forEach((m) => m.dispose());
    },
  };
}

// After a room's own shadow pass is set up: the hull neither casts into the
// room's small shadow map nor takes its shadow.
export function outside(root) {
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = false;
  });
}

// The group a lane draws the fight in, for a room that has the hull round it.
export const spaceOf = (room) => room?.bow?.space ?? null;
