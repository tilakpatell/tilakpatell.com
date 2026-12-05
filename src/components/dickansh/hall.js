// The picture hall, walked: its floor plan, in the terrace's own metres
// (./talkies.js builds what these numbers stand for: +z is the way in, the
// screen is at −z), and the rules of being in it with others. The walking
// itself is ./walk.js's, on this plan.
//
// HALL → the plan: how far out a walker may stand, and what's in the hall
//   (each thing its own shape and height: the stage is jumped onto, the rows
//   are walked between, the logs are climbed)
// stride(h, input, dt) → a walker after dt seconds of `input` on that plan
//   (./walk.js's stride)
// reelAt(seconds, count) → { i, next, k }: which still is on the screen at a
//   time on the wall clock, the one after it, and how far into the fade
//   between them (the clock is everyone's, so everyone sees the same frame)
// roomOf(text) → { room, key }: the hall's room for everyone holding the
//   same opened museum, and the key their voices' handshakes are sealed with
// SEATS: the three rows of seven, each { i, row, col, x, z, name } (row 0 is
//   the front, by the screen; `name` as a ticket says it: "Row B, seat 4")
// seatNear(x, z, taken) → the free seat a walker there may sit in (the
//   nearest within reach), or null; `taken` the seats' numbers others are in
// seatAt(x, z) → the seat whoever is at (x, z) is sat in, or null: nobody
//   walks through a seat's middle, so someone there is sat
// seatBeside(i, dc, dr, taken) → the next free seat along the row (dc) or a
//   row forward or back (dr), or null where there is none
// sitView(seat, { yaw, pitch, first }) → { pos, look }: where the camera
//   sits for someone sat there, looking at the screen and turned by a drag

import { box, stride as step } from './walk';

export { BODY, forwardOf } from './walk';

export const RADIUS = 11.2; // the terrace
export const RAIL = 10.95; // the rope round its edge (./talkies.js hangs it)
export const FLOOR = 10.6; // metres from the middle a walker may stand: the rope, less a body
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const START = { x: 3.2, z: 8.3, yaw: 0.12 };
// the three rows: seven seats each, their backs to the way in
export const ROWS = [0.1, 1.95, 3.8];
const HALF = 4.87; // half a row, armrest to armrest
// the stack of red sandalwood, a row of logs narrower at each height: [half its width, its top]
const PILE = [[1.28, 0.62], [0.96, 1.16], [0.64, 1.7], [0.32, 2.24]];
// what stands behind the seats (./foyer.js builds each where these say): the
// operator's booth round the projector, the ticket window, and the board of
// today's shows ({ x, z, turn, hw, hd }: its middle, and half its width and depth)
export const BOOTH = { x: 0, z: 7.95, turn: 0, hw: 1.35, hd: 1.2 };
export const TICKETS = { x: -6, z: 6.3, turn: 0.35, hw: 0.92, hd: 0.8 };
export const SHOWS = { x: 6.3, z: 7, turn: -0.4, hw: 1.05, hd: 0.14 };

export const HALL = {
  floor: FLOOR,
  start: START,
  solids: [
    box(0, -7.85, 7.9, 1.65, 9), // the screen in its frame, the curtains and the pelmet
    box(0, -6.2, 7.8, 1.2, 0.5), // the stage in front of them
    // (a row is its seats and, behind them, their backs: the knee room between rows is floor)
    ...ROWS.flatMap((z) => [box(0, z, HALF, 0.45, 0.6), box(0, z + 0.45, HALF, 0.1, 1.32)]),
    ...[BOOTH, TICKETS, SHOWS].map((f) => box(f.x, f.z, f.hw, f.hd, 3, f.turn)), // the projector in its booth, the ticket window, the shows' board
    box(-8.348, 0.812, 1.85, 0.22, 6.7, 0.5), // the fans' cut-out and its bamboo
    box(8.62, 2.996, 1.12, 0.54, 2.25, -0.5), // the HOUSE FULL board on its easel
    ...PILE.map(([hw, top]) => box(8.5, -2.4, hw, 1.42, top)), // the logs
  ],
};

export const stride = (h, input, dt) => step(h, input, dt, HALL);

// the seats: seven to a row, three rows, facing the screen (./talkies.js draws them from these)
export const SEAT = { cols: 7, rows: ROWS.length, dx: 1.42, top: 0.6 };
const LETTERS = 'ABC';
export const SEATS = Array.from({ length: SEAT.cols * SEAT.rows }, (_, i) => {
  const row = Math.floor(i / SEAT.cols);
  const col = i % SEAT.cols;
  return { i, row, col, x: (col - (SEAT.cols - 1) / 2) * SEAT.dx, z: ROWS[row], name: `Row ${LETTERS[row]}, seat ${col + 1}` };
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
