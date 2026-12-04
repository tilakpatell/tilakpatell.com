// Where the camera stands when you are seen from behind (the site's third
// person, where every world opens; V is your own eyes: play/you.js). Back
// along the look and up along the look's own up, so it banks with a broom,
// aimed at a point ahead of the eye: you stand low in the middle of the
// picture and what you look at is still what the middle is on. The line
// back is walked a step at a time and stops short of the first thing in
// it, a wall's circle, the room's edge or the ground, so the camera is
// never through one. Pure: plain arrays, the walk's own world.
//
//   BEHIND: { foot, ride }, each { back, up, reach } in metres
//   behindOf(eye, f, u, world, { back, up, reach }) → { pos, look, room }
//     eye: [x, y, z]; f, u: the look and its up, unit; world: rules/walk.js's
//     ({ floorAt, bounds, solids }, any of them missing is open air)
//     room: how far back it got, in metres (under NEAR you aren't drawn:
//     the camera is as good as in your head)

// (hand: on foot the camera is close, a first-year is seen whole, head to foot;
// on a broom it stands further off, so the bank and the pitch can be read)
export const BEHIND = {
  foot: { back: 4, up: 0.7, reach: 8 },
  ride: { back: 4.6, up: 1, reach: 12 },
};
export const NEAR = 0.75;
// (hand: the gap kept from a wall and over the ground, and the steps the line is walked in)
const GAP = 0.25;
const STEPS = 14;

function blocked(world, x, y, z) {
  if (!world) return false;
  const b = world.bounds;
  if (b && (x < b.x0 + GAP || x > b.x1 - GAP || z < b.z0 + GAP || z > b.z1 - GAP)) return true;
  if (world.floorAt && y < world.floorAt(x, z) + GAP) return true;
  for (const s of world.solids ?? []) if (Math.hypot(x - s.at[0], z - s.at[1]) < s.r + GAP) return true;
  return false;
}

export function behindOf(eye, f, u, world = null, { back = BEHIND.foot.back, up = BEHIND.foot.up, reach = BEHIND.foot.reach } = {}) {
  const off = [u[0] * up - f[0] * back, u[1] * up - f[1] * back, u[2] * up - f[2] * back];
  const len = Math.hypot(off[0], off[1], off[2]);
  let clear = STEPS;
  for (let i = 1; i <= STEPS; i++) {
    const k = i / STEPS;
    if (blocked(world, eye[0] + off[0] * k, eye[1] + off[1] * k, eye[2] + off[2] * k)) {
      clear = i - 1;
      break;
    }
  }
  const k = clear / STEPS;
  return {
    pos: [eye[0] + off[0] * k, eye[1] + off[1] * k, eye[2] + off[2] * k],
    look: [eye[0] + f[0] * reach, eye[1] + f[1] * reach, eye[2] + f[2] * reach],
    room: len * k,
  };
}
