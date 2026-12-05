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
  let pausedAt = null;
  return {
    fire(kind, ship, solids) {
      door?.clear();
      path = null;
      if (kind !== 'rv' && kind !== 'cruiser') return false;
      path = jumpFlight(ship, solids);
      door ??= createGunPortal(parent);
      door.fire(ship, path.spot, kind === 'rv');
      firedAt = pausedAt ?? now();
      fireSound(kind);
      return true;
    },
    // Count slow frames at their actual duration but leave an offline menu
    // or hidden tab out of the trip. The galaxy keeps this clock running
    // after the door clears while the next system is being built.
    setPaused(paused) {
      if (paused && pausedAt === null) pausedAt = now();
      if (!paused && pausedAt !== null) {
        firedAt += now() - pausedAt;
        pausedAt = null;
      }
    },
    get age() {
      return ((pausedAt ?? now()) - firedAt) / 1000;
    },
    // (on past the mouth the ship sinks into the goo: jumpFlight.js)
    pose(age) {
      const at = Math.min(JUMP_FLIGHT, age);
      door.update(at - door.age);
      return jumpShipAt(path, age);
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
