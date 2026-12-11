// Where a station's inside is dressed: its kit (the MegaKit's pieces, scripts/
// inside-megakit.mjs, and the Meshy pad, stalls and bar) laid along its rooms
// (interior.js's graph, the rooms library's layout), worked out from
// insideBuild.js's walls in metres, for insideDress.js to draw. Pure (no
// React, DOM or three.js).
//
// Along each stretch of wall that comes down to the floor (a run: from a
// corner or a door's jamb to the next), units stand side by side on the
// slab's face, as near 4 m wide as divides the run: `wall` at eye level,
// BASE high, and one row of `panel` above it, UPPER at most (none on the
// low tier); the plain wall shows above that (rows to a hangar's ceiling
// read as a wall of lockers). Its floors are `floor` tiles and its ceiling
// `ceiling` tiles, as near 4 m square as divide them, just over the slab and
// just under it. A room's corners have a `pillar`, stacked to
// its height, and a room taller than TALL a pillar at every second joint
// of its units too, ribs to its ceiling (not on the low tier); each door a `doorway` on both its faces, a little
// wider and taller than the gap (by the family's `opening`, the share of a
// model's width and height its hole is), and the door's own leaves (two a
// door, insideDress.js slides them). An observation deck's walls to space
// are `window` units, with the slab cut away behind them up to their top
// (`panes`) and a `rail` in front; the bay has a rail along its open side
// and the `pad` under the ship (a rail in units, as near 4 m as divide it). The props stand against walls with room
// in front of them, their kinds the room's (PROPS), the station's seed
// choosing the walls and the order.
//
// An item is { piece, room, x, y, z, yaw, w, h, d, fit }: its foot's middle
// in metres, its face turned to `yaw` (+z turned by yaw about y: facing
// (sin yaw, cos yaw)), filling w × h × d ('fill': stretched to it, as the
// wall's pieces are) or the most of it its shape allows ('contain': one
// scale, its back to the back of the box, as a prop is). Every item stands
// in its room (`room`), so the stream draws a room's with it.
//
//   BASE, UPPER, TALL, UNIT, PILLAR, DEPTH, RAIL_IN, PAD, PAD_H, DECK, PROPS, OPENING, TILE_Y, SPACE_KINDS
//   kitOf(layout, { tier, seed, family }) → { items, solids, panes }
//     solids: the walker's (src/lib/rooms/walker.js), what stands out from the walls and the
//       props, with `room`; panes: [{ room, x0, z0, x1, z1, y1 }] the wall segments cut away
//       from the floor to y1 (insideBuild.js's piecesOf leaves their slab out below it)
//   footprint(item) → { x0, x1, z0, z1 }   the box an item stands in, seen from above

import { inward, WALL } from './insideBuild';
import { seeded } from '../../../lib/seeded';

export const BASE = 3; // metres: the eye-level row's height
export const UPPER = 2.5; // metres: the row of panels over it, at most (the kit's tops are 2 m: not stretched past a quarter more)
export const TALL = 8; // metres: a room taller has ribs, pillars to its ceiling between its units
export const UNIT = 4; // metres: a unit's width, as near as a run divides
// metres: a pillar's width along its wall and its depth out from it (the kit's column, deeper than wide)
export const PILLAR = Object.freeze({ w: 0.5, d: 0.95 });
export const RAIL_IN = 0.5; // metres: a rail in from the open side or the windows
const RAIL_KEEP = 0.3; // metres: the depth a rail keeps the walker off, from its outer side
export const PAD = 18; // metres: the pad's side at most (the bay's depth may make it less)
export const PAD_H = 1.2; // metres: the pad's height, most of it under the floor: its deck stands just over it
// the share of a family's pad's height its deck is at (scripts/inside-kit.mjs), so the deck is level with the floor
export const DECK = Object.freeze({ own: 0.68, rm: 0.81, sw: 0.84 });
// how far each piece stands out from the slab's face (the kit's, its body behind its face pressed to half)
export const DEPTH = Object.freeze({ wall: 0.6, panel: 0.4, window: 0.35, doorway: 0.5, rail: 0.08, leaf: 0.12 });
// the share of a doorway's width its hole is, and of its height the hole's top, the kit's model's
// (every family's the same), measured from its triangles (scripts/inside-kit.mjs): a doorway is made
// that much bigger than its door
export const OPENING = Object.freeze({ own: [0.56, 0.7], rm: [0.56, 0.7], sw: [0.56, 0.7] });
// metres: a floor's tiles over its slab, a ceiling's under its
export const TILE_Y = 0.015;
// a prop's box, w × d (its height its own), and the rooms it stands in, how many
const SIZE = Object.freeze({ stall: [3.2, 2.4], bar: [6, 3], terminal: [0.8, 0.62], crates: [2.6, 1.4] });
export const PROPS = Object.freeze({
  bay: [['crates', 3], ['terminal', 1]],
  lobby: [['terminal', 1]],
  concourse: [['stall', 2], ['crates', 1], ['terminal', 1]],
  exchange: [['stall', 2], ['terminal', 2]],
  bar: [['bar', 1], ['crates', 1]],
  workshop: [['crates', 3], ['terminal', 1]],
  observation: [['terminal', 1]],
  orehall: [['crates', 4]],
  foundry: [['crates', 3], ['terminal', 1]],
  greenhouse: [['crates', 2], ['terminal', 1]],
  lab: [['terminal', 3], ['crates', 1]],
  briefing: [['terminal', 2]],
  market: [['stall', 4]],
  den: [['bar', 1], ['crates', 2]],
  salvage: [['crates', 4]],
});
const CLEAR = 1.6; // metres kept clear in front of a door, either side of it
const APRON = 1.3; // metres kept clear in front of a prop, where you stand at it (spots.js's FRONT, and a body)
const EPS = 1e-6;

