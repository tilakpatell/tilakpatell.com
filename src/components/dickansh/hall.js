// The picture hall, walked: its floor plan, in the terrace's own metres
// (./talkies.js builds what these numbers stand for: +z is the way in, the
// screen is at −z), and the rules of being in it with others.
//
// stepWalk(h, move, dt) → where a walker at h = { x, z } is after dt
//   seconds of `move` = { x, z, run } (the floor's axes, each −1…1): kept on
//   the terrace and out of the seats, the stage and the rest
// headingOf(yaw, fwd, right) → that move, from the way the eyes face
// reelAt(seconds, count) → { i, next, k }: which still is on the screen at a
//   time on the wall clock, the one after it, and how far into the fade
//   between them (the clock is everyone's, so everyone sees the same frame)
// roomOf(text) → { room, key }: the hall's room for everyone holding the
//   same opened museum, and the key their voices' handshakes are sealed with

export const FLOOR = 10.3; // metres from the middle a walker may stand
export const BODY = 0.34;
export const EYE = 1.62;
export const START = { x: 3.2, z: 8.3, yaw: 0.12 };
const WALK = 2.6; // metres a second
const RUN = 4.6;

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

export function stepWalk(h, move, dt) {
  const len = Math.hypot(move.x, move.z);
  if (!len || !(dt > 0)) return { x: h.x, z: h.z, moving: false };
  const pace = ((move.run ? RUN : WALK) * Math.min(1, len) * dt) / len;
  let { x, z } = h;
  // a side at a time, so a walker slides along what's in the way
  const nx = x + move.x * pace;
  if (!inside(nx, z)) x = nx;
  const nz = z + move.z * pace;
  if (!inside(x, nz)) z = nz;
  const out = Math.hypot(x, z);
  if (out > FLOOR) {
    x *= FLOOR / out;
    z *= FLOOR / out;
  }
  return { x, z, moving: x !== h.x || z !== h.z };
}

// (the eyes look down −z at a yaw of nought, and turn left as it grows)
export function headingOf(yaw, fwd, right) {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { x: -s * fwd + c * right, z: -c * fwd - s * right };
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
