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
// (insideKit.js) lines its walls. Pure.
//
//   HOME_KINDS: the room kinds (the library’s validator’s `kinds`)
//   SCREEN = { w, h, y, stand, reach }: the page’s screen, metres: its size, its middle’s height, where
//     you stand at it (out from its wall) and how far from there it opens
//   homeInteriorOf(id) → station (interior.js’s shape: rooms, doors, starts, spots), or null for
//     anything not a home station
//   homeThingsOf(id, layout?) → { props, panels, spots, solids, guide }:
//     props:  [{ piece, room, x, y, z, yaw, size }]  the Meshy models (scripts/meshy-home.mjs), `size`
//             metres along the model’s own `along`, facing (sin yaw, cos yaw)
//     panels: [{ id, style, room, x, y, z, yaw, w, h, slot }]  what’s drawn on a wall or over a prop
//             (homeDress.js), its words homeWords.js’s homeCards(id)[slot].panel; style: 'plaque',
//             'portrait', 'sign', 'way', 'paper', 'crt', 'holo', 'badge', 'screen', 'floor'
//     spots:  [{ id, kind: 'read' | 'page', room, x, z, px, pz, reach, slot, sign }]  where E opens a
//             card (read) or the page (page); x, z where you stand, px, pz what you face
//     solids: the walker’s (src/lib/rooms/walker.js: { room, box }) for the props
//     guide:  [{ x0, z0, x1, z1 }] the light along the floor from the pad to the lobby’s door
//   homeSpotNear(spots, { x, z, yaw }) → the spot you’re at and facing, or null

import { GRID } from './interior';
import { WALL } from './insideBuild';
import { PILLAR, TALL } from './insideKit';
import { HALLS } from './homeWords';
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
const READ = 1.9; // how far from there it opens

// each station’s hall: its kind, its size (metres, on the grid) and height
const HALL = Object.freeze({
  home: { kind: 'atrium', w: 24, d: 16, h: 9 },
  experience: { kind: 'gallery', w: 14, d: 32, h: 7 },
  projects: { kind: 'workshop', w: 24, d: 20, h: 9 },
  resume: { kind: 'archive', w: 16, d: 20, h: 7 },
  contact: { kind: 'comms', w: 16, d: 16, h: 7 },
  terminal: { kind: 'servers', w: 16, d: 24, h: 6 },
});
const BAY = Object.freeze({ w: 40, d: 28, h: 14 });
const LOBBY = Object.freeze({ w: 12, d: 8, h: 5 });
const ROOM = Object.freeze({ w: 16, d: 12, h: 9 }); // the screen room

export const isHome = (id) => Boolean(HALL[id]);

