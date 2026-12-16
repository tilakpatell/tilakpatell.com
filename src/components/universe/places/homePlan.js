// The six home stations’ insides (the site’s own pages round the sun), as
// rooms and the things in them: what you walk out of your ship into, landed
// in a home station’s bay (homeBays.js). Each is the same spine, so the way
// is always straight ahead: the hangar bay with your ship’s pad (open to
// space at +z), the lift lobby north of it, the station’s own hall north of
// that, and the screen room at the end, where the station’s page plays on a
// wall-sized screen; walk up to it and E takes you into the page. The hall
// is the station’s own: Home’s atrium (the portrait, the holotable, the
// skills), Experience’s hall of roles (a case a role, oldest first, a
// timeline down the floor), Projects’ workshop (the Game Boy emulator’s
// console, a case a project, the bench), Résumé’s archive (its cabinets,
// the lectern, its sections on the walls), Contact’s comms room (windows to
// space, the console, the dish, a panel a channel) and Terminal’s server
// room (two rows of racks, the old terminal typing). The words on them are
// homeWords.js’s. In the rooms library’s station format (src/lib/rooms/),
// so its layout, walker, doors and paths serve it, and the kit
// (insideKit.js) lines its walls. Each station’s own (its hall’s size and
// kind, what stands in it, and any rooms of its own off the spine, its
// wings) is a file of its own, home/<id>.js (home/index.js says its shape);
// this lays it on the spine and hands it the tools. Pure.
//
//   HOME_KINDS: the room kinds (the library’s validator’s `kinds`)
//   SCREEN = { w, h, y, stand, reach }: the page’s screen, metres: its size, its middle’s height, where
//     you stand at it (out from its wall) and how far from there it opens
//   homeInteriorOf(id) → station (interior.js’s shape: rooms, doors, starts, spots), or null for
//     anything not a home station
//   planOf(station) → the same, from a station’s own file (home/index.js’s shape), or null for none
//   homeThingsOf(id, layout?) → { props, panels, spots, solids, guide }:
//     props:  [{ piece, room, x, y, z, yaw, size }]  the Meshy models (scripts/meshy-home.mjs), `size`
//             metres along the model’s own `along`, facing (sin yaw, cos yaw)
//     panels: [{ id, style, room, x, y, z, yaw, w, h, slot }]  what’s drawn on a wall or over a prop
//             (homeDress.js), its words homeWords.js’s homeCards(id)[slot].panel; style: 'plaque',
//             'portrait', 'sign', 'way', 'paper', 'crt', 'holo', 'badge', 'screen', 'floor'
//     spots:  [{ id, kind: 'read' | 'page' | 'use', room, x, z, px, pz, reach, slot, sign }]  where E opens a
//             card (read) or the page (page), or is the station’s own to answer (use: homeDo.js; its
//             `use` id, the prompt’s `verb` and `sign`, a `sheet` it opens); x, z where you stand, px, pz
//             what you face
//     todo:   the station’s things to do, its rows (homeDo.js says their shape and counts them)
//     board:  { room, x, y, z, yaw, w, h } | null  the board of them in the lobby (homeBoard.js draws it)
//     solids: the walker’s (src/lib/rooms/walker.js: { room, box }) for the props
//     guide:  [{ x0, z0, x1, z1 }] the light along the floor from the pad to the lobby’s door
//   homeSpotNear(spots, { x, z, yaw }) → the spot you’re at and facing, or null (a thing to use before
//     a thing to read, where both are at hand)

import { GRID } from './interior';
import { WALL } from './insideBuild';
import { PILLAR, TALL } from './insideKit';
import { HALLS } from './homeWords';
import { stationOf } from './home';
import { byId } from '../universes';

export const HOME_KINDS = Object.freeze(['bay', 'lobby', 'atrium', 'gallery', 'workshop', 'archive', 'comms', 'servers', 'screen']);
export const SCREEN = Object.freeze({ w: 10, h: 6.25, y: 4.6, stand: 6.5, reach: 3.2 });
const DOOR = Object.freeze({ w: 2, h: 3, wide: 4 });
const OUT = 0.82; // metres out from a room’s edge to a wall’s face (the slab, the kit’s wall units)
const PROP_OUT = 0.9; // and to a prop’s back
// (a room taller than the kit’s TALL has ribs, pillars to its ceiling standing out past the units: there a
// panel or a prop stands clear of their faces, never cut by one)
const RIB_OUT = WALL + PILLAR.d + 0.06;
const outOf = (b) => (b.h > TALL ? RIB_OUT : OUT);
const propOutOf = (b) => (b.h > TALL ? RIB_OUT + 0.08 : PROP_OUT);
const STAND = 2.3; // metres out from a panel where you stand to read it
// the board of things to do, on the lobby’s east wall: how far along it from its north end, its middle’s
// height, its size and where you stand to read it, metres
const BOARD = Object.freeze({ z: 2.6, y: 2.2, w: 2.4, h: 2.4, stand: 2 });
const READ = 1.9; // how far from there it opens