const len = (seg) => Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0);
const yawOf = ([nx, nz]) => Math.atan2(nx, nz);
const near = (a, b) => Math.abs(a - b) < 1e-4;

// the box an item stands in, seen from above (its yaw a quarter turn's multiple, as the grid's walls are)
export function footprint(it) {
  const across = Math.abs(Math.sin(it.yaw)) > 0.5; // (turned a quarter: its width along z)
  const hx = (across ? it.d : it.w) / 2;
  const hz = (across ? it.w : it.d) / 2;
  return { x0: it.x - hx, x1: it.x + hx, z0: it.z - hz, z1: it.z + hz };
}

// a point `t` metres along a segment, `out` metres in from its line
const along = (seg, t, out) => {
  const l = len(seg) || 1;
  const [nx, nz] = inward(seg);
  return [seg.x0 + ((seg.x1 - seg.x0) * t) / l + nx * out, seg.z0 + ((seg.z1 - seg.z0) * t) / l + nz * out];
};

// the door whose jamb an end of a segment is (another segment of its room, a doorway, ends there), or null
function jambAt(layout, seg, x, z) {
  const o = layout.walls.find((w) => w.room === seg.room && w.door && ((near(w.x0, x) && near(w.z0, z)) || (near(w.x1, x) && near(w.z1, z))));
  return o ? (layout.doors.get(o.door) ?? null) : null;
}

// the walls a room's runs are: its own, down to the floor, not a doorway, not the bay's open side
function runsOf(layout) {
  const bay = layout.rooms.get('bay');
  const runs = [];
  for (const seg of layout.walls) {
    const room = layout.rooms.get(seg.room);
    if (!room || seg.door || seg.over || seg.y0 > room.y + EPS) continue;
    if (bay && seg.room === 'bay' && near(seg.z0, bay.box.z1) && near(seg.z1, bay.box.z1)) continue;
    runs.push({ seg, room, l: len(seg), jamb0: jambAt(layout, seg, seg.x0, seg.z0), jamb1: jambAt(layout, seg, seg.x1, seg.z1) });
  }
  return runs;
}

// the kinds of room whose walls backed by no other room are windows to space: an observation deck, and a
// home station's comms room (homePlan.js)
export const SPACE_KINDS = Object.freeze(['observation', 'comms']);
// a wall to space: such a room's, backed by no other room
function toSpace(layout, run) {
  if (!SPACE_KINDS.includes(run.room.kind)) return false;
  const [nx, nz] = inward(run.seg);
  const mx = (run.seg.x0 + run.seg.x1) / 2 - nx * 0.5;
  const mz = (run.seg.z0 + run.seg.z1) / 2 - nz * 0.5;
  return !layout.roomAt?.(mx, run.room.y + 1, mz);
}

