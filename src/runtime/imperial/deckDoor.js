// The doors a walker meets on the decks. A doorway two rooms share (./shipWalk.js's JOINS) is
// one door: each room draws its own leaves at the door's plane, both open together, and the
// room beyond is drawn through the opening (./doorView.js), so the walker steps through it with
// nothing to wait for and no jump. A door opens when the one walked comes within reach of it,
// and shuts once he has gone. While it stands open, the floor of the doorway itself (its apron:
// from the edge of the room's walked floor to the door's plane) is walked, and the walker
// crosses at the plane. Pure but for `slide`, which moves the leaves a room has drawn.
//
//   DOOR: { opens, reach, pass }   seconds from shut to open (and back); how near the door's
//     middle the one walked must come for it to open; how open it must stand to be walked through
//   planeOf(side) → z   the door's plane in its room's own metres (a side with none: its threshold)
//   stepOpen(open, want, dt, opens?) → 0 … 1   a door's leaves after `dt`, opening or shutting
//   eased(open) → 0 … 1   how far along its run a leaf is (eased at both ends)
//   wants(side, x, z, reach?) → bool   the walker at x, z is within reach of this side's door
//   apron(side, half, x, z) → bool   x, z lies on the doorway's own floor, between the room's
//     walked edge and the door's plane, inside its clear width
//   widen(bounds, side) → bounds   a room's walked bounds stretched to the door's plane on its side
//   across(from, to) → [dx, dy, dz]   what is added to a point of the near room to find the same
//     place in the far one: the two door planes are one, and the floors are level across
//   cut(side, inset?) → { normal: [x, y, z], constant }   the plane that keeps the far room's
//     inside and cuts what stands on the near side of its door (its own leaves and wall), for
//     three's Plane (a point whose normal·p + constant is under 0 is not drawn)
//   slide(leaves, open)   each drawn leaf { group, dir, travel } moved `dir · travel · eased(open)`
//     along its room's x, from where it was built

export const DOOR = Object.freeze({ opens: 0.8, reach: 2.4, pass: 0.8 });

export const planeOf = (side) => side.plane ?? side.z;

export function stepOpen(open, want, dt, opens = DOOR.opens) {
  const next = open + (want ? 1 : -1) * (dt / opens);
  return Math.max(0, Math.min(1, next));
}

export const eased = (open) => {
  const t = Math.max(0, Math.min(1, open));
  return t * t * (3 - 2 * t);
};

export function wants(side, x, z, reach = DOOR.reach) {
  return Math.hypot(x - side.x, z - planeOf(side)) <= reach;
}

export function apron(side, half, x, z) {
  if (Math.abs(x - side.x) > half) return false;
  const plane = planeOf(side);
  return (z - side.z) * side.out >= -1e-6 && (plane - z) * side.out >= -1e-6;
}

export function widen([left, right, front, rear], side) {
  const plane = planeOf(side);
  return side.out > 0 ? [left, right, front, Math.max(rear, plane)] : [left, right, Math.min(front, plane), rear];
}

export function across(from, to) {
  return [to.x - from.x, (to.y ?? 0) - (from.y ?? 0), planeOf(to) - planeOf(from)];
}

export function cut(side, inset = 0.12) {
  // (the far room's inside lies against its walker's way out: keep z · (−out) ≥ (−out) · (plane − out · inset))
  const keep = planeOf(side) - side.out * inset;
  return { normal: [0, 0, -side.out], constant: side.out * keep };
}

export function slide(leaves = [], open = 0) {
  const k = eased(open);
  for (const leaf of leaves) leaf.group.position.x = leaf.dir * leaf.travel * k;
}
