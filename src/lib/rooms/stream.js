// Which of a station’s rooms stand in a scene, and which are drawn: the
// plan the Death Star’s stream (src/components/deathstar/inside/scene/
// stream.js) and a generated station’s inside (src/components/universe/
// places/insideDress.js) both keep to. A station is far too big to draw
// whole and a room behind a shut door can’t be seen, so only the rooms
// round you stand: a room is built once it is within two doors of where
// you stand (a lift ride is no door: the levels it joins are far apart),
// drawn only while you are in it or can see into it, and freed once it is
// more than four doors away (the rooms between two and four doors stay as
// they are, so stepping back and forth through a door never frees what it
// built). Pure (no three.js), on the rooms library’s layout (./layout.js).
//
//   NEAR, FAR                                  the doors away a room is built within, and freed past
//   plan(layout, here, open: (doorId) → bool, built?) → { build, show, free }   Sets of room ids
//     open: whether a doorway can be seen through at all (a leaf open the least bit, not yet
//       passable), so the room beyond is there as a door starts to slide and while it shuts
//     build: here and every room within NEAR doors, open or shut, and whatever is shown
//     show: here, the room through each of its open doors and, when the way passes an open
//       arch, one room on from that; and from a control room, the bay its windows look onto
//     free: those of `built` (an iterable of room ids; every room when absent) more than FAR
//       doors away, or reached only by lift

export const NEAR = 2; // a room this many doors away or fewer is built
export const FAR = 4; // a built room more doors away than this is freed
const TOUCH = 0.01; // walls nearer than this stand back to back (as the Death Star’s kit.js’ windowsOf has it)

const across = (door, id) => (door.a === id ? door.b : door.a);

// How many doors each room within `limit` doors of `here` is, breadth
// first, so a room comes before any further than it.
function doorsAway(layout, here, limit) {
  const away = new Map([[here, 0]]);
  const queue = [here];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    const n = away.get(id);
    if (n === limit) continue;
    for (const doorId of layout.rooms.get(id).doors) {
      const next = across(layout.doors.get(doorId), id);
      if (away.has(next) || !layout.rooms.has(next)) continue;
      away.set(next, n + 1);
      queue.push(next);
    }
  }
  return away;
}

// A doorway shows the room beyond it and nothing past: the next door is
// a slot seen at an angle across that room. An arch is a whole wall
// open (a bay’s mouth, a shaft’s rim), so a look that passes one, either
// door of the two, carries on into the room after.
function inSight(layout, here, open) {
  const show = new Set([here]);
  for (const first of layout.rooms.get(here).doors) {
    const d1 = layout.doors.get(first);
    const room = across(d1, here);
    if (!layout.rooms.has(room) || !open(first)) continue;
    show.add(room);
    for (const second of layout.rooms.get(room).doors) {
      const d2 = layout.doors.get(second);
      const beyond = across(d2, room);
      if (second === first || !layout.rooms.has(beyond) || (d1.kind !== 'arch' && d2.kind !== 'arch')) continue;
      if (open(second)) show.add(beyond);
    }
  }
  for (const id of baysSeenFrom(layout, layout.rooms.get(here))) show.add(id);
  return show;
}

// A control room has windows in each of its walls that a bay’s wall
// backs onto (kit.js’ windowsOf cuts them in both), so from inside it the
// bay is in sight whatever its door. Only that way: from the deck the
// office is a few lit panes high on a wall, too little to draw a room
// for, so the bay lights them itself.
function baysSeenFrom(layout, room) {
  if (room.kind !== 'control') return [];
  const c = room.box;
  const meet = (p, q) => p.some((a) => q.some((b) => Math.abs(a - b) < TOUCH));
  const seen = [];
  for (const r of layout.rooms.values()) {
    if (r.kind !== 'hangar') continue;
    const b = r.box;
    const alongX = meet([c.z0, c.z1], [b.z0, b.z1]) && c.x0 < b.x1 && b.x0 < c.x1;
    const alongZ = meet([c.x0, c.x1], [b.x0, b.x1]) && c.z0 < b.z1 && b.z0 < c.z1;
    if (alongX || alongZ) seen.push(r.id);
  }
  return seen;
}

export function plan(layout, here, open, built = layout.rooms.keys()) {
  const build = new Set();
  const show = new Set();
  const free = new Set();
  if (!layout.rooms.has(here)) return { build, show, free };
  const away = doorsAway(layout, here, FAR);
  for (const [id, n] of away) if (n <= NEAR) build.add(id);
  for (const id of inSight(layout, here, open)) {
    show.add(id);
    build.add(id);
  }
  for (const id of built) if (!away.has(id) && !show.has(id)) free.add(id);
  return { build, show, free };
}
