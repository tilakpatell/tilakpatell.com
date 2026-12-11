// The walled-off realities on the Curve: the show draws the Central Finite
// Curve as a strand of other worlds, each a bubble, so the wall wears them.
// They're laid on a golden spiral over the ball (evenly, none crowding), a
// size each from a seeded hash, and a palette each of the show's other
// realities, in turn. Pure; the wall’s windows (windows.js) draw them. That a
// spiral point lies on the ball is proved in proofs/Proofs/Curve.lean.
//
// BUBBLE_PALETTES: [{ name, a, b, rim }] (sRGB hex: each landscape’s sky, terrain and lit rim)
// bubbles(n, radius) → [{ dir: [x, y, z], at: [x, y, z], size, palette, seed }]

import { CURVE_EDGE } from './places';

export const BUBBLE_PALETTES = Object.freeze([
  { name: 'cronenberg', a: '#e78590', b: '#973757', rim: '#ffdfb1' },
  { name: 'pizza', a: '#f68d53', b: '#733555', rim: '#ffe3a2' },
  { name: 'mustard', a: '#bfcc69', b: '#3e794d', rim: '#f3ffbe' },
  { name: 'blue', a: '#75d6eb', b: '#4c5eab', rim: '#d8f8ff' },
  { name: 'void', a: '#8267b5', b: '#2b264c', rim: '#ffe7cd' },
]);

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const SIZE = [360, 860]; // a bubble's radius on the wall, least and most
const hash = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function bubbles(n = 42, radius = CURVE_EDGE) {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const rho = Math.sqrt(1 - y * y);
    const a = i * GOLDEN;
    const dir = [rho * Math.cos(a), y, rho * Math.sin(a)];
    return { dir, at: dir.map((v) => v * radius), size: SIZE[0] + (SIZE[1] - SIZE[0]) * hash(i), palette: i % BUBBLE_PALETTES.length, seed: hash(i + 101) };
  });
}
