// Home’s inside: the concourse, the hub every crew passes through, the
// owner’s own station brought onto the kit (the second after Projects: his
// runner’s stations/home.js, the decision
// docs/decisions/2026-12-15-the-home-station-is-the-owners-concourse.md). A hangar
// bay built for a ship its true size, the lift lobby, the atrium under its
// dome with the orrery hung in it, the cantina west, the garden east, the
// observation gallery and the Home screen straight ahead, the hull round
// them. Its rooms are all its own (`plan`: no spine under it), and it stages
// them itself (`staged`): its light is its own lamps, its sun through the
// mouth and the glass, and what its metal shows is each room’s own cube
// (home/homeScene.js; home/station/). Its ships land in its own hangar
// (`berth`), and its hull is its bay on the map (`hull`). Pure: the rooms,
// the doorways, the pads, the panels and where the things to do stand are
// home/station/home/plan.js’s, the dock’s frame.
//
//   orreryPlace(at, centre, r) → [x, z]   where a world hangs about an orrery’s middle: on the ring of radius
//     r, on the bearing it has from its star on the map (at, centre: the map’s [x, y, z]); the course
//     console’s sheet reads its bearings so (homeCourse.js)
//   POSTCARDS: the postcards from the worlds, a thing to find each (station/home/data.js’s)
//   postcardsOf() → [{ id, world, room, line, x, y, z, stand: [x, z] }] where each lies (y its table’s top) and
//     where you stand to read it, the dock’s frame
//   (and the station’s `todo`, places/homeDo.js’s shape: set a course at the console, its sheet homeSheets.jsx’s
//   Course on homeCourse.js; meet five of the regulars; order at the bar, its sheet the Bar; find the postcards; look through the gallery’s telescope)
//
// What the dock’s three indoor lights give here is nothing (`grade`): the
// station has no ambient light, as his has none; each room’s exposure is his zone’s.

import { WORLDS } from '../homeCast';
import { AB, BAR_AT, BERTH, BOARD, CANTINA_SEATS, CONSOLE, DOORS, HANGAR, HULL, KINDS, PAD, POCKETS, POSTCARD_AT, POSTCARD_STAND, ROOMS, SCOPE, SCREEN, TURN, AT, readSpots, roomOf, toDock } from './station/home/plan';
import { POSTCARDS, SCOPE_SAYS } from './station/home/data';

export { POSTCARDS, SCOPE_SAYS };

export function orreryPlace(at, centre, r) {
  const dx = at[0] - centre[0];
  const dz = at[2] - centre[2];
  const l = Math.hypot(dx, dz);
  return l > 0 ? [(dx / l) * r, (dz / l) * r] : [0, r];
}

const ZONE_OF = Object.freeze(['atrium', 'cantina', 'cantina', 'cantina', 'gallery', 'gallery']);
export function postcardsOf() {
  return POSTCARDS.map((p, i) => {
    const [x, y, z] = toDock(POSTCARD_AT[i]);
    const [sx, , sz] = toDock([POSTCARD_STAND[i][0], 0, POSTCARD_STAND[i][1]]);
    return { id: p.id, world: p.world, line: p.line, room: roomOf(ZONE_OF[i]), x, y, z, stand: [sx, sz] };
  });
}

// the picture’s exposure a room, his zones’
const EXPOSURE = Object.freeze({ bay: 1, lobby: 1, hall: 1, cantina: 1.4, garden: 1, gallery: 1.3, screen: 1.25 });
const DARK = Object.freeze({ key: 0, fill: 0, ambient: 0, haze: 0, strips: 0, reflections: 1 });
const SCREEN_AT = toDock([0, SCREEN.y, SCREEN.z]);
// (the board of things to do on the lobby’s east wall, his: the dock’s west, facing into the lobby)
const BOARD_AT = toDock([BOARD.x - 0.08, BOARD.y, BOARD.z]);

