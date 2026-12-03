// The picture hall, walked: its floor plan, in the terrace's own metres
// (./talkies.js builds what these numbers stand for: +z is the way in, the
// screen is at −z), and the rules of being in it with others.
//
// stride(h, input, dt) → a walker h = { x, z, yaw, y, vy, speed, side } after
//   dt seconds of `input` = { move, strafe, turn (each −1…1), run, press }:
//   the universe's own walk (its paces, its turn, its jump:
//   universe/shared/foot.js's FOOT) on this flat floor, kept on the terrace
//   and out of the seats, the stage and the rest. `yaw` is nought looking
//   down −z and grows to the left; speed and side are the map's units a
//   second, as the universe's walker's are, for its figure's motion
// forwardOf(yaw) → [x, 0, z], the way a walker faces
// reelAt(seconds, count) → { i, next, k }: which still is on the screen at a
//   time on the wall clock, the one after it, and how far into the fade
//   between them (the clock is everyone's, so everyone sees the same frame)
// roomOf(text) → { room, key }: the hall's room for everyone holding the
//   same opened museum, and the key their voices' handshakes are sealed with

import { FOOT, METRE } from '../universe/shared/foot';

export const FLOOR = 10.3; // metres from the middle a walker may stand
export const BODY = 0.34;
export const EYE = 1.62;
export const START = { x: 3.2, z: 8.3, yaw: 0.12 };
// what's in the way: [x0, x1, z0, z1]
export const SOLID = [
  [-8.0, 8.0, -9.5, -4.9], // the stage, the curtains and the screen
  [-4.95, 4.95, -0.4, 0.7], // the three rows of seats
  [-4.95, 4.95, 1.45, 2.55],
  [-4.95, 4.95, 3.3, 4.4],
  [-0.5, 0.5, 6.9, 8.05], // the projector
  [-9.9, -6.7, 0.1, 1.9], // the fans' cut-out
  [7.3, 9.5, 2.8, 4.0], // the HOUSE FULL board
  [7.1, 9.9, -3.9, -0.9], // the stack of logs
];

const inside = (x, z) => SOLID.some(([x0, x1, z0, z1]) => x > x0 - BODY && x < x1 + BODY && z > z0 - BODY && z < z1 + BODY);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const forwardOf = (yaw) => [-Math.sin(yaw), 0, -Math.cos(yaw)];

export function stride(h, input, dt) {
  dt = clamp(dt, 0, 0.05);
  const move = clamp(input.move || 0, -1, 1);
  const strafe = clamp(input.strafe || 0, -1, 1);
  const yaw = h.yaw - clamp(input.turn || 0, -1, 1) * FOOT.turn * dt;
  const top = move > 0 ? (input.run ? FOOT.run : FOOT.walk) : FOOT.back;
  const ease = (v, want) => v + clamp(want - v, -FOOT.accel * dt, FOOT.accel * dt);
  let speed = ease(h.speed || 0, move * top);
  let side = ease(h.side || 0, strafe * FOOT.side);
  const [fx, , fz] = forwardOf(yaw);
  // (to the right of that way: forward turned a quarter clockwise, seen from above)
  const dx = ((fx * speed - fz * side) / METRE) * dt;
  const dz = ((fz * speed + fx * side) / METRE) * dt;
  let { x, z } = h;
  // a side at a time, so a walker slides along what's in the way
  if (!inside(x + dx, z)) x += dx;
  if (!inside(x, z + dz)) z += dz;
  const out = Math.hypot(x, z);
  if (out > FLOOR) {
    x *= FLOOR / out;
    z *= FLOOR / out;
  }
  // (stopped by something: no pace to walk on the spot with)
  if (x === h.x && z === h.z && (dx || dz)) speed = side = 0;
  let y = h.y || 0;
  let vy = h.vy || 0;
  // (the jump is a press, the universe's createJump: one to a press, and one
  // made a hair before landing is kept for the floor)
  input.press?.ground(y === 0, dt);
  if (input.press?.take()) vy = FOOT.jump / METRE;
  if (y > 0 || vy > 0) {
    vy -= (FOOT.gravity / METRE) * dt;
    y = Math.max(0, y + vy * dt);
    if (y === 0) vy = 0;
  }
  return { ...h, x, z, yaw, y, vy, speed, side };
}

export const PERIOD = 5.5; // seconds a still is up
export const FADE = 1.1; // of them going into the next

export function reelAt(seconds, count) {
  if (!(count > 0)) return { i: 0, next: 0, k: 0 };
  const at = Math.max(0, seconds) / PERIOD;
  const n = Math.floor(at);
  const u = Math.max(0, (at - n - (1 - FADE / PERIOD)) / (FADE / PERIOD));
  return { i: n % count, next: (n + 1) % count, k: u * u * (3 - 2 * u) };
}

// The room's name goes to public relays in the clear, so it says nothing
// of the page, and it's made from the museum as opened: nobody without the
// password can work it out, or test a guess at the password against it any
// faster than against the seal itself.
export async function roomOf(text, subtle = globalThis.crypto?.subtle) {
  if (!subtle || !text) return null;
  const hash = async (s) => new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const hex = [...(await hash(`hall:${text}`))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const key = await subtle.importKey('raw', await hash(`voices:${text}`), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { room: `h${hex.slice(0, 14)}`, key };
}
