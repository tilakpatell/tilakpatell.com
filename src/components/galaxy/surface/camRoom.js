// Which room an inside camera keeps in. A zone's `rooms` are boxes ([x, z,
// hw, hd, floor, ceiling], relative to the zone) and the camera is held
// inside one, so it never sees through a wall. Held to the room YOU stand
// in, it could not follow you through a doorway: a step past the door line
// it was clamped to the new room's edge, 0.4 m off the lintel, on your back
// (Bespin's dining room and reactor, Jabba's hall, the Temple's wings). So
// the room is the one the camera wants to be in, when the way from you to
// there is clear (`clear`: through the doorway, not the wall beside it);
// yours otherwise. Pure.
//
//   camRoom(rooms, you, want, clear?) → a room | null
//     you, want: { x, z } in the zone's frame; you.y your feet

const holds = (x, z, y) => ([cx, cz, hw, hd, y0, y1]) => Math.abs(x - cx) <= hw && Math.abs(z - cz) <= hd && y >= y0 - 0.5 && y < y1;

export function camRoom(rooms, you, want, clear = () => true) {
  if (!rooms) return null;
  const own = rooms.find(holds(you.x, you.z, you.y)) ?? null;
  const its = rooms.find(holds(want.x, want.z, you.y)) ?? null;
  return its && its !== own && clear() ? its : own;
}