// who is in it (places/homeCast.js says the shape): its regulars, someone from every world the cast
// draws on, each with one true thing about the owner’s work (src/data’s roles and projects say it: the
// test holds every line to them), and the way on for those who meet you first
const CAST = Object.freeze([
  { who: 'lumen', core: true, line: ['Every crew passes through here sooner or later.', 'He is at AWS now, building the planning tools for generative-AI data-centre capacity.', 'The page is straight on, through the far door: it plays on the wall.'] },
  { who: 'han', line: ['I fly by instinct. He wrote a Game Boy Emulator with every one of its more than five hundred opcodes, at sixty frames a second.', 'Walk up to anything on the walls and press E: it tells you more.'] },
  { who: 'gandalf', core: true, line: ['At SRC he read five hundred radar documents into knowledge graphs, nine in ten facts right.', 'Read the walls. They say what he is working on now.'] },
  { who: 'hermione', room: 'garden', line: ['He studies computer science at Northeastern: graduate AI and graduate HPC among the rest.', 'His skills are on the garden’s walls, three rows of them. I have read them twice.'] },
  { who: 'rick', core: true, line: ['At AWS his agents query Redshift over MCP and tell people their capacity data has gone stale. Finally, someone automating the nagging.', 'The screen at the end is a way through. Walk into it.'] },
  { who: 'vex', does: 'work', line: ['I trade in news. At Bose he built a log platform that took firmware debugging from hours to minutes.', 'The Projects station is the one with the workshop.'] },
  { who: 'michael', does: 'sit', line: 'At Empowerreg he built an assistant that saved every analyst four hours a week, and more. Four hours! That is a whole Friday afternoon.' },
  { who: 'brakk', room: 'bay', core: true, line: ['Mind the pad. Your ship waits on it, the size she is.', 'At Pendar he threw out a LabVIEW rig and built its whole replacement in Qt.', 'Lobby is ahead, then the hall, then the screen.'] },
  { who: 'tikk', does: 'walk', to: ['lobby', 'hall', 'cantina', 'hall', 'garden'], core: true, line: ['Can’t stop. The lift needs looking at. It always does.', 'He wrote a FUSE File System in C once. Inodes and all. I respect that.'] },
  { who: 'allen', room: 'gallery', line: ['I came for the view and stayed for the company.', 'At RTX he helped plan the move of a whole enterprise’s applications onto its Xeta Cloud.'] },
  { who: 'finn', room: 'lobby', line: ['The outposts send their regards.', 'Out there we run on DevSpace: his cloud IDE, many hands on one file at once.'] },
  { who: 'astromech', room: 'bay' },
  { who: 'saul', room: 'cantina', line: ['He got work merged into github/awesome-copilot. Thirty-nine thousand stars. That is a reference.', 'You want the Contact station: the one with the dish. Tell them I sent you.'] },
  // (Cybertron’s, since the cast’s table has its world: the Terminal’s lane, H6, which brought it, put it here last,
  // so nobody placed before it moves)
  { who: 'soundwave', line: ['The Terminal’s core is down until its three breakers are in. Soundwave: superior.', 'He wrote a Unix Shell in C: pipes, redirection, processes. Soundwave approves.'] },
]);
// (the regulars there are to meet: everyone with something to say)
const REGULARS = Object.freeze(CAST.filter((r) => r.line).map((r) => r.who));