export function kitOf(layout, { tier = 'high', seed = 0, family = 'own' } = {}) {
  const items = [];
  const solids = [];
  const panes = [];
  const opening = OPENING[family] ?? OPENING.own;
  const upper = tier !== 'low';
  const runs = runsOf(layout);
  const put = (piece, room, seg, t, out, y, w, h, d, fit = 'fill') => {
    const [x, z] = along(seg, t, out + d / 2);
    const it = { piece, room: room.id, x, y, z, yaw: yawOf(inward(seg)), w, h, d, fit };
    items.push(it);
    return it;
  };
  const solid = (room, it, y1 = it.y + (it.h ?? 2)) => solids.push({ room, box: { ...footprint(it), y0: it.y, y1 } });

  // ── the walls: pillars at the corners, units between, rows above ──
  // (a door's surround overlaps the run's end at its jamb, by how much bigger than its door it is)
  const jambW = (door) => (door.w / (opening[0] || 1) - door.w) / 2;
  // (a corner's pillar is tucked into it, touching both slabs: the run that ends there stands it,
  // so each corner has one, its width along that run, and the run that starts there leaves it its depth)
  const tuck0 = WALL + PILLAR.d;
  const tuck1 = WALL + PILLAR.w;
  for (const run of runs) {
    const { seg, room } = run;
    const h = room.h;
    const space = toSpace(layout, run);
    const a = run.jamb0 ? jambW(run.jamb0) : tuck0;
    const b = run.l - (run.jamb1 ? jambW(run.jamb1) : tuck1);
    // (and none where a door's surround would reach it: a wide door's, in a narrow wall)
    if (!run.jamb1 && run.l >= tuck1 + (run.jamb0 ? jambW(run.jamb0) : 0)) {
      const stack = Math.max(1, Math.round(h / UNIT));
      for (let k = 0; k < (upper ? stack : 1); k++) put('pillar', room, seg, run.l - WALL - PILLAR.w / 2, WALL, room.y + (k * h) / stack, PILLAR.w, h / stack, PILLAR.d);
    }
    const span = b - a;
    const n = span >= UNIT * 0.6 ? Math.max(1, Math.round(span / UNIT)) : 0;
    const base = space ? Math.min(h - 0.5, UNIT) : Math.min(BASE, h);
    const rest = h - base;
    const row = upper && rest >= 1.5 ? Math.min(rest, UPPER) : 0;
    for (let i = 0; i < n; i++) {
      const t = a + (span * (i + 0.5)) / n;
      put(space ? 'window' : 'wall', room, seg, t, WALL, room.y, span / n, base, DEPTH[space ? 'window' : 'wall']);
      if (row) put('panel', room, seg, t, WALL, room.y + base, span / n, row, DEPTH.panel);
    }
    // (a tall room's ribs: a pillar to the ceiling over every second joint of its units)
    if (upper && h > TALL)
      for (let j = 2; j < n; j += 2) {
        const stack = Math.max(1, Math.round(h / UNIT));
        for (let k = 0; k < stack; k++) put('pillar', room, seg, a + (span * j) / n, WALL, room.y + (k * h) / stack, PILLAR.w, h / stack, PILLAR.d);
      }
    if (space && n) {
      panes.push({ room: room.id, x0: seg.x0, z0: seg.z0, x1: seg.x1, z1: seg.z1, y1: room.y + base });
      const l = Math.max(2, span);
      const m = Math.max(1, Math.round(l / UNIT));
      for (let i = 0; i < m; i++) put('rail', room, seg, run.l / 2 - l / 2 + (l * (i + 0.5)) / m, WALL + DEPTH.window + RAIL_IN, room.y, l / m, 1.1, DEPTH.rail);
      // (to the walker, one box the rail's length, a hand's breadth deeper than it)
      const it = { x: 0, z: 0, yaw: yawOf(inward(seg)), w: l, d: RAIL_KEEP, y: room.y, h: 1.1 };
      [it.x, it.z] = along(seg, run.l / 2, WALL + DEPTH.window + RAIL_IN + RAIL_KEEP / 2);
      solid(room.id, it);
    }
    // what stands out from the wall along the run, to the walker: one box the run's length
    if (run.l > EPS) {
      const it = { x: 0, z: 0, yaw: yawOf(inward(seg)), w: run.l, d: WALL + Math.max(DEPTH.wall, space ? DEPTH.window : 0), y: room.y, h: 2.2 };
      [it.x, it.z] = along(seg, run.l / 2, it.d / 2);
      solid(room.id, it);
    }
  }

  // ── the doors: a surround on each face, and its leaves ──
  for (const door of layout.doors.values()) {
    const [ow, oh] = opening;
    for (const id of [door.a, door.b]) {
      const room = layout.rooms.get(id);
      if (!room) continue;
      // (which way into this room: from the door's middle toward the room's)
      const toward = door.axis === 'x' ? Math.sign(room.box.z0 + room.box.z1 - 2 * door.z) : Math.sign(room.box.x0 + room.box.x1 - 2 * door.x);
      const n = door.axis === 'x' ? [0, toward] : [toward, 0];
      const d = DEPTH.doorway;
      const out = WALL + d / 2;
      items.push({ piece: 'doorway', room: id, x: door.x + n[0] * out, y: door.y ?? room.y, z: door.z + n[1] * out, yaw: yawOf(n), w: door.w / ow, h: Math.min(room.h, (door.h ?? 3) / oh), d, fit: 'fill' });
    }
  }

  // ── the floors and the ceilings: tiles, as near UNIT square as divide each ──
  const tiles = (piece, room, box, y) => {
    const nx = Math.max(1, Math.round((box.x1 - box.x0) / UNIT));
    const nz = Math.max(1, Math.round((box.z1 - box.z0) / UNIT));
    const [w, d] = [(box.x1 - box.x0) / nx, (box.z1 - box.z0) / nz];
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) items.push({ piece, room: room.id, x: box.x0 + w * (i + 0.5), y, z: box.z0 + d * (j + 0.5), yaw: 0, w, h: 0.001, d, fit: 'fill' });
  };
  for (const room of layout.rooms.values()) {
    for (const f of room.floors ?? []) tiles('floor', room, f, f.y + TILE_Y);
    tiles('ceiling', room, room.box, room.y + room.h - TILE_Y);
  }

  // ── the bay: a rail along its open side, the pad under the ship ──
  const bay = layout.rooms.get('bay');
  if (bay) {
    const z = bay.box.z1 - RAIL_IN - DEPTH.rail / 2;
    const w = bay.box.x1 - bay.box.x0 - 2 * PILLAR.d - 2;
    const m = Math.max(1, Math.round(w / UNIT));
    const x0 = (bay.box.x0 + bay.box.x1) / 2 - w / 2;
    for (let i = 0; i < m; i++) items.push({ piece: 'rail', room: 'bay', x: x0 + (w * (i + 0.5)) / m, y: bay.y, z, yaw: Math.PI, w: w / m, h: 1.1, d: DEPTH.rail, fit: 'fill' });
    solid('bay', { x: (bay.box.x0 + bay.box.x1) / 2, y: bay.y, z: bay.box.z1 - RAIL_IN - RAIL_KEEP / 2, yaw: Math.PI, w, h: 1.1, d: RAIL_KEEP });
    const pad = layout.station?.starts?.rebel;
    // (as big as fits between the bay's walls and short of the rail)
    const side = pad && Math.min(PAD, 2 * (bay.box.z1 - pad.z - RAIL_IN - 0.5), 2 * (pad.z - bay.box.z0 - 1), 2 * (pad.x - bay.box.x0 - 1), 2 * (bay.box.x1 - pad.x - 1));
    // (sunk, its deck 3 cm over the floor, what stands on the deck, its lamps and posts, over it)
    const deck = (DECK[family] ?? DECK.own) * PAD_H;
    if (pad && side > 4) items.push({ piece: 'pad', room: 'bay', x: pad.x, y: bay.y + 0.03 - deck, z: pad.z, yaw: pad.yaw ?? 0, w: side, h: PAD_H, d: side, fit: 'fill' });
  }

  // ── the props, against walls with room in front of them ──
  const rand = seeded((seed ^ 0x9e3779b9) >>> 0);
  const taken = items.filter((it) => it.piece === 'pad').map(footprint);
  const clearOfDoors = (box, room) =>
    [...layout.doors.values()].every((dd) => {
      if (dd.a !== room && dd.b !== room) return true;
      const r = dd.w / 2 + CLEAR;
      return box.x1 < dd.x - r || box.x0 > dd.x + r || box.z1 < dd.z - r || box.z0 > dd.z + r;
    });
  const free = (box) => taken.every((t) => box.x1 <= t.x0 || box.x0 >= t.x1 || box.z1 <= t.z0 || box.z0 >= t.z1);
  for (const room of layout.rooms.values()) {
    const wants = PROPS[room.kind] ?? [];
    const mine = runs.filter((r) => r.room === room && !toSpace(layout, r));
    // (the runs in the seed's order, each offering slots a prop's width apart)
    for (let i = mine.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [mine[i], mine[j]] = [mine[j], mine[i]];
    }
    for (const [piece, count] of wants) {
      const [w, d] = SIZE[piece];
      let left = count;
      for (const run of mine) {
        for (let t = PILLAR.d + w / 2 + 0.2; left && t <= run.l - PILLAR.d - w / 2 - 0.2; t += w + 0.6) {
          const it = { piece, room: room.id, x: 0, y: room.y, z: 0, yaw: yawOf(inward(run.seg)), w, h: null, d, fit: 'contain' };
          [it.x, it.z] = along(run.seg, t, WALL + DEPTH.wall + 0.1 + d / 2);
          const box = footprint(it);
          // (and the floor in front of it, where you'd stand to use it, kept clear of every other prop)
          const apron = footprint({ ...it, x: it.x + Math.sin(it.yaw) * (APRON / 2), z: it.z + Math.cos(it.yaw) * (APRON / 2), d: d + APRON });
          if (!clearOfDoors(box, room.id) || !free(apron)) continue;
          items.push(it);
          taken.push(apron);
          solid(room.id, it, room.y + 2.2);
          left--;
        }
        if (!left) break;
      }
    }
  }
  return { items, solids, panes };
}
