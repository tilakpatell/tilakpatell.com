// The others riding the Road, to the room: where you are for them, and
// which of them to draw. Pure (./riders.js draws them, ./module.js sends the
// step each frame, pages/TheRoad.jsx holds the room: towns/useTravellers.js).
//
// The Road is one line, walked a stage at a time in the stage's own frame
// (./line.js: `local` metres along it, +z), so a stage is an area of the
// room: only those in the stage you're in are listed, each `local` metres
// along it. Everyone rides the same file of walkers, so a rider isn't sent
// where the company walks but SIDE metres off it, on the verge, and each is
// drawn in a lane of their own by their id, so two at the same mark don't
// stand in each other.
//
//   ROOM: the room's options (the longest stage is 290 m, over the link's 200)
//   stepOf(here, speed) → [h, flags] for the link's pose(h, flags)
//   ridersOf(list, local, most) → the rows to draw: the nearest along the
//     road, `most` at most, each in its lane

export const ROOM = Object.freeze({ bound: 320 });
export const SIDE = 1.6; // metres off the road's middle: clear of the company's two files
export const LANE = 0.5; // and up to this much either way of it, by id
export const MOST = 6; // riders drawn at once: four draws each, inside the stage's budget

// (a figure turned by `face` looks along (sin, cos): 0 is on down the road, π back up it)
export function stepOf(here, speed = 0) {
  return [{ x: SIDE, z: here.local, face: speed < 0 ? Math.PI : 0, speed: Math.abs(speed) }, { area: here.stage }];
}

// an id as a number from −1 to 1, the same every visit
function lane(id) {
  let h = 0x811c9dc5;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return ((h >>> 0) / 0xffffffff) * 2 - 1;
}

export function ridersOf(list, local, most = MOST) {
  return [...list]
    .sort((a, b) => Math.abs(a.z - local) - Math.abs(b.z - local) || (a.id < b.id ? -1 : 1))
    .slice(0, most)
    .map((p) => ({ ...p, x: SIDE + lane(p.id) * LANE }));
}
