// The traffic cones round pad 01, knocked over by a hull that skids into
// them. A crash slides a ship past its pad and across, askew, and no ring
// round a 35 m freighter is out of its reach; so a cone it meets is thrown
// ahead of it, tumbles and lies where it comes to rest, as a cone on a
// real deck would. Pure: no three, the station's own frame, metres.
//
//   CONE: { r, h }: a cone's base radius and height, metres (the reference's)
//   createCone(x, z) → { x, y, z, vx, vy, vz, tilt, spin, yaw, lying, moving }: one stood upright at (x, z)
//   knock(cone, box, v) → whether it was struck: `box` the hull's { min: [x, y, z], max } in the station's
//     frame, `v` its velocity [x, y, z] m/s. A cone inside the box (and the hull low enough to reach it) is
//     thrown along the hull's way and out from its middle, faster than the hull, up and turning
//   stepCone(cone, dt, room) → the cone moved: gravity, a bounce off the deck that keeps a third, the
//     deck's rub, the walls of `room` ({ x0, x1, z0, z1 }); it tips over as it flies and lies on its side
//     once it stops

export const CONE = Object.freeze({ r: 0.2, h: 0.55 });
const G = 9.81;
const BOUNCE = 0.3; // the share of its fall a cone keeps on striking the deck
const RUB = 3.5; // m/s² the deck takes off a sliding cone
const REACH = 0.35; // metres past the hull's box a cone is struck at (its own radius and a little)
const LOW = 0.9; // metres: a hull whose underside is higher than this passes over a cone
// (lying on its side, a cone's axis is tipped this far from upright: its base rim and its tip on the deck)
export const LIE = Math.PI / 2 - Math.atan(CONE.r / CONE.h);

export function createCone(x, z) {
  return { x, y: 0, z, vx: 0, vy: 0, vz: 0, tilt: 0, spin: 0, yaw: 0, lying: false, moving: false };
}

export function knock(cone, box, v) {
  const [x0, y0, z0] = box.min;
  const [x1, , z1] = box.max;
  if (y0 > LOW || cone.x < x0 - REACH || cone.x > x1 + REACH || cone.z < z0 - REACH || cone.z > z1 + REACH) return false;
  const speed = Math.hypot(v[0], v[2]);
  // (a hull standing still, or slower than the cone already goes, throws nothing)
  if (speed < 0.5 || Math.hypot(cone.vx, cone.vz) > speed) return false;
  // out from the hull's middle, across its way: the cone goes out of its path, not along under it
  const ox = cone.x - (x0 + x1) / 2;
  const oz = cone.z - (z0 + z1) / 2;
  const across = Math.hypot(ox, oz) || 1;
  const out = Math.min(4, 0.35 * speed);
  cone.vx = v[0] * 1.15 + (ox / across) * out;
  cone.vz = v[2] * 1.15 + (oz / across) * out;
  cone.vy = Math.min(6, 1.5 + 0.12 * speed);
  cone.spin = Math.min(14, 3 + 0.5 * speed);
  cone.yaw = Math.atan2(cone.vx, cone.vz);
  cone.lying = false;
  cone.moving = true;
  return true;
}

export function stepCone(cone, dt, room) {
  if (!cone.moving) return cone;
  cone.vy -= G * dt;
  cone.x += cone.vx * dt;
  cone.y += cone.vy * dt;
  cone.z += cone.vz * dt;
  cone.tilt += cone.spin * dt;
  // (the walls: it strikes one and comes back off it, slower)
  if (room) {
    const m = CONE.h / 2;
    if (cone.x < room.x0 + m || cone.x > room.x1 - m) (cone.x = Math.min(room.x1 - m, Math.max(room.x0 + m, cone.x))), (cone.vx *= -BOUNCE);
    if (cone.z < room.z0 + m || cone.z > room.z1 - m) (cone.z = Math.min(room.z1 - m, Math.max(room.z0 + m, cone.z))), (cone.vz *= -BOUNCE);
  }
  if (cone.y <= 0) {
    cone.y = 0;
    if (cone.vy < -1) {
      cone.vy *= -BOUNCE;
      cone.spin *= 0.5;
    } else cone.vy = 0;
    // on the deck: it rubs to a stop, and its tumble settles to lying on its side
    const v = Math.hypot(cone.vx, cone.vz);
    const left = Math.max(0, v - RUB * dt);
    cone.vx *= v > 0 ? left / v : 0;
    cone.vz *= v > 0 ? left / v : 0;
    if (cone.vy === 0) {
      cone.spin = 0;
      // (to whichever side it is nearer lying on, the way it was turning: no turning back through upright)
      const T = 2 * Math.PI;
      cone.tilt = ((cone.tilt % T) + T) % T;
      const rest = cone.tilt < Math.PI ? LIE : T - LIE;
      cone.tilt += (rest - cone.tilt) * Math.min(1, dt * 8);
      if (left === 0 && Math.abs(rest - cone.tilt) < 0.01) {
        cone.tilt = rest;
        cone.lying = true;
        cone.moving = false;
      }
    }
  }
  return cone;
}
