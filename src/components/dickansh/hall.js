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
// SEATS: the three rows of seven, each { i, row, col, x, z, name } (row 0 is
//   the front, by the screen; `name` as a ticket says it: "Row B, seat 4")
// seatNear(x, z, taken) → the free seat a walker there may sit in (the
//   nearest within reach), or null; `taken` the seats' numbers others are in
// seatAt(x, z) → the seat whoever is at (x, z) is sat in, or null: a seat's
//   middle is inside what a walker can't stand in, so someone there is sat
// seatBeside(i, dc, dr, taken) → the next free seat along the row (dc) or a
//   row forward or back (dr), or null where there is none
// sitView(seat, { yaw, pitch, first }) → { pos, look }: where the camera
//   sits for someone sat there, looking at the screen and turned by a drag

import { FOOT, METRE } from '../universe/shared/foot';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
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


// the seats: seven to a row, three rows, facing the screen (./talkies.js draws them from these)
export const SEAT = { cols: 7, rows: 3, dx: 1.42, z0: 0.1, dz: 1.85, top: 0.6 };
const ROWS = 'ABC';
export const SEATS = Array.from({ length: SEAT.cols * SEAT.rows }, (_, i) => {
  const row = Math.floor(i / SEAT.cols);
  const col = i % SEAT.cols;
  return { i, row, col, x: (col - (SEAT.cols - 1) / 2) * SEAT.dx, z: SEAT.z0 + row * SEAT.dz, name: `Row ${ROWS[row]}, seat ${col + 1}` };
});
export const REACH = 2.3; // metres from a seat's middle a walker may sit down from
const SAT = 0.3; // how near a seat's middle someone is who is sat in it
// the middle of the screen, where a sitter looks (./talkies.js's SCREEN)
export const SCREEN_AT = { x: 0, y: 4.7, z: -6.4 };

export function seatNear(x, z, taken = []) {
  let best = null;
  let near = REACH;
  for (const s of SEATS) {
    if (taken.includes(s.i)) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < near) {
      near = d;
      best = s;
    }
  }
  return best;
}

export const seatAt = (x, z) => SEATS.find((s) => Math.hypot(s.x - x, s.z - z) < SAT) ?? null;

export function seatBeside(i, dc = 0, dr = 0, taken = []) {
  const from = SEATS[i];
  if (!from) return null;
  let col = from.col + Math.sign(dc);
  let row = from.row + Math.sign(dr);
  // (past whoever is in the way, to the next seat that is free)
  while (col >= 0 && col < SEAT.cols && row >= 0 && row < SEAT.rows) {
    const s = SEATS[row * SEAT.cols + col];
    if (!taken.includes(s.i)) return s;
    col += Math.sign(dc);
    row += Math.sign(dr);
  }
  return null;
}

export const SIT_EYE = 1.18; // a sitter's eyes over the floor
export const SIT_LOOK = { yaw: 1.1, pitch: [-0.35, 0.5] }; // how far a sitter's head turns

export function sitView(seat, { yaw = 0, pitch = 0, first = false } = {}) {
  const y = clamp(yaw, -SIT_LOOK.yaw, SIT_LOOK.yaw);
  const p = clamp(pitch, SIT_LOOK.pitch[0], SIT_LOOK.pitch[1]);
  // the way to the middle of the screen from this seat, turned by the drag
  const eye = { x: seat.x, y: SIT_EYE, z: seat.z };
  const to = Math.atan2(SCREEN_AT.x - eye.x, -(SCREEN_AT.z - eye.z)) * 0.6 - y;
  const up = Math.atan2(SCREEN_AT.y - eye.y, Math.hypot(SCREEN_AT.x - eye.x, SCREEN_AT.z - eye.z)) - p;
  const f = [Math.sin(to) * Math.cos(up), Math.sin(up), -Math.cos(to) * Math.cos(up)];
  // out of your own eyes, or from behind and over the seat's back
  // (a step to the right of the head and well over it: the screen past it, not the back of it)
  const pos = first ? [eye.x, eye.y, eye.z - 0.12] : [eye.x - f[0] * 2.5 + 0.55, eye.y + 1.05, eye.z - f[2] * 2.5];
  return { pos, look: [pos[0] + f[0] * 8, pos[1] + f[1] * 8 - (first ? 0 : 1.6), pos[2] + f[2] * 8] };
}

const inside = (x, z) => SOLID.some(([x0, x1, z0, z1]) => x > x0 - BODY && x < x1 + BODY && z > z0 - BODY && z < z1 + BODY);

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
