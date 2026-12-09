// The walled-off realities on the Curve: the show draws the Central Finite
// Curve as a strand of other worlds, each a bubble, so the wall wears them.
// They're laid on a golden spiral over the ball (evenly, none crowding), a
// size each from a seeded hash, and a palette each of the show's other
// realities, in turn. Pure; the wall's shader (wall.js) draws them. That a
// spiral point lies on the ball is proved in proofs/Proofs/Curve.lean.
//
// BUBBLE_PALETTES: [{ name, a, b, rim }] (sRGB hex: the swirl's two tones and its rim)
// bubbles(n, radius) → [{ dir: [x, y, z], at: [x, y, z], size, palette, seed }]

import { CURVE_EDGE } from './places';

export const BUBBLE_PALETTES = Object.freeze([
  { name: 'cronenberg', a: '#e0708a', b: '#9c2f52', rim: '#ffd0dc' },
  { name: 'pizza', a: '#f29a38', b: '#c8432a', rim: '#ffe2a8' },
  { name: 'mustard', a: '#f2d24a', b: '#a8862a', rim: '#fff4b8' },
  { name: 'blue', a: '#5ab8f0', b: '#2a5fae', rim: '#d0f0ff' },
  { name: 'void', a: '#2a2440', b: '#08060f', rim: '#ffffff' },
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
