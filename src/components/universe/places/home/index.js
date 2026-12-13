// The six home stations, a file each (home.js, experience.js, projects.js,
// resume.js, contact.js, terminal.js): what a station says of its own
// inside, so six sessions can build six stations without one file between
// them. homePlan.js lays each on the shared spine (the bay, the lobby, the
// hall, the screen room) and hands it the tools to place its things. Pure.
//
// A station’s file exports one frozen object:
//   id:     its station’s id (universes.js’s core ids)
//   hall:   { kind, w, d, h, floors? }   its hall on the spine: its kind (a HOME_KINDS, or one of its own
//           `kinds`), its size in even metres and its height; `floors`, where it is more than one deck (the
//           rooms library’s: [{ x, z, w, d, y }] about its middle, the ground among them)
//   kinds?: [kind]              room kinds of its own, beyond homePlan.js’s HOME_KINDS, for its wings
//   wings?({ room, door, at, GRID })   more rooms of its own, off the spine: room(id, kind, name, x0, z0,
//           w, d, h, more?) and door(id, a, b, x, z, { axis = 'x', w, h, kind }) add to the plan (the rooms
//           library’s shapes, src/lib/rooms/layout.js: `more` is a room’s other keys, floors, round, inside),
//           `at` the spine’s boxes ({ bay, lobby, hall, screen }: { x0, x1, z0, z1, h }). A wing may not
//           overlap the spine or another wing, and every room is reached by a door (the library refuses
//           it otherwise: home/index.test.js)
//   things(tools)               what stands in its rooms: homePlan.js’s tools ({ H, B, panel, prop, panels,
//           props, solids, spots, onWall, YAW, propOut, wallOut })
//   todo?(tools) → [row]        its things to do, the last property: the same tools, with `usable` to stand a
//           spot where E is the station’s own to answer; the rows’ shape is places/homeDo.js’s, at its head
//   cast?, lights?, grade?      who is in it and how it is lit: each the shape its own system gives it, said
//           at the head of that system’s pure half once it has landed (places/homeCast.js,
//           places/homeLights.js), not here
// What is drawn of a station’s own beyond its models and panels (a set piece that moves, a light, a
// figure) is its scene’s, home/<id>Scene.js, which homeDress.js finds by its name.

import home from './home';
import experience from './experience';
import projects from './projects';
import resume from './resume';
import contact from './contact';
import terminal from './terminal';

export const STATIONS = Object.freeze({ home, experience, projects, resume, contact, terminal });
export const stationOf = (id) => (Object.hasOwn(STATIONS, id) ? STATIONS[id] : null);