const BAY = Object.freeze({ w: 40, d: 28, h: 14 });
const LOBBY = Object.freeze({ w: 12, d: 8, h: 5 });
const ROOM = Object.freeze({ w: 16, d: 12, h: 9 }); // the screen room

export const isHome = (id) => Boolean(stationOf(id));

export const homeInteriorOf = (id) => planOf(stationOf(id));

// a station’s plan from what its file says (home/index.js’s shape): the spine, then its wings
export function planOf(station) {
  if (!station) return null;
  const { id, hall } = station;
  const rooms = [];
  const doors = [];
  const room = (rid, kind, name, x0, z0, w, d, h, more = {}) => rooms.push({ id: rid, kind, name, section: 'deck', x: x0 + w / 2, z: z0 + d / 2, w, d, y: 0, h, ...more });
  const door = (did, a, b, x, z, w = DOOR.wide, more = {}) => doors.push({ id: did, a, b, x, z, axis: 'x', w, h: DOOR.h, kind: 'slide', ...more });
  const names = HALLS[id];
  // (a station whose rooms are all its own, home/index.js’s `plan`: no spine under it)
  const own = station.plan?.() ?? null;
  if (own) {
    for (const r of own.rooms) room(r.id, r.kind, r.name, r.x0, r.z0, r.w, r.d, r.h, r.more ?? {});
    for (const d of own.doors) doors.push({ id: d.id, a: d.a, b: d.b, x: d.x, z: d.z, axis: d.axis ?? 'x', w: d.w, h: d.h ?? DOOR.h, kind: d.kind ?? 'slide' });
  }
  if (!own) spine();
  function spine() {
  room('bay', 'bay', 'Hangar bay', -BAY.w / 2, 0, BAY.w, BAY.d, BAY.h);
  room('lobby', 'lobby', 'Lift lobby', -LOBBY.w / 2, -LOBBY.d, LOBBY.w, LOBBY.d, LOBBY.h);
  door('bay-lobby', 'bay', 'lobby', 0, 0);
  const hz = -LOBBY.d - hall.d;
  // (a hall of several decks says its floors: the rooms library’s `floors`, about the room’s middle)
  room('hall', hall.kind, names.name, -hall.w / 2, hz, hall.w, hall.d, hall.h, hall.floors ? { floors: hall.floors } : {});
  door('lobby-hall', 'lobby', 'hall', 0, -LOBBY.d);
  room('screen', 'screen', names.screen, -ROOM.w / 2, hz - ROOM.d, ROOM.w, ROOM.d, ROOM.h);
  door('hall-screen', 'hall', 'screen', 0, hz);
  // (the station’s own rooms, off the spine: home/<id>.js’s wings)
  const box = (x0, z0, w, d, h) => Object.freeze({ x0, x1: x0 + w, z0, z1: z0 + d, h });
  station.wings?.({
    room,
    door: (did, a, b, x, z, { w = DOOR.w, ...more } = {}) => door(did, a, b, x, z, w, more),
    at: Object.freeze({ bay: box(-BAY.w / 2, 0, BAY.w, BAY.d, BAY.h), lobby: box(-LOBBY.w / 2, -LOBBY.d, LOBBY.w, LOBBY.d, LOBBY.h), hall: box(-hall.w / 2, hz, hall.w, hall.d, hall.h), screen: box(-ROOM.w / 2, hz - ROOM.d, ROOM.w, ROOM.d, ROOM.h) }),
    GRID,
  });
  }
  const pad = own?.pad ?? { room: 'bay', x: 0, z: BAY.d / 4 + GRID, yaw: Math.PI };
  const spots = { pad: { room: 'bay', x: pad.x, z: pad.z } };
  for (const r of rooms) if (r.id !== 'bay') spots[r.id] = { room: r.id, x: r.x, z: r.z };
  return {
    id: `home:${id}`,
    name: byId(id)?.label ?? id,
    era: 'own',
    family: 'own',
    type: 'home',
    home: id,
    size: 'middle',
    seed: hashId(id),
    kinds: station.kinds?.length ? [...HOME_KINDS, ...station.kinds] : HOME_KINDS,
    sections: { deck: 'Main deck' },
    rooms,
    doors,
    lifts: [],
    starts: { rebel: pad, imperial: pad },
    spots,
  };
}

