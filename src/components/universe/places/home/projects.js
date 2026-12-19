// Projects’ inside: the owner’s own station, converted one for one (the
// decision: docs/decisions/2026-12-14-the-projects-station-is-the-owners-reference.md).
// A hangar bay with the ship on pad 01, a promenade off its west wall, four
// project bays off the promenade (the Game Boy emulator, open source, GPU
// checkpoint-restart, Devspace) and the observation deck at its end, with
// the hull round them. Its rooms are all its own: no spine under it
// (home/index.js’s `plan`), and it stages them itself (`staged`): the shell
// and the kit the other stations stand in are not built here, its light is
// its own lamps and the sun through its door, and what its metal shows is
// each room’s own cube (home/projectsScene.js; home/station/). Pure: the
// rooms, the doorways and the pad are home/station/projects/plan.js’s, the
// dock’s frame.
//
// What the dock’s three indoor lights give here is nothing (`grade`): the
// station has no ambient light, as the reference has none.

import { AT, BERTH, DOORS, HANGAR, HULL, KINDS, PAD, POCKETS, ROOMS, TURN, toDock } from './station/projects/plan';

// (the hangar’s name board, on its back wall: the way into the page, as the other stations’ screens are)
const BOARD = toDock(HANGAR.board);
// the picture’s exposure a room, the reference’s own (its zones’)
const EXPOSURE = Object.freeze({ bay: 1, prom: 1, bayA: 1, bayB: 1, bayC: 1.12, bayD: 1.12, deck: 1.1 });
const DARK = Object.freeze({ key: 0, fill: 0, ambient: 0, haze: 0, strips: 0, reflections: 1 });

export default Object.freeze({
  id: 'projects',
  staged: true,
  // (and its ships land in its own hangar: places/hangarRun.js)
  berth: BERTH,
  // (and its hull, as the map meets it, round the bay it draws there: places/homeBays.js, homeHull.js)
  hull: HULL,
  // (and where its station stands in the dock’s frame, for the hull on the map: homeHull.js)
  stand: Object.freeze({ turn: TURN, at: AT }),
  // (the reference’s bloom against the map’s glare: its 0.22 on three r170 is 0.145 of what is over the line,
  // the map’s 1.8; places/dockScene.js’s glare())
  glare: 0.08,
  // (homePlan.js lays a hall on the spine where a station has no plan; this one has, and no hall)
  hall: Object.freeze({ kind: 'bay', w: HANGAR.x1 - HANGAR.x0, d: HANGAR.z1 - HANGAR.z0, h: HANGAR.h }),
  kinds: KINDS,
  plan: () => ({ rooms: ROOMS, doors: DOORS, pad: PAD }),
  screen: Object.freeze({ room: 'bay', x: BOARD[0], y: BOARD[1], z: BOARD[2] }),
  things({ solids }) {
    solids.push(...POCKETS);
  },
  lights: Object.freeze([]),
  grade: Object.freeze({ base: DARK, rooms: Object.freeze(Object.fromEntries(Object.entries(EXPOSURE).map(([room, exposure]) => [room, Object.freeze({ ...DARK, exposure })]))) }),
  cast: Object.freeze([]),
  // its crowd (places/crowdPlace.js): the hangar's three pads, whose lines from the mouth to the back wall nobody
  // stands on; the dock's frame
  crowd: Object.freeze({
    pads: HANGAR.pads.map((p) => {
      const [dx, , dz] = toDock([p.x, 0, p.z]);
      return Object.freeze({ room: 'bay', x: dx, z: dz, r: p.r });
    }),
  }),
});
