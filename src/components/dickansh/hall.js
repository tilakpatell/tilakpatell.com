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

import { box, stride as step } from './walk';

export { BODY, forwardOf } from './walk';

export const RADIUS = 11.2; // the terrace
export const RAIL = 10.95; // the rope round its edge (./talkies.js hangs it)
export const FLOOR = 10.6; // metres from the middle a walker may stand: the rope, less a body
export const START = { x: 3.2, z: 8.3, yaw: 0.12 };
// the three rows: seven seats each, their backs to the way in
export const ROWS = [0.1, 1.95, 3.8];
const SEATS = 4.87; // half a row, armrest to armrest
// the stack of red sandalwood, a row of logs narrower at each height: [half its width, its top]
const PILE = [[1.28, 0.62], [0.96, 1.16], [0.64, 1.7], [0.32, 2.24]];

export const HALL = {
  floor: FLOOR,
  start: START,
  solids: [
    box(0, -7.85, 7.9, 1.65, 9), // the screen in its frame, the curtains and the pelmet
    box(0, -6.2, 7.8, 1.2, 0.5), // the stage in front of them
    // (a row is its seats and, behind them, their backs: the knee room between rows is floor)
    ...ROWS.flatMap((z) => [box(0, z, SEATS, 0.45, 0.6), box(0, z + 0.45, SEATS, 0.1, 1.32)]),
    box(0, 7.5, 0.4, 0.55, 3), // the projector on its stand
    box(-8.348, 0.812, 1.85, 0.22, 6.7, 0.5), // the fans' cut-out and its bamboo
    box(8.62, 2.996, 1.12, 0.54, 2.25, -0.5), // the HOUSE FULL board on its easel
    ...PILE.map(([hw, top]) => box(8.5, -2.4, hw, 1.42, top)), // the logs
  ],
};

export const stride = (h, input, dt) => step(h, input, dt, HALL);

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