export function homeInteriorOf(id) {
  const hall = HALL[id];
  if (!hall) return null;
  const rooms = [];
  const doors = [];
  const room = (rid, kind, name, x0, z0, w, d, h) => rooms.push({ id: rid, kind, name, section: 'deck', x: x0 + w / 2, z: z0 + d / 2, w, d, y: 0, h });
  const door = (did, a, b, x, z, w = DOOR.wide) => doors.push({ id: did, a, b, x, z, axis: 'x', w, h: DOOR.h, kind: 'slide' });
  const names = HALLS[id];
  room('bay', 'bay', 'Hangar bay', -BAY.w / 2, 0, BAY.w, BAY.d, BAY.h);
  room('lobby', 'lobby', 'Lift lobby', -LOBBY.w / 2, -LOBBY.d, LOBBY.w, LOBBY.d, LOBBY.h);
  door('bay-lobby', 'bay', 'lobby', 0, 0);
  const hz = -LOBBY.d - hall.d;
  room('hall', hall.kind, names.name, -hall.w / 2, hz, hall.w, hall.d, hall.h);
  door('lobby-hall', 'lobby', 'hall', 0, -LOBBY.d);
  room('screen', 'screen', names.screen, -ROOM.w / 2, hz - ROOM.d, ROOM.w, ROOM.d, ROOM.h);
  door('hall-screen', 'hall', 'screen', 0, hz);
  const pad = { room: 'bay', x: 0, z: BAY.d / 4 + GRID, yaw: Math.PI };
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
    kinds: HOME_KINDS,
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

export function homeThingsOf(id, plan = homeInteriorOf(id)) {
  const hall = HALL[id];
  if (!hall || !plan) return { props: [], panels: [], spots: [], solids: [], guide: [] };
  const props = [];
  const panels = [];
  const spots = [];
  const solids = [];
  const B = { bay: boxOf(plan, 'bay'), lobby: boxOf(plan, 'lobby'), hall: boxOf(plan, 'hall'), screen: boxOf(plan, 'screen') };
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

  // ── the bay: the station’s sign over the lobby’s door, the light along the floor to it ──
  panels.push({ id: 'bay-sign', style: 'sign', room: 'bay', x: 0, y: 8.2, z: B.bay.z0 + outOf(B.bay), yaw: 0, w: 18, h: 4.5, slot: 'sign' });
  const pad = plan.starts.rebel;
  const guide = [{ x0: -0.25, z0: B.bay.z0 + 0.6, x1: 0.25, z1: pad.z - 7.5 }];
  // ── the lobby: the way on, over the hall’s door ──
  panels.push({ id: 'lobby-way', style: 'way', room: 'lobby', x: 0, y: 3.95, z: B.lobby.z0 + outOf(B.lobby), yaw: 0, w: 7, h: 1.4, slot: 'way' });
  guide.push({ x0: -0.25, z0: B.lobby.z0 + 0.6, x1: 0.25, z1: B.lobby.z1 - 0.6 });

  // ── the hall, the station’s own ──
  HALL_THINGS[id]({ H, panel, prop, panels, props, solids, spots });

  // ── the screen room: the page on its north wall, two seats before it ──
  const S = B.screen;
  const sz = S.z0 + outOf(S);
  panels.push({ id: 'screen', style: 'screen', room: 'screen', x: 0, y: SCREEN.y, z: sz, yaw: 0, w: SCREEN.w, h: SCREEN.h, slot: 'screen' });
  panels.push({ id: 'screen-floor', style: 'floor', room: 'screen', x: 0, y: 0.02, z: sz + SCREEN.stand, yaw: 0, w: 2.6, h: 2.6, slot: 'screen' });
  spots.push({ id: 'screen', kind: 'page', room: 'screen', x: 0, z: sz + SCREEN.stand, px: 0, pz: sz, reach: SCREEN.reach, slot: 'screen' });
  for (const side of [-1, 1]) prop('sofa', 'screen', [side * 4.6, S.z1 - 2.6], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
  return { props, panels, spots, solids, guide };
}

// what each hall holds (its words: homeWords.js’s homeCards, by slot)
const HALL_THINGS = {
  home({ H, panel, prop, panels }) {
    panel('portrait', 'hall', 'w', H.z0 + 10.5, { y: 3.4, w: 3.4, h: 4.6, style: 'portrait' });
    prop('shelf', 'hall', ['w', H.z0 + 3.6], 0, 2.4, [2.4, 1.1], { h: 3.3 });
    panel('about', 'hall', 'n', -7.6, { w: 5.2, h: 2.6 });
    panel('clock', 'hall', 'n', 7.6, { w: 5.2, h: 2.6 });
    panel('skill0', 'hall', 'e', H.z0 + 3.5, { w: 3.6, h: 2.8 });
    panel('skill1', 'hall', 'e', H.z0 + 8, { w: 3.6, h: 2.8 });
    panel('skill2', 'hall', 'e', H.z0 + 12.5, { w: 3.6, h: 2.8 });
    panel('study', 'hall', 's', -7.6, { w: 5.2, h: 2.6 });
    panel('focus', 'hall', 's', 7.6, { w: 5.2, h: 2.6 });
    const t = prop('holotable', 'hall', [-4.6, H.z0 + 7.2], 0, 2.4, [2.4, 2.4], { free: true, h: 1.2, slot: 'portrait' });
    panels.push({ id: 'hall-holo', style: 'holo', room: 'hall', x: t.x, y: 2.5, z: t.z, yaw: 0, w: 3.2, h: 1.4, slot: 'holo' });
    prop('sofa', 'hall', [-4.6, H.z0 + 11.4], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
  },
  experience({ H, panel, prop, panels }) {
    // a case a role against the walls, left and right in turn, the oldest by the lobby
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 'e' : 'w';
      const z = H.z1 - 4.5 - i * 4.6;
      prop('case', 'hall', [side, z], 0, 1.7, [1.3, 1.1], { slot: `role${i}`, h: 1.8 });
      panel(`role${i}`, 'hall', side, z, { y: 3.6, w: 3.6, h: 2, read: false });
      const [x] = onWall(H, side, z, propOutOf(H) + 0.55);
      panels.push({ id: `hall-role${i}-badge`, style: 'badge', room: 'hall', x, y: 1.45, z, yaw: YAW[side], w: 0.7, h: 0.7, slot: `role${i}` });
    }
    // the timeline down the floor, oldest by the lobby
    panels.push({ id: 'hall-timeline', style: 'floor', room: 'hall', x: 0, y: 0.02, z: (H.z0 + H.z1) / 2, yaw: 0, w: 1.4, h: H.z1 - H.z0 - 3, slot: 'timeline' });
  },
  projects({ H, panel, prop, panels }) {
    // the Game Boy emulator’s console in the middle, its words on its plinth’s face
    const c = prop('handheld', 'hall', [0, H.z0 + 9], 0, 2.6, [2.2, 2.2], { free: true, h: 2.6, slot: 'console' });
    panels.push({ id: 'hall-console-plaque', style: 'plaque', room: 'hall', x: c.x, y: 0.75, z: c.z + 1.25, yaw: 0, w: 2.6, h: 1.1, slot: 'console' });
    const cases = [['w', H.z0 + 5], ['w', H.z0 + 12.5], ['e', H.z0 + 5]];
    cases.forEach(([side, z], i) => {
      prop('case', 'hall', [side, z], 0, 1.7, [1.3, 1.1], { slot: `project${i}`, h: 1.8 });
      panel(`project${i}`, 'hall', side, z, { y: 3.7, w: 3.8, h: 2.1, read: false });
      const [x] = onWall(H, side, z, propOutOf(H) + 0.55);
      panels.push({ id: `hall-project${i}-badge`, style: 'badge', room: 'hall', x, y: 1.45, z, yaw: YAW[side], w: 0.7, h: 0.7, slot: `project${i}` });
    });
    prop('bench', 'hall', ['e', H.z0 + 13], 0, 2.6, [2.6, 1.2], { slot: 'bench', h: 1.2 });
  },
  resume({ H, panel, prop }) {
    for (const side of ['w', 'e']) for (const z of [H.z0 + 3.4, H.z1 - 3.4]) prop('cabinet', 'hall', [side, z], 0, 2.2, [2.1, 0.6], { h: 2.2 });
    prop('lectern', 'hall', [0, H.z1 - 6], 0, 1.3, [0.8, 0.7], { free: true, h: 1.3, slot: 'lectern' });
    panel('roles', 'hall', 'w', (H.z0 + H.z1) / 2, { y: 3, w: 4.6, h: 3.2, style: 'paper' });
    panel('work', 'hall', 'e', (H.z0 + H.z1) / 2, { y: 3, w: 4.6, h: 3.2, style: 'paper' });
    panel('school', 'hall', 'n', -5.6, { y: 3, w: 3.8, h: 2.6, style: 'paper' });
    panel('skills', 'hall', 'n', 5.6, { y: 3, w: 3.8, h: 2.6, style: 'paper' });
  },
  contact({ H, panel, prop }) {
    // (its east and west walls windows to space: insideKit.js’s SPACE_KINDS)
    prop('console', 'hall', [0, H.z0 + 7], 0, 2.6, [2.6, 1.2], { free: true, h: 1.4, slot: 'console' });
    prop('dish', 'hall', [-5.4, (H.z0 + H.z1) / 2], -Math.PI / 2 + 0.3, 3.2, [2.3, 2.2], { free: true, h: 3.2 });
    panel('email', 'hall', 'n', 5.6, { w: 3.6, h: 2.2 });
    panel('github', 'hall', 'n', -5.6, { w: 3.6, h: 2.2 });
    panel('linkedin', 'hall', 's', -5.6, { w: 3.6, h: 2.2 });
    panel('site', 'hall', 's', 5.6, { w: 3.6, h: 2.2 });
  },
  terminal({ H, panel, prop }) {
    // two rows of racks, an aisle between, a blank by each row’s end
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) prop('rack', 'hall', [side * 3.6, H.z1 - 4 - i * 2.4], side < 0 ? Math.PI / 2 : -Math.PI / 2, 2.2, [1.2, 1.7], { free: true, h: 2.2, slot: i === 0 && side < 0 ? 'rack' : null });
    prop('crt', 'hall', ['e', H.z0 + 4], 0, 1.8, [1.8, 1.4], { slot: 'crt', h: 1.4 });
    panel('crt', 'hall', 'w', H.z0 + 4.5, { y: 2.6, w: 5, h: 3.1, style: 'crt' });
    panel('help', 'hall', 'n', -5.6, { y: 3, w: 3.6, h: 2.4, style: 'crt' });
    panel('fetch', 'hall', 'n', 5.6, { y: 3, w: 3.6, h: 2.4, style: 'crt' });
  },
};

export function homeSpotNear(spots, { x, z, yaw }) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let best = null;
  let bestD = Infinity;
  for (const s of spots ?? []) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d > s.reach || d >= bestD) continue;
    const px = s.px - x;
    const pz = s.pz - z;
    const l = Math.hypot(px, pz) || 1;
    if ((px * fx + pz * fz) / l < 0.45) continue;
    best = s;
    bestD = d;
  }
  return best;
}
