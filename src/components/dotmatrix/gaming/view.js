// The gaming world's camera until the walker is on the ground: an orbit round
// a point that moves over the ground (dragged, the keys, the wheel), never
// under it. Pure: no three.js.
//
//   newView() → { x, z, yaw, pitch, dist }
//   moveView(view, { forward, right, turn, tilt, zoom }, dt) → the next view (metres and radians a second)
//   eyeOf(view, heightAt) → { eye: [x, y, z], target: [x, y, z] }

import { PATCH } from '../ground/patch.js';

const LIMIT = PATCH / 2 - 20;
const PITCH = [0.08, 1.45];
const DIST = [4, 900];

export const newView = () => ({ x: 0, z: 40, yaw: 0.6, pitch: 0.35, dist: 60 });

const clamp = (v, [a, b]) => Math.min(b, Math.max(a, v));

export function moveView(v, { forward = 0, right = 0, turn = 0, tilt = 0, zoom = 0 } = {}, dt = 0) {
  const speed = 12 + v.dist * 0.8;
  const sin = Math.sin(v.yaw);
  const cos = Math.cos(v.yaw);
  return {
    x: clamp(v.x + (-sin * forward + cos * right) * speed * dt, [-LIMIT, LIMIT]),
    z: clamp(v.z + (-cos * forward - sin * right) * speed * dt, [-LIMIT, LIMIT]),
    yaw: v.yaw + turn * dt,
    pitch: clamp(v.pitch + tilt * dt, PITCH),
    dist: clamp(v.dist * Math.exp(zoom * dt), DIST),
  };
}

export function eyeOf(v, heightAt) {
  const ty = heightAt(v.x, v.z) + 1.7;
  const across = Math.cos(v.pitch) * v.dist;
  const ex = v.x + Math.sin(v.yaw) * across;
  const ez = v.z + Math.cos(v.yaw) * across;
  const ey = Math.max(ty + Math.sin(v.pitch) * v.dist, heightAt(ex, ez) + 2);
  return { eye: [ex, ey, ez], target: [v.x, ty, v.z] };
}
