// Where the camera stands when you are seen from behind (the site's third
// person, where every world opens; V is your own eyes: play/you.js). Back
// along the look and up along the look's own up, so it banks with a broom,
// aimed at a point ahead of the eye: you stand low in the middle of the
// picture and what you look at is still what the middle is on. The line
// back is walked a step at a time and stops short of the first thing in
// it, a wall's circle, the room's edge or the ground, so the camera is
// never through one, and found to within a centimetre or so between the
// step clear and the one not. Pure: plain arrays, the walk's own world.
//
//   BEHIND: { foot, ride }, each { back, up, reach } in metres
//   behindOf(eye, f, u, world, { back, up, reach }) → { pos, look, room }
//     eye: [x, y, z]; f, u: the look and its up, unit; world: rules/walk.js's
//     ({ floorAt, bounds, solids }, any of them missing is open air); on a broom its solids are the
//     air's (play/air.js), with their foot and their top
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
  for (const s of world.solids ?? []) if (inside(s, x, y, z)) return true;
  return false;
}

// Whether a point is in a solid, a gap round it: the walk's circles ({ at, r }, as tall as the sky), or
// the air's (play/air.js, rules/flight.js's shapes: a cylinder { x | at, z, r }, a box { x0, x1, z0, z1 }
// or a turned box { x, z, w, d, turn }, each standing from y0 to y1 with a cone over it). On a broom the
// camera was asked about the walk's walls round where you took off, so far behind a rider it went
// through a tower.
function inside(s, x, y, z) {
  if (s.y0 != null && y < s.y0 - GAP) return false;
  const top = (s.y1 ?? Infinity) + (s.cone ?? 0);
  if (y > top + GAP) return false;
  const k = s.cone && y > s.y1 ? Math.max(0, 1 - (y - s.y1) / s.cone) : 1;
  if (s.r != null) {
    const [cx, cz] = s.at ?? [s.x, s.z];
    return Math.hypot(x - cx, z - cz) < s.r * k + GAP;
  }
  if (s.w != null) {
    const c = Math.cos(s.turn ?? 0);
    const sn = Math.sin(s.turn ?? 0);
    const u = (x - s.x) * c - (z - s.z) * sn;
    const v = (x - s.x) * sn + (z - s.z) * c;
    return Math.abs(u) < (s.w / 2) * k + GAP && Math.abs(v) < (s.d / 2) * k + GAP;
  }
  return x > s.x0 - GAP && x < s.x1 + GAP && z > s.z0 - GAP && z < s.z1 + GAP;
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
  let k = clear / STEPS;
  // (and between the last step clear and the first one not, halved five times: it stopped a whole step short, a
  // fourteenth of the boom, so along a wall the camera came in and went out in jumps of thirty centimetres)
  if (clear < STEPS) {
    let hi = (clear + 1) / STEPS;
    for (let n = 0; n < 5; n++) {
      const mid = (k + hi) / 2;
      if (blocked(world, eye[0] + off[0] * mid, eye[1] + off[1] * mid, eye[2] + off[2] * mid)) hi = mid;
      else k = mid;
    }
  }
  return {
    pos: [eye[0] + off[0] * k, eye[1] + off[1] * k, eye[2] + off[2] * k],
    look: [eye[0] + f[0] * reach, eye[1] + f[1] * reach, eye[2] + f[2] * reach],
    room: len * k,
  };
}
