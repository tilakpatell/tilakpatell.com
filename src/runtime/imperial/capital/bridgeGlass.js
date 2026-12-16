// The fight seen from the bridge: the enemy's ships, every bolt and every blast drawn beyond the
// bridge's own glass, round the real hull the deck lane stands outside it (../bow.js), so the
// officer at the helm sees what they order. The room's frame is the ship's (bow −z, a metre a unit,
// the bridge's deck at ../bow.js's BRIDGE_AT in the hull), so the fight, which is kept in space, is
// hung in a group that carries space into the ship's frame as she heads now: put the helm over and
// the enemy's line comes round the windows.
//
//   spaceInShip(pose, offset, group)   the group set so that a point of space, as its child, stands
//     where it is from the ship: turned back by her heading, and moved by `offset` (zero inside the
//     bow's own space, which already stands at the hull's origin)
//   createBridgeGlass({ room, fight, watch, loadFoe, tier }) → { update(dt, camera, height), dispose() } | null
//     null for a room with no bow beyond its glass. The group hangs in the deck lane's own space
//     outside (../bow.js's spaceOf(room)), which the room's corner shading and mirror already leave
//     out. What lies past the room's own far plane is not drawn.

import { Euler, Group, Quaternion, Vector3 } from 'three';
import { spaceOf } from '../bow';
import { createFightDraw } from './fightDraw';

const turn = new Euler(0, 0, 0, 'YXZ');
const back = new Quaternion();
const at = new Vector3();
const NONE = new Vector3();

export function spaceInShip(pose, offset, group) {
  // the ship's own turn in space (./outside.js's: pitch about her beam, then her yaw), undone
  back.setFromEuler(turn.set(pose.pitch, -pose.yaw, 0)).invert();
  group.quaternion.copy(back);
  group.position.copy(at.fromArray(pose.at).applyQuaternion(back).multiplyScalar(-1)).add(offset);
  return group;
}

export function createBridgeGlass({ room, fight, watch, loadFoe, tier }) {
  const hull = room?.bow?.root;
  const outside = spaceOf(room);
  if (!hull || !outside) return null;
  const space = new Group();
  space.name = 'The fight beyond the glass';
  outside.add(space);
  // (the hits on her own plating are marked on the hull the deck lane draws)
  const draw = createFightDraw({ scene: space, fight, loadFoe, tier, hull, watch, frame: space });
  return {
    space,
    update(dt, camera, height) {
      spaceInShip(watch.pose, NONE, space);
      space.updateMatrixWorld(true);
      draw.update(dt, camera, height);
    },
    dispose() {
      draw.dispose();
      space.parent?.remove(space);
    },
  };
}
