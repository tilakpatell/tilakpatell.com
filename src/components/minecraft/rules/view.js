// Minecraft, the two views: behind the player (the site's third person,
// where the tribute opens) and out of their eyes (the game's own, F5 or V).
// Behind is the game's F5 lifted a little: the camera back along the look
// and up along the look's own up, aimed at the point the reach ends on, so
// the crosshair is still over the block the eye's ray picks and the
// player's head is under it, not on it. The line back is walked by the same
// ray the crosshair uses (rules/raycast.js) and stops short of the first
// block in it, so the camera is never inside one.
//
//   lookFrame(yaw, pitch) → { f, u }: the look and the up square to it
//     (yaw 0 north, −z, turning left as it grows; a positive pitch up)
//   thirdPose(world, eye, yaw, pitch) → { pos, look, up, room }
//     (`room`: how far behind it got, in blocks: under NEAR the player
//     isn't drawn, the camera is as good as in their head)

import { REACH, raycast } from './raycast.js';

// (hand: how far back and up the camera sits, the gap it keeps from a
// block behind it, and the room under which the player isn't drawn)
export const BEHIND = { back: 3.6, up: 0.85, gap: 0.3 };
export const NEAR = 0.9;

export function lookFrame(yaw, pitch) {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return {
    f: { x: -Math.sin(yaw) * c, y: s, z: -Math.cos(yaw) * c },
    u: { x: Math.sin(yaw) * s, y: c, z: Math.cos(yaw) * s },
  };
}

export function thirdPose(world, eye, yaw, pitch, { back = BEHIND.back, up = BEHIND.up, gap = BEHIND.gap, reach = REACH } = {}) {
  const { f, u } = lookFrame(yaw, pitch);
  const off = { x: u.x * up - f.x * back, y: u.y * up - f.y * back, z: u.z * up - f.z * back };
  const len = Math.hypot(off.x, off.y, off.z);
  const hit = raycast(world, eye, off, len + gap);
  const room = hit ? Math.max(0, hit.t - gap) : len;
  const k = len ? room / len : 0;
  return {
    pos: { x: eye.x + off.x * k, y: eye.y + off.y * k, z: eye.z + off.z * k },
    look: { x: eye.x + f.x * reach, y: eye.y + f.y * reach, z: eye.z + f.z * reach },
    up: u,
    room,
  };
}
