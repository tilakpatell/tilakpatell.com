// Both flight scenes have the same ships and portals, but different things
// to do under cover (move to an orbit, or build an entire star system).
import { createGunPortal } from '../gunPortalFx';
import { CROSS } from '../gunPortal';
import { JUMP_FLIGHT, jumpFlight, jumpShipAt } from '../jumpFlight';
import { fireSound } from '../sounds';

export const CREW_JUMP = { flight: JUMP_FLIGHT, from: CROSS.from, wait: 8 };

export function createJumpDoor(parent) {
  let door = null;
  let path = null;
  return {
    fire(kind, ship, solids) {
      door?.clear();
      path = null;
      if (kind !== 'rv' && kind !== 'cruiser') return false;
      path = jumpFlight(ship, solids);
      door ??= createGunPortal(parent);
      door.fire(ship, path.spot, kind === 'rv');
      fireSound(kind);
      return true;
    },
    pose(age) {
      const at = Math.min(JUMP_FLIGHT, age);
      door.update(at - door.age);
      return jumpShipAt(path, at);
    },
    clear() {
      door?.clear();
      path = null;
    },
    dispose() {
      door?.dispose();
    },
  };
}
