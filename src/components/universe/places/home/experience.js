// Experience’s inside: the hall of roles, the owner’s own station brought onto
// the kit (the third after Projects and Home: his runner’s
// stations/experience.js; the decision
// docs/decisions/2026-12-17-the-experience-station-is-the-owners-hall-of-roles.md).
// A hangar bay built for a ship its true size, the lobby, the nave 32 m up
// between six alcoves (a role each, the oldest by the lobby, west and east in
// turn: its case, its dais with a working model, its plaque), the crossing
// with the lectern of three questions, the rotunda east with the timeline
// wound up, the instrument room west, the screen straight on, the hull
// round them. Its rooms are all its own (`plan`: no spine under it), and it
// stages them itself (`staged`): its light is its own lamps, a rig a room
// (the nave’s by the pair of alcoves you stand between), and what its metal
// shows is each room’s own cube (home/experienceScene.js; home/station/).
// Its ships land in its own hangar (`berth`). Pure: the rooms, the doorways,
// the pads and where what is read and used stands are
// home/station/experience/plan.js’s, the dock’s frame.
//
// Who is in it (`cast`, places/homeCast.js’s shape): the museum-goers the hall
// had before it was his, each where his rooms have the like of where they
// stood (the school party before the third alcove, two sat on his sofas in
// the crossing, the rest placed by the seed in their rooms); the docent is the
// scene’s own, the tour’s guide (experience/docent.js). What there is to do
// (`todo`, places/homeDo.js’s shape): the passport stamped at each alcove’s
// case (its card read), the docent’s tour followed (the scene reports each
// alcove it shows you, experience/tour.js’s shownTo), and three questions at
// his lectern in the crossing (home/experienceSheets.jsx, experience/quiz.js).
//
//   museum() → the hall as the docent’s round reads it (experience/tour.js’s tourOf), the dock’s frame:
//     { alcoves: [{ i, sx, zc, x, z }], crossing: { z0, z1, z } }
//   ROLES: how many roles (an alcove each)
//
// What the dock’s three indoor lights give here is nothing (`grade`): the
// station has no ambient light, as his has none; each room’s exposure is his zone’s.

import { roles } from '../../../../data/roles';
import { BERTH, BOARD, DOORS, KINDS, LECTERN, MU, NB, PAD, POCKETS, ROOMS, SCREEN, alcove, readSpots, toDock } from './station/experience/plan';

export const ROLES = roles.length;

export function museum() {
  const alcoves = Array.from({ length: 6 }, (_, i) => {
    const a = alcove(i);
    const [x, , z] = toDock([a.cx, 0, a.zc]);
    return { i, sx: Math.sign(x), zc: z, x, z };
  });
  const [, , z0] = toDock([0, 0, NB.z1]);
  const [, , z1] = toDock([0, 0, MU.cross]);
  return { alcoves, crossing: { z0, z1, z: (z0 + z1) / 2 } };
}

// the picture’s exposure a room, his zones’
const EXPOSURE = Object.freeze({ bay: 1.12, lobby: 1.15, hall: 1.3, rotunda: 1.3, instruments: 1.3, screen: 1.25 });
const DARK = Object.freeze({ key: 0, fill: 0, ambient: 0, haze: 0, strips: 0, reflections: 1 });
const SCREEN_AT = toDock([0, SCREEN.y, SCREEN.z]);
// (the board of things to do on the lobby’s east wall, his: the dock’s west, facing into the lobby)
const BOARD_AT = toDock([BOARD.x - 0.08, BOARD.y, BOARD.z]);
// (in the dock’s frame, a point of his: his x and z)
const at = (x, z) => {
  const [dx, , dz] = toDock([x, 0, z]);
  return [dx, dz];
};
// (his yaw, facing (sin, cos) in his frame, as the dock’s: the station turned half round)
const yawOf = (his) => his + Math.PI;

