// The doors a walker meets on the decks. A doorway two rooms share (./shipWalk.js's JOINS) is
// one door: each room draws its own leaves at the door's plane, both open together, and the
// room beyond is drawn through the opening (./doorView.js), so the walker steps through it with
// nothing to wait for and no jump. A door opens when the one walked comes within reach of it,
// and shuts once he has gone. While it stands open, the floor of the doorway itself (its apron:
// from the edge of the room's walked floor to the door's plane) is walked, and the walker
// crosses at the plane. A door may stand in any wall of its room, at any angle: the two rooms
// it joins need not face the same way. Pure but for `slide`, which moves the leaves a room has drawn.
//
//   A side of a door, as its room meets it, in the room's own metres, in one of two shapes:
//     { room, x, z, plane?, out }   a door across the room's length: x its middle, z the edge of the
//       walked floor, plane the z of its leaves (its threshold, with none), out the sign of z a walker
//       leaves by (as ./shipWalk.js's JOINS and ./liftCar.js's DOORS have always had it)
//     { room, mid: [x, z], dir: [dx, dz], edge, y? }   a door in any wall: the middle of its plane, the
//       way a walker leaves by (a unit vector on the deck), how far back from the plane the walked
//       floor ends, and the height its deck stands at in the room's own metres
//   DOOR: { opens, reach, pass }   seconds from shut to open (and back); how near the door's
//     middle the one walked must come for it to open; how open it must stand to be walked through
//   frameOf(side) → { mid: [x, z], dir: [dx, dz], right: [rx, rz], edge, y }   either shape as one:
//     `right` is the walker's right as he leaves
//   planeOf(side) → z   a door across the room's length: the z of its plane (its threshold, with none)
//   headingOf([dx, dz]) → yaw   a camera's yaw that looks along a way on the deck (0 looks to −z)
//   stepOpen(open, want, dt, opens?) → 0 … 1   a door's leaves after `dt`, opening or shutting
//   eased(open) → 0 … 1   how far along its run a leaf is (eased at both ends)
//   wants(side, x, z, reach?) → bool   the walker at x, z is within reach of this side's door
//   apron(side, half, x, z) → bool   x, z lies on the doorway's own floor, between the room's
//     walked edge and the door's plane, inside its clear width
//   widen(bounds, side, half) → bounds   a room's walked bounds stretched over the doorway's floor
//   through(from, to) → { turn, point([x, y, z]) → [x, y, z] }   the same place in the far room for
//     a point of the near one (the two door planes are one, the floors level across), and how much
//     a heading turns on the way
//   cut(side, inset?) → { normal: [x, y, z], constant }   the plane that keeps the far room's
//     inside and cuts what stands on the near side of its door (its own leaves and wall), for
//     three's Plane (a point whose normal·p + constant is under 0 is not drawn)
//   slide(leaves, open)   each drawn leaf { group, dir, travel, axis? } moved `dir · travel · eased(open)`
//     along its room's `axis` ('x' or 'z'; 'x' when it does not say), from where it was built

export const DOOR = Object.freeze({ opens: 0.8, reach: 2.4, pass: 0.8 });

export const planeOf = (side) => side.plane ?? side.z;

export function frameOf(side) {
  if (side.dir) {
    const [dx, dz] = side.dir;
    return { mid: side.mid, dir: side.dir, right: [-dz, dx], edge: side.edge ?? 0, y: side.y ?? 0 };
  }
  const plane = planeOf(side);
  return { mid: [side.x, plane], dir: [0, side.out], right: [-side.out, 0], edge: Math.abs(plane - side.z), y: side.y ?? 0 };
}

export const headingOf = ([dx, dz]) => Math.atan2(-dx, -dz);

export function stepOpen(open, want, dt, opens = DOOR.opens) {
  const next = open + (want ? 1 : -1) * (dt / opens);
  return Math.max(0, Math.min(1, next));
}

export const eased = (open) => {
  const t = Math.max(0, Math.min(1, open));
  return t * t * (3 - 2 * t);
};

export function wants(side, x, z, reach = DOOR.reach) {
  const { mid } = frameOf(side);
  return Math.hypot(x - mid[0], z - mid[1]) <= reach;
}

// a point's place against a door: how far out past its plane (w) and how far to the walker's right (u)
function local(f, x, z) {
  const vx = x - f.mid[0], vz = z - f.mid[1];
  return { w: vx * f.dir[0] + vz * f.dir[1], u: vx * f.right[0] + vz * f.right[1] };
}

export function apron(side, half, x, z) {
  const f = frameOf(side);
  const { w, u } = local(f, x, z);
  return Math.abs(u) <= half + 1e-6 && w <= 1e-6 && w >= -f.edge - 1e-6;
}

export function widen([left, right, front, rear], side, half = 0) {
  const f = frameOf(side);
  // (the doorway's floor: its plane's two ends, and back to the walked edge)
  const ends = [-1, 1].flatMap((k) => [0, -f.edge].map((w) => [f.mid[0] + f.right[0] * half * k + f.dir[0] * w, f.mid[1] + f.right[1] * half * k + f.dir[1] * w]));
  for (const [x, z] of ends) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    front = Math.min(front, z);
    rear = Math.max(rear, z);
  }
  return [left, right, front, rear];
}

export function through(from, to) {
  const a = frameOf(from), b = frameOf(to);
  // (the walker leaves the near room along its way out, and comes into the far one against the far one's)
  const inward = [-b.dir[0], -b.dir[1]];
  const right = [-inward[1], inward[0]];
  // (wrapped to one turn either way)
  const turn = Math.atan2(Math.sin(headingOf(inward) - headingOf(a.dir)), Math.cos(headingOf(inward) - headingOf(a.dir)));
  const dy = b.y - a.y;
  return {
    turn,
    point([x, y, z]) {
      const { w, u } = local(a, x, z);
      return [b.mid[0] + inward[0] * w + right[0] * u, y + dy, b.mid[1] + inward[1] * w + right[1] * u];
    },
  };
}

export function cut(side, inset = 0.12) {
  const { mid, dir } = frameOf(side);
  // keep −dir · p + (dir · mid − inset) ≥ 0: the far room's inside, a little past its own leaves
  return { normal: [-dir[0], 0, -dir[1]], constant: dir[0] * mid[0] + dir[1] * mid[1] - inset };
}

export function slide(leaves = [], open = 0) {
  const k = eased(open);
  for (const leaf of leaves) leaf.group.position[leaf.axis ?? 'x'] = leaf.dir * leaf.travel * k;
}
