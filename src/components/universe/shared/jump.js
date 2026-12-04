// Both flight scenes have the same ships and portals, but different things
// to do under cover (move to an orbit, or build an entire star system).
import { createGunPortal } from '../gunPortalFx';
import { CROSS } from '../gunPortal';
import { JUMP_FLIGHT, jumpFlight, jumpShipAt } from '../jumpFlight';
import { fireSound } from '../sounds';

export const CREW_JUMP = {
  flight: JUMP_FLIGHT,
  // Start the overlay while the ship is still approaching. A late frame
  // picks up at the ship's actual position on the timeline.
  from: (age) => age * 1000 >= CROSS.from ? Math.min(JUMP_FLIGHT, age) * 1000 : null,
  wait: 8,
};

export function createJumpDoor(parent, now = () => performance.now()) {
  let door = null;
  let path = null;
  let firedAt = 0;
  return {
    fire(kind, ship, solids) {
      door?.clear();
      path = null;
      if (kind !== 'rv' && kind !== 'cruiser') return false;
      path = jumpFlight(ship, solids);
      door ??= createGunPortal(parent);
      door.fire(ship, path.spot, kind === 'rv');
      firedAt = now();
      fireSound(kind);
      return true;
    },
    // This is a fixed, swept path. The physics frame's 50 ms safety cap
    // would stretch it to several seconds on a slow display.
    get age() {
      return Math.min(JUMP_FLIGHT, (now() - firedAt) / 1000);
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
