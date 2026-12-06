// A ship kept out of the big ships’ hulls: after its step, a ball of its
// radius swept from where it was to where it is against each hull near
// enough to matter (hulls.js’s hullContact, at the pose the hull is drawn
// at), and pushed back out the face it crossed. What the step says of a
// planet is said of a hull: a `crash` past the crash speed, else a `bump`
// (hard past 0.55 of it) that takes a little of the ship’s speed. So a
// ship slides along a Star Destroyer’s flank and under its wing, where a row
// of balls down its middle let it through the wing and stopped it short of
// the hull. Pure: no three.js.
//
//   createKeepOut({ radius, crash, mass, velocity, meet }) → keepOut(before, after, list, events, dt) → ship
//     radius: the ship’s body; crash: the closing speed that is a crash;
//     mass: a bump’s force a unit of closing speed; velocity(ship, out):
//     the ship’s way as [x, y, z] a second
//     list: [{ id, hull, pose, reach }] (reach: hull.radius × its size)
//     events: the step’s, added to
//     meet(ship, normal, { pressed, dt }) → { ship, into }: where a map has
//     its own way of meeting a solid (the universe's: handling.js's
//     glanceShip, a glance or a bounce), it's met that way, and the ship
//     keeps `touch`, the hull's id, while it's up against it: a bump is told
//     once as it meets it, and pressed against it (`before.touch` the same)
//     is neither a bump nor a crash, nor is a touch closing slower than
//     `quiet`. Without one, as it always was.
//   A ship is { x, y, z, speed, … }; the one returned is `after` itself when
//   nothing was met.

import { hullContact, probeSphere } from './hulls.js';

const apart = (ax, ay, az, bx, by, bz) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by) + (az - bz) * (az - bz));

export function createKeepOut({ radius, crash, mass = 1, velocity, meet = null, quiet = 0 }) {
  const ball = probeSphere(radius);
  // (a ship pressed against a hull rests on its face, a hair in or a hair out
  // from frame to frame: one up against it the frame before is still, within
  // this much more, so it stays pressed rather than met again and again)
  const near = meet ? probeSphere(radius + 0.03) : null;
  const ballPose = { at0: [0, 0, 0], at1: [0, 0, 0], basis: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), scale: 1 };
  const v = [0, 0, 0];
  return (before, after, list, events, dt = 0) => {
    if (!list.length) return after;
    let ship = after;
    const way = apart(before.x, before.y, before.z, after.x, after.y, after.z);
    for (const o of list) {
      const at = o.pose.at1;
      if (apart(ship.x, ship.y, ship.z, at[0], at[1], at[2]) > o.reach + radius + way) continue;
      ballPose.at0[0] = before.x;
      ballPose.at0[1] = before.y;
      ballPose.at0[2] = before.z;
      let hit = null;
      // (a hull is many solids: out of one it may still be in the next, so a few goes)
      for (let n = 0; n < 3; n++) {
        ballPose.at1[0] = ship.x;
        ballPose.at1[1] = ship.y;
        ballPose.at1[2] = ship.z;
        const c = hullContact(ball, ballPose, o.hull, o.pose);
        if (!c) break;
        ship = { ...ship, x: ship.x + c.normal[0] * c.depth, y: ship.y + c.normal[1] * c.depth, z: ship.z + c.normal[2] * c.depth };
        hit = c;
      }
      if (!hit && near && before.touch === o.id && hullContact(near, ballPose, o.hull, o.pose)) {
        ship = { ...ship, touch: o.id };
        continue;
      }
      if (!hit) continue;
      if (meet) {
        const pressed = before.touch === o.id;
        const m = meet(ship, hit.normal, { pressed, dt });
        if (!pressed && m.into > crash) events.push({ type: 'crash', id: o.id, at: [ship.x, ship.y, ship.z], normal: hit.normal, speed: m.into });
        else if (!pressed && m.into > quiet) events.push({ type: 'bump', id: o.id, hard: m.into > crash * 0.55, speed: m.into, force: m.into * mass, at: [ship.x, ship.y, ship.z], normal: hit.normal });
        ship = { ...m.ship, touch: o.id };
        continue;
      }
      velocity(ship, v);
      const into = -(v[0] * hit.normal[0] + v[1] * hit.normal[1] + v[2] * hit.normal[2]);
      if (into > crash) events.push({ type: 'crash', id: o.id, at: [ship.x, ship.y, ship.z], normal: hit.normal, speed: into });
      else if (into > 0) {
        events.push({ type: 'bump', id: o.id, hard: into > crash * 0.55, speed: into, force: into * mass, at: [ship.x, ship.y, ship.z], normal: hit.normal });
        ship = { ...ship, speed: ship.speed * (1 - 0.3 * Math.min(1, into / crash)) };
      }
    }
    return ship;
  };
}
