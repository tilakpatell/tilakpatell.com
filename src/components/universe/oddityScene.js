// The odd things near the map's two great gates, made to happen
// (sectorOddities.js says when and which; oddityLines.js what the crew say).
// It owns what spills out of the Curve Rift's portal (portalSpill.js): the
// trickle goes on by itself whenever the camera is near, the portal burping
// for each thing that comes out; an oddity throws out the thing it is about,
// opens little portals round the ship, or is only heard, and the crew remark
// on it (an event to the page's comms, `calm`: said when nothing else is).
// And the portal has a show of its own (portalShow.js): as each of its surges
// ends it spits out one of somebody's things. Only the rift has oddities.
// (The way home by the Citadel, in the map's old pocket of the Curve, had a
// spill of its own: nobody's there since the Curve is its own universe.)
//
// createOddityScene(parent, { small, level, make, emit, burp, portals, prepare, rand }) →
//   { spill, update(t, camera, ship), dispose() }
// make(kind): a ship of the fleet's. emit(e): the scene's. burp(id): that
// portal's (sectorPortals.js). portals(points): little portals opening at
// those places (setpieces.js). t: the portals' own clock (scene.js). ship:
// the flying ship ({ x, y, z, heading }) or null.

import * as THREE from 'three';
import { forward } from './orient';
import { portalById } from './portals';
import { SHOWS, surgesEnded } from './portalShow';
import { createPortalSpill } from './portalSpill';
import { THINGS, seedOf } from './portalSpillPlan';
import { createOddities } from './sectorOddities';

// what the portal throws out for each of the rift's oddities (the rest are heard, or are the little portals)
export const THROWN = Object.freeze({
  burp: Object.freeze(['box', 'mailbox', 'flask']),
  couch: Object.freeze(['couch']),
  telly: Object.freeze(['telly']),
  pickle: Object.freeze(['pickle']),
  meeseeks: Object.freeze(['meeseeks']),
  bugs: Object.freeze(['gromflomite']),
  zigerion: Object.freeze(['zigerion']),
});
// where the little portals open round the ship: [ahead, across, up], in map units
const ROUND = [
  [150, -70, 20],
  [190, 80, -25],
  [110, 20, 60],
];

export function createOddityScene(parent, { small = false, level = 'high', make, emit, burp, portals, prepare = null, rand = Math.random }) {
  const rift = portalById('rmportal');
  const spill = createPortalSpill(parent, { small, level, at: rift.at, r: rift.show ?? rift.r, make, prepare });
  const odd = createOddities({ rand });
  const queue = []; // things still to be thrown for the last oddity: [when, kind]
  let last = null;
  let spat = 0; // how many the rift's surges have spat out (the next one's dice)

  const happen = ({ zone, event, kind }, t, ship) => {
    if (zone === 'rift') {
      // (a rush comes out one after another, not all in the one frame)
      (THROWN[kind] ?? []).forEach((what, i) => queue.push([t + i * 0.45, what]));
      if (kind === 'portals' && ship) {
        const [fx, fz] = forward(ship.heading);
        portals(ROUND.map(([ahead, across, up]) => new THREE.Vector3(ship.x + fx * ahead - fz * across, ship.y + up, ship.z + fz * ahead + fx * across)));
      }
    }
    emit({ type: 'event', id: event, sub: kind, calm: true });
  };

  return {
    spill,
    update(t, camera, ship) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
      // (a surge of the rift's ended since the last frame: it spits something out. One, after a long gap)
      if (last !== null && surgesEnded(SHOWS.rift, last, t) > 0) spill.throwOut(THINGS[Math.floor(seedOf(spat++, 41) * THINGS.length)]);
      last = t;
      const e = odd.step(dt, ship);
      if (e) happen(e, t, ship);
      while (queue.length && queue[0][0] <= t) {
        spill.throwOut(queue.shift()[1]);
      }
      if (spill.update(t, camera) > 0) burp('rmportal');
    },
    dispose() {
      spill.dispose();
    },
  };
}
