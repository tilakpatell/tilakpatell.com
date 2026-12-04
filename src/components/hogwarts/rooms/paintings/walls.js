// Pictures spread over a stretch of wall (./index.js hangs them): the wall’s
// rectangle cut into a crowded hang (rules/paintings.js’s salon), any piece
// over a door, a window, a torch or a landing left out, and each piece put
// into the room’s frame as a spot for hang() to give a picture to.
//
//   wallSpots({ id, at, ry, u0, u1, v0, v1, avoid, seed, min, max, gap, fine, kinds }) → [spot]
//     at: a point on the wall’s face (the picture’s plane); ry: the way the wall faces (0 is +z);
//     u runs along the wall (to the right, facing it), v up from the floor; avoid: [[u0, u1, v0, v1]]
//   row(…): pictures in a line at one height, the same thing for a stretch too low for a salon

import { rand, salon } from '../../rules/paintings';

const overlaps = (p, [a0, a1, b0, b1]) => p.x < a1 && p.x + p.w > a0 && p.y < b1 && p.y + p.h > b0;

export function toRoom({ at, ry }, u, v) {
  return [at[0] + Math.cos(ry) * u, v, at[2] - Math.sin(ry) * u];
}

export function wallSpots({ id, at, ry, u0, u1, v0, v1, avoid = [], seed = 1, min = 0.5, max = 1.6, gap = 0.14, fine = false, kinds, group }) {
  const rnd = rand(seed);
  const pieces = salon({ x: u0, y: v0, w: u1 - u0, h: v1 - v0 }, rnd, { min, max, gap });
  return pieces
    .filter((p) => !avoid.some((a) => overlaps(p, a)))
    .map((p, i) => ({ id: `${id}:${i}`, at: toRoom({ at, ry }, p.x + p.w / 2, p.y + p.h / 2), ry, w: p.w, h: p.h, fine, kinds, group }));
}

export function row({ id, at, ry, us, v, w = 0.9, h = 1.1, fine = true, kinds, group }) {
  return us.map((u, i) => ({ id: `${id}:${i}`, at: toRoom({ at, ry }, u, v), ry, w, h, fine, kinds, group }));
}
