// On foot at the Citadel (the design, §4.7: walk, run, jump; no swing
// inside). Pure: the module reads the keys, the stick and a drag into
// `input` and draws the figure and the camera where this says. Yaw 0 faces
// −z (north, up the causeway), as three's camera does; yaw grows turning left.
//
//   WALK → the numbers
//   startWalk({ x, z, y }, yaw) → state { x, y, z, yaw, pitch, vx, vy, vz, speed, air }
//   look(state, dx, dy) → state, turned by a drag of dx, dy pixels
//   stepWalk(state, input, dt, world) → state
//     input  { forward (−1…1), strafe (−1…1, + right), run, jump (pressed this step),
//              coyote (the jump comes from lib/press, which gave it its coyote time:
//              it goes in the air too) }
//     world  { groundAt(x, z) → height | null (the drop), blocked?(x0, z0, x1, z1) → bool, solids?: [{ at: [x, z], r }] }
//   ahead(yaw) → [x, z]: the way you face, along the ground

export const WALK = {
  speed: 2.6, // m/s, a walk
  run: 6.2, // m/s with Shift, or the stick pushed all the way
  accel: 9, // how quickly the pace comes and goes (1/s)
  airControl: 0.35, // how much of that you have off the ground
  radius: 0.4, // m: the capsule's
  step: 0.7, // m: the tallest rise walked up without a jump
  jump: 5.2, // m/s up
  gravity: 15.5, // m/s²
  turn: 0.0034, // radians a pixel of drag
  pitch: [-0.9, 0.7], // the look's limits, down and up
};

export const ahead = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
const right = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];

export const startWalk = ({ x, z, y = 0 }, yaw = 0) => ({ x, y, z, yaw, pitch: -0.12, vx: 0, vy: 0, vz: 0, speed: 0, air: false });

export function look(s, dx = 0, dy = 0) {
  const pitch = Math.min(WALK.pitch[1], Math.max(WALK.pitch[0], s.pitch - dy * WALK.turn));
  return { ...s, yaw: s.yaw - dx * WALK.turn, pitch };
}

// out of every circle it's in, along the line from the circle's middle
function pushOut(x, z, solids, r) {
  for (let round = 0; round < 3; round++) {
    let moved = false;
    for (const s of solids) {
      const dx = x - s.at[0];
      const dz = z - s.at[1];
      const d = Math.hypot(dx, dz);
      const min = s.r + r;
      if (d >= min) continue;
      x = d > 1e-6 ? s.at[0] + (dx * min) / d : s.at[0] + min;
      z = d > 1e-6 ? s.at[1] + (dz * min) / d : z;
      moved = true;
    }
    if (!moved) break;
  }
  return [x, z];
}

// whether the capsule can stand at x, z with its feet at y: ground under all
// of it (so nobody walks off the edge), none of it a wall's height above
function fits(world, x, z, y) {
  const r = WALK.radius;
  for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    const g = world.groundAt(x + ox, z + oz);
    if (g === null || g === undefined || g > y + WALK.step) return false;
  }
  return true;
}

export function stepWalk(s, input = {}, dt = 0, world) {
  const f = Math.max(-1, Math.min(1, input.forward ?? 0));
  const st = Math.max(-1, Math.min(1, input.strafe ?? 0));
  const len = Math.hypot(f, st);
  const n = len > 1 ? 1 / len : 1; // (a diagonal is no faster than straight on)
  const pace = input.run ? WALK.run : WALK.speed;
  const [ax, az] = ahead(s.yaw);
  const [rx, rz] = right(s.yaw);
  const wx = (ax * f + rx * st) * n * pace;
  const wz = (az * f + rz * st) * n * pace;
  const k = Math.min(1, WALK.accel * dt * (s.air ? WALK.airControl : 1));
  let vx = s.vx + (wx - s.vx) * k;
  let vz = s.vz + (wz - s.vz) * k;
  let { x, z, y, vy, air } = s;
  // each way on its own, so a wall or the edge is slid along rather than stuck to
  const tryMove = (nx, nz) => {
    const [px, pz] = pushOut(nx, nz, world.solids ?? [], WALK.radius);
    if (!fits(world, px, pz, y)) return false;
    if (world.blocked?.(x, z, px, pz)) return false;
    x = px;
    z = pz;
    return true;
  };
  if (!tryMove(x + vx * dt, z + vz * dt)) {
    const slidX = tryMove(x + vx * dt, z);
    const slidZ = tryMove(x, z + vz * dt);
    if (!slidX) vx = 0;
    if (!slidZ) vz = 0;
  }
  const ground = world.groundAt(x, z) ?? y;
  if (input.jump && (!air || input.coyote)) {
    air = true;
    vy = WALK.jump;
  }
  if (air) {
    vy -= WALK.gravity * dt;
    y += vy * dt;
    if (y <= ground) {
      y = ground;
      vy = 0;
      air = false;
    }
  } else if (ground < y - WALK.step) {
    // walked off a ledge onto lower ground: a fall, not a teleport
    air = true;
    vy = 0;
  } else {
    y = ground;
  }
  return { ...s, x, y, z, vx, vy, vz, air, speed: Math.hypot(vx, vz) };
}