export default Object.freeze({
  id: 'experience',
  staged: true,
  // (and its ships land in its own hangar: places/hangarRun.js; its hull on the map waits for the map’s side,
  // universe/homeHull.js, so the map still hangs its bay under the old body)
  berth: BERTH,
  // (his bloom against the map’s glare, as Projects’ and Home’s: places/dockScene.js’s glare())
  glare: 0.08,
  // (the nave, his box: 32 by 32 under 10 at the aisles)
  hall: Object.freeze({ kind: 'gallery', w: Math.round(NB.x1 - NB.x0), d: Math.round(NB.z1 - NB.z0), h: NB.h }),
  kinds: KINDS,
  plan: () => ({ rooms: ROOMS, doors: DOORS, pad: PAD }),
  screen: Object.freeze({ room: 'screen', x: SCREEN_AT[0], y: SCREEN_AT[1], z: SCREEN_AT[2] }),
  board: Object.freeze({ room: 'lobby', x: BOARD_AT[0], y: BOARD_AT[1], z: BOARD_AT[2], yaw: Math.PI / 2, w: BOARD.w, h: BOARD.h }),
  things({ solids, spots }) {
    solids.push(...POCKETS);
    // (his cases, plaques, marks and panels of tools, each of the site’s words: where you stand to read one)
    spots.push(...readSpots());
  },
  lights: Object.freeze([]),
  grade: Object.freeze({ base: DARK, rooms: Object.freeze(Object.fromEntries(Object.entries(EXPOSURE).map(([room, exposure]) => [room, Object.freeze({ ...DARK, exposure })]))) }),
  // ── who is in it (places/homeCast.js): museum-goers; every line about the work is the roles’ data’s ──
  cast() {
    const old = [...roles].reverse();
    const python = roles.filter((r) => r.stack.includes('Python')).length;
    // (the school party before the third alcove, his west, between the spine and its case: as it stood before, its
    // yaws the dock’s, turned to the alcove)
    const party = alcove(2).zc;
    return [
      {
        who: 'mcgonagall',
        at: at(-2.4, party + 0.4),
        yaw: 1.9,
        core: true,
        line: [`Stay together, please. ${roles.length} roles, the oldest by the lobby.`, 'Read each plaque before you move on. There are questions at the lectern by the screen’s door.'],
      },
      { who: 'harry', at: at(-3.6, party - 0.9), yaw: Math.PI / 2, line: `The first one is ${old[0].company}’s. The radar on its dais goes round.` },
      { who: 'hermione', at: at(-4.2, party + 0.9), yaw: Math.PI / 2, core: true, line: ['Every plaque here says what the Experience page says. I checked.', 'Press E at the case by an alcove’s mouth: it stamps your passport.'] },
      { who: 'ackbar', line: `The newest role is nearest the screen: ${roles[0].company}.` },
      { who: 'twilek', line: [`${old[0].company} was the first: ${old[0].summary}`, 'Follow the droid. It stops at each alcove, oldest first.'] },
      { who: 'dwight', core: true, line: `The rotunda has the whole timeline, ${roles.length} roles, wound up round a column of light.` },
      // (sat on his two sofas in the crossing, either side of the screen’s door, as they sat before)
      { who: 'michael', does: 'sit', at: at(10.4 - 0.85, 41.5 - 0.12), yaw: yawOf(Math.PI), line: 'Best seat in the museum. Right by the screen.' },
      { who: 'stanley', does: 'sit', at: at(-10.4 + 0.85, 41.5 - 0.12), yaw: yawOf(Math.PI), line: 'Three questions at the lectern. Answered them. Eventually.' },
      { who: 'pam', does: 'walk', to: ['hall', 'rotunda', 'hall', 'instruments'], line: 'The medallions in the rotunda go up in order. The newest is at the top.' },
      { who: 'jim', room: 'instruments', line: `Each role’s tools are on these walls. ${python} of the ${roles.length} list Python.` },
      { who: 'bith', room: 'rotunda', line: 'The light comes straight down through the dome’s eye onto the timeline.' },
      { who: 'lobot', room: 'instruments', does: 'work' },
      { who: 'rodian', room: 'lobby', line: 'The hall of roles is straight ahead. The screen is at its far end.' },
      { who: 'gonk', room: 'lobby' },
      { who: 'mousedroid', room: 'bay' },
    ];
  },
  // ── what there is to do (places/homeDo.js) ──
  todo({ usable }) {
    const [lx, lz] = at(...LECTERN.at);
    const [sx, sz] = at(...LECTERN.stand);
    usable('questions', 'hall', [sx, sz], [lx, lz], { verb: 'Answer', sign: 'Three questions', sheet: 'questions' });
    return [
      { id: 'passport', name: 'Stamp your passport', where: 'The nave', blurb: 'Press E at the case by each alcove’s mouth', by: 'read', of: Array.from({ length: ROLES }, (_, i) => `role${i}`), prize: 2 },
      { id: 'tour', name: 'Follow the docent', where: 'The nave', blurb: 'Keep a few steps behind the droid while it shows you three alcoves', by: 'find', of: Array.from({ length: ROLES }, (_, i) => `tour-${i}`), need: 3 },
      { id: 'questions', name: 'Answer three questions', where: 'The lectern in the crossing, by the screen’s door', blurb: 'Each is on the hall’s walls', by: 'win', of: 'questions', via: 'questions' },
    ];
  },
});