export default Object.freeze({
  id: 'home',
  staged: true,
  // (and its ships land in its own hangar: places/hangarRun.js)
  berth: BERTH,
  // (and its hull, as the map meets it, round the bay it draws there: places/homeBays.js, homeHull.js)
  hull: HULL,
  // (and where its station stands in the dock’s frame, for the hull on the map: homeHull.js)
  stand: Object.freeze({ turn: TURN, at: AT }),
  // (his bloom against the map’s glare, as Projects’: places/dockScene.js’s glare())
  glare: 0.08,
  // (the atrium, his box: 48 by 16 under its soffit at 8.5)
  hall: Object.freeze({ kind: 'atrium', w: Math.round(AB.x1 - AB.x0), d: Math.round(AB.z1 - AB.z0), h: AB.h }),
  kinds: KINDS,
  plan: () => ({ rooms: ROOMS, doors: DOORS, pad: PAD }),
  screen: Object.freeze({ room: 'screen', x: SCREEN_AT[0], y: SCREEN_AT[1], z: SCREEN_AT[2] }),
  board: Object.freeze({ room: 'lobby', x: BOARD_AT[0], y: BOARD_AT[1], z: BOARD_AT[2], yaw: Math.PI / 2, w: BOARD.w, h: BOARD.h }),
  things({ solids, spots }) {
    solids.push(...POCKETS);
    // (his panels, each of the site’s words: where you stand to read one, the dock’s card)
    spots.push(...readSpots());
  },
  lights: Object.freeze([]),
  grade: Object.freeze({ base: DARK, rooms: Object.freeze(Object.fromEntries(Object.entries(EXPOSURE).map(([room, exposure]) => [room, Object.freeze({ ...DARK, exposure })]))) }),
  cast: CAST,
  // its crowd (places/crowdPlace.js): the cantina's seats, and the hangar's three pads, whose lines from the mouth to
  // the back wall nobody stands on; the dock's frame
  crowd: Object.freeze({
    seats: CANTINA_SEATS.map(([x, z, yaw]) => {
      const [dx, , dz] = toDock([x, 0, z]);
      return Object.freeze({ room: 'cantina', x: dx, z: dz, yaw: yaw + TURN });
    }),
    pads: HANGAR.pads.map((p) => {
      const [dx, , dz] = toDock([p.x, 0, p.z]);
      return Object.freeze({ room: 'bay', x: dx, z: dz, r: p.r });
    }),
  }),
  // its things to do (places/homeDo.js): set a course at the console by the orrery, meet the regulars, order at the
  // bar, find the postcards from the worlds; each where his station has it
  todo({ usable }) {
    const [cx, , cz] = toDock([CONSOLE[0], 0, CONSOLE[1]]);
    const [sx, , sz] = toDock([CONSOLE[0] + Math.sin(CONSOLE[2]) * 1.4, 0, CONSOLE[1] + Math.cos(CONSOLE[2]) * 1.4]);
    usable('course', 'hall', [sx, sz], [cx, cz], { verb: 'Set', sign: 'A course', sheet: 'course' });
    // (at the counter, between two stools, a step back from them)
    const [bx, , bz] = toDock([BAR_AT[0], 0, BAR_AT[1] + 0.5]);
    const [ox, , oz] = toDock([BAR_AT[0] + 1.95, 0, BAR_AT[1] + 0.5]);
    usable('bar', 'cantina', [ox, oz], [bx, bz], { verb: 'Order', sign: 'The bar', sheet: 'bar' });
    const cards = postcardsOf();
    for (const c of cards) usable(c.id, c.room, c.stand, [c.x, c.z], { verb: 'Read', sign: `A postcard from ${WORLDS[c.world]}` });
    // (his telescope in the gallery: E says what is out of the glass)
    const [tx, , tz] = toDock([SCOPE.at[0], 0, SCOPE.at[1]]);
    const [ux, , uz] = toDock([SCOPE.stand[0], 0, SCOPE.stand[1]]);
    usable('scope', 'gallery', [ux, uz], [tx, tz], { verb: 'Look', sign: 'Through the telescope' });
    return [
      { id: 'course', name: 'Set a course at the orrery', where: 'The atrium', blurb: 'The console by the orrery: pick a station or a world', by: 'use', of: 'course-set', via: 'course' },
      { id: 'regulars', name: 'Meet the regulars', where: 'All over the concourse', blurb: 'Talk to five of them', by: 'talk', of: REGULARS, need: 5 },
      { id: 'bar', name: 'Order at the bar', where: 'The cantina', blurb: 'Whatever the worlds are drinking', by: 'use', of: 'bar-order', via: 'bar' },
      { id: 'postcards', name: 'Find the postcards from the worlds', where: 'On the tables', blurb: `${cards.length} of them, one a world`, by: 'use', of: cards.map((c) => c.id), prize: 2 },
      { id: 'scope', name: 'Look through the telescope', where: 'The observation gallery', blurb: 'The worlds beyond the home system', by: 'use', of: ['scope'] },
    ];
  },
});