function hashId(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// a room’s box from the plan (the layout’s, where one is given, is the same)
const boxOf = (plan, rid) => {
  const r = plan.rooms.find((x) => x.id === rid);
  return { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2, h: r.h };
};
// facing into the room from each wall
const YAW = Object.freeze({ n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 });
// a point on a wall: `t` along it (x for north and south, z for east and west), `out` metres in
function onWall(b, side, t, out) {
  if (side === 'n') return [t, b.z0 + out];
  if (side === 's') return [t, b.z1 - out];
  if (side === 'w') return [b.x0 + out, t];
  return [b.x1 - out, t];
}
const facing = (yaw) => [Math.sin(yaw), Math.cos(yaw)];

export function homeThingsOf(id, plan = homeInteriorOf(id), station = stationOf(id)) {
  if (!station || !plan) return { props: [], panels: [], spots: [], solids: [], guide: [], todo: [], board: null };
  const props = [];
  const panels = [];
  const spots = [];
  const solids = [];
  // (every room’s box by its id: the spine’s four, and the station’s own wings)
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, boxOf(plan, r.id)]));
  const H = B.hall;

  // a panel on a wall, and where you read it from
  const panel = (slot, rid, side, t, { y = 2.6, w = 3.4, h = 2.2, style = 'plaque', read = true } = {}) => {
    const [x, z] = onWall(B[rid], side, t, outOf(B[rid]));
    const yaw = YAW[side];
    panels.push({ id: `${rid}-${slot}`, style, room: rid, x, y, z, yaw, w, h, slot });
    if (read) {
      const [fx, fz] = facing(yaw);
      spots.push({ id: `${rid}-${slot}`, kind: 'read', room: rid, x: x + fx * STAND, z: z + fz * STAND, px: x, pz: z, reach: READ, slot });
    }
  };
  // a prop against a wall (or standing free, at x, z), its box to the walker
  const prop = (piece, rid, at, yaw, size, [w, d], { slot = null, plaque = null, h = 2.2, free = false } = {}) => {
    let x;
    let z;
    if (free) [x, z] = at;
    else {
      const [side, t] = at;
      [x, z] = onWall(B[rid], side, t, propOutOf(B[rid]) + d / 2);
      yaw = YAW[side];
    }
    props.push({ piece, room: rid, x, y: 0, z, yaw, size });
    const across = Math.abs(Math.sin(yaw)) > 0.5;
    const [hx, hz] = across ? [d / 2, w / 2] : [w / 2, d / 2];
    solids.push({ room: rid, box: { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0: 0, y1: h } });
    const [fx, fz] = facing(yaw);
    if (plaque) panels.push({ id: `${rid}-${slot}-plaque`, style: 'plaque', room: rid, x: x - fx * (d / 2 - 0.05), y: plaque.y, z: z - fz * (d / 2 - 0.05), yaw, w: plaque.w, h: plaque.h, slot });
    if (slot) spots.push({ id: `${rid}-${slot}`, kind: 'read', room: rid, x: x + fx * (d / 2 + 1.1), z: z + fz * (d / 2 + 1.1), px: x, pz: z, reach: READ, slot });
    return { x, z, yaw };
  };

  // (a station with a plan of its own stands on no spine: what the spine hangs in its rooms is not hung)
  const spine = !station.plan;
  const guide = [];
  if (spine) {
    // ── the bay: the station’s sign over the lobby’s door, the light along the floor to it ──
    panels.push({ id: 'bay-sign', style: 'sign', room: 'bay', x: 0, y: 8.2, z: B.bay.z0 + outOf(B.bay), yaw: 0, w: 18, h: 4.5, slot: 'sign' });
    const pad = plan.starts.rebel;
    guide.push({ x0: -0.25, z0: B.bay.z0 + 0.6, x1: 0.25, z1: pad.z - 7.5 });
    // ── the lobby: the way on, over the hall’s door ──
    panels.push({ id: 'lobby-way', style: 'way', room: 'lobby', x: 0, y: 3.95, z: B.lobby.z0 + outOf(B.lobby), yaw: 0, w: 7, h: 1.4, slot: 'way' });
    guide.push({ x0: -0.25, z0: B.lobby.z0 + 0.6, x1: 0.25, z1: B.lobby.z1 - 0.6 });
  }

  // ── the hall, the station’s own ──
  // (a thing to use, homeDo.js: where you stand, what you face, what the prompt says E does there)
  const usable = (uid, rid, [x, z], [px, pz], { verb = 'Use', sign = uid, sheet = null, reach = READ } = {}) => {
    const spot = { id: `${rid}-use-${uid}`, kind: 'use', room: rid, x, z, px, pz, reach, slot: null, use: uid, verb, sign, sheet };
    spots.push(spot);
    return spot;
  };
  const tools = { H, B, panel, prop, usable, panels, props, solids, spots, onWall, YAW, propOut: propOutOf, wallOut: outOf };
  station.things(tools);
  // ── the lobby’s directory of the site’s pages, each a step away (the design’s part G, 5): on its west wall, where
  // the station has not hung its own (homeWords.js’s `directory`, every station’s) ──
  if (spine && !panels.some((p) => p.slot === 'directory')) panel('directory', 'lobby', 'w', (B.lobby.z0 + B.lobby.z1) / 2, { y: 2.5, w: 3.4, h: 2.6 });
  // ── its things to do (homeDo.js), and their board on the lobby’s east wall (not the bay’s: by the
  // ship E is the way back aboard, dockScene.js’s BOARD) ──
  const todo = station.todo?.(tools) ?? [];
  let board = null;
  // (a station with a plan of its own says where its board hangs, `board`: { room, x, y, z, yaw, w, h })
  if (todo.length && (spine || station.board)) {
    let stand;
    if (spine) {
      const [x, z] = onWall(B.lobby, 'e', B.lobby.z0 + BOARD.z, outOf(B.lobby));
      board = { room: 'lobby', x, y: BOARD.y, z, yaw: YAW.e, w: BOARD.w, h: BOARD.h };
      stand = [x - BOARD.stand, z];
    } else {
      board = { ...station.board };
      const [fx, fz] = facing(board.yaw);
      stand = [board.x + fx * BOARD.stand, board.z + fz * BOARD.stand];
    }
    usable('board', board.room, stand, [board.x, board.z], { verb: 'Read', sign: 'Things to do' });
  }

  if (!spine) {
    // (its own way into its page: where it says its screen is, a wall it faces north to, homePlan.js’s SCREEN’s size)
    const s = station.screen;
    if (s) {
      panels.push({ id: 'screen', style: 'screen', room: s.room, x: s.x, y: s.y, z: s.z, yaw: 0, w: SCREEN.w, h: SCREEN.h, slot: 'screen' });
      spots.push({ id: 'screen', kind: 'page', room: s.room, x: s.x, z: s.z + SCREEN.stand, px: s.x, pz: s.z, reach: SCREEN.reach, slot: 'screen' });
    }
    return { props, panels, spots, solids, guide, todo, board };
  }
  // ── the screen room: the page on its north wall, two seats before it ──
  const S = B.screen;
  const sz = S.z0 + outOf(S);
  panels.push({ id: 'screen', style: 'screen', room: 'screen', x: 0, y: SCREEN.y, z: sz, yaw: 0, w: SCREEN.w, h: SCREEN.h, slot: 'screen' });
  panels.push({ id: 'screen-floor', style: 'floor', room: 'screen', x: 0, y: 0.02, z: sz + SCREEN.stand, yaw: 0, w: 2.6, h: 2.6, slot: 'screen' });
  spots.push({ id: 'screen', kind: 'page', room: 'screen', x: 0, z: sz + SCREEN.stand, px: 0, pz: sz, reach: SCREEN.reach, slot: 'screen' });
  for (const side of [-1, 1]) prop('sofa', 'screen', [side * 4.6, S.z1 - 2.6], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
  return { props, panels, spots, solids, guide, todo, board };
}

export function homeSpotNear(spots, { x, z, yaw }) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let best = null;
  let bestD = Infinity;
  for (const s of spots ?? []) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d > s.reach) continue;
    // (a thing to use is taken before a thing to read: a console with a card and a shell opens its shell)
    const rank = s.kind === 'use' ? 0 : 1;
    const had = best ? (best.kind === 'use' ? 0 : 1) : 2;
    if (rank > had || (rank === had && d >= bestD)) continue;
    const px = s.px - x;
    const pz = s.pz - z;
    const l = Math.hypot(px, pz) || 1;
    if ((px * fx + pz * fz) / l < 0.45) continue;
    best = s;
    bestD = d;
  }
  return best;
}
