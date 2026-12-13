// A station's inside as stand-in pieces: what insideScene.js draws, worked
// out from the rooms library's layout (src/lib/rooms/layout.js, of
// interior.js's graph) as plain boxes in metres, the station's own origin
// at the bay's back wall. Pure (no React, DOM or three.js).
//
// Every wall segment the walker stops at is a slab WALL thick, standing in
// its own room (a wall two rooms share is two slabs back to back); the
// doorways are gaps, the wall over a doorway a lintel. The bay's +z side,
// open to space, is no slab but the mouth's field: a pane the walker stops
// at as a wall, drawn as light. Each room has its floor, its ceiling, a
// skirting along its walls and lamp strips under its ceiling, one a 4 m
// of its long side, inset from the walls. The doors are listed for the
// scene to slide; the pad is where the ship stands.
//
// WALL, SKIRT: metres; LAMP = { w, drop, every, inset }
// piecesOf(layout, { panes }) → { floors, ceilings, walls, skirts, lamps, field, doors, pad, box }
//   panes: insideKit.js's, [{ room, x0, z0, x1, z1, y1 }]: a wall segment of theirs has its slab
//   only above y1 (a window's to space, the sky behind it) and no skirting
//   floors, ceilings, walls, skirts: [{ x0, x1, y0, y1, z0, z1, room }]  (lamps the same, `long`
//   the axis it runs along); field: { x0, x1, y0, y1, z } | null, the bay's open side;
//   doors: [{ id, x, y, z, axis, w, h }]; pad: { x, z, yaw } | null (the station's starts.rebel);
//   box: { x0, x1, z0, z1, y1 }, all of it
// inward(seg) → [nx, nz]: the unit normal of a wall segment into its room (its right, seen
//   from above with north, −z, up)

export const WALL = 0.2;
export const SKIRT = Object.freeze({ h: 0.14, d: 0.06 });
export const LAMP = Object.freeze({ w: 0.35, drop: 0.12, every: 4, inset: 1.2 });

export function inward(seg) {
  const dx = seg.x1 - seg.x0;
  const dz = seg.z1 - seg.z0;
  const l = Math.hypot(dx, dz) || 1;
  return [-dz / l, dx / l];
}

// a slab along a segment, `t` thick into its room, from y0 to y1, out `off` from the line
function slab(seg, t, y0, y1, off = 0) {
  const [nx, nz] = inward(seg);
  const xs = [seg.x0 + nx * off, seg.x1 + nx * off, seg.x0 + nx * (off + t), seg.x1 + nx * (off + t)];
  const zs = [seg.z0 + nz * off, seg.z1 + nz * off, seg.z0 + nz * (off + t), seg.z1 + nz * (off + t)];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0, y1, z0: Math.min(...zs), z1: Math.max(...zs), room: seg.room };
}

const isField = (seg, bay) => bay && seg.room === bay.id && !seg.door && Math.abs(seg.z0 - bay.box.z1) < 1e-6 && Math.abs(seg.z1 - bay.box.z1) < 1e-6;

const same = (a, b) => Math.abs(a - b) < 1e-4;
const paneOf = (panes, seg) => panes.find((p) => p.room === seg.room && same(p.x0, seg.x0) && same(p.z0, seg.z0) && same(p.x1, seg.x1) && same(p.z1, seg.z1)) ?? null;

export function piecesOf(layout, { panes = [] } = {}) {
  const bay = layout.rooms.get('bay') ?? null;
  const floors = [];
  const ceilings = [];
  const walls = [];
  const skirts = [];
  const lamps = [];
  let field = null;
  const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y1: -Infinity };
  for (const room of layout.rooms.values()) {
    const b = room.box;
    const top = room.y + room.h;
    box.x0 = Math.min(box.x0, b.x0);
    box.x1 = Math.max(box.x1, b.x1);
    box.z0 = Math.min(box.z0, b.z0);
    box.z1 = Math.max(box.z1, b.z1);
    box.y1 = Math.max(box.y1, top);
    for (const f of room.floors) floors.push({ x0: f.x0, x1: f.x1, y0: f.y - 0.1, y1: f.y, z0: f.z0, z1: f.z1, room: room.id });
    ceilings.push({ x0: b.x0, x1: b.x1, y0: top, y1: top + 0.1, z0: b.z0, z1: b.z1, room: room.id });
    // lamp strips along the long side, one a LAMP.every across the short, inset from the walls
    const long = b.x1 - b.x0 >= b.z1 - b.z0 ? 'x' : 'z';
    const [a0, a1, c0, c1] = long === 'x' ? [b.x0, b.x1, b.z0, b.z1] : [b.z0, b.z1, b.x0, b.x1];
    const across = c1 - c0;
    const n = Math.max(1, Math.floor(across / LAMP.every));
    for (let i = 0; i < n; i++) {
      const c = c0 + (across * (i + 0.5)) / n;
      const y0 = top - LAMP.drop;
      if (long === 'x') lamps.push({ x0: a0 + LAMP.inset, x1: a1 - LAMP.inset, y0, y1: top, z0: c - LAMP.w / 2, z1: c + LAMP.w / 2, room: room.id, long });
      else lamps.push({ x0: c - LAMP.w / 2, x1: c + LAMP.w / 2, y0, y1: top, z0: a0 + LAMP.inset, z1: a1 - LAMP.inset, room: room.id, long });
    }
  }
  for (const seg of layout.walls) {
    if (seg.door) continue; // (a doorway: the door's leaves stand in it)
    if (isField(seg, bay)) {
      field = { x0: Math.min(seg.x0, seg.x1), x1: Math.max(seg.x0, seg.x1), y0: seg.y0, y1: seg.y1, z: seg.z0 };
      continue;
    }
    const pane = paneOf(panes, seg);
    if (pane) {
      if (seg.y1 > pane.y1 + 1e-6) walls.push(slab(seg, WALL, Math.max(seg.y0, pane.y1), seg.y1));
      continue;
    }
    walls.push(slab(seg, WALL, seg.y0, seg.y1));
    const room = layout.rooms.get(seg.room);
    // (a skirting only where the wall comes down to the floor)
    if (room && seg.y0 <= room.y + 1e-6) skirts.push(slab(seg, SKIRT.d, seg.y0, seg.y0 + SKIRT.h, WALL));
  }
  const doors = [...layout.doors.values()].map((d) => ({ id: d.id, x: d.x, y: d.y, z: d.z, axis: d.axis, w: d.w, h: d.h }));
  const start = layout.station?.starts?.rebel;
  const pad = start ? { x: start.x, z: start.z, yaw: start.yaw ?? 0 } : null;
  return { floors, ceilings, walls, skirts, lamps, field, doors, pad, box };
}
