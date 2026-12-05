// The live stars of a place. They were one world's set wherever the ship
// was (Kashyyyk's, the galaxy's sky borrowed); now they are stars with
// places of their own, in a lattice of space that goes on for ever: the
// same catalogue in every cell (STAR_CELL across), each cell's stars of
// their own brightness, the ship somewhere in one. A star's way on the sky
// is the way to it from the ship and its light falls with the square of how
// far it is, so most are faint and a few are bright (the count a real sky
// has), a cruise slides the near ones past the far ones, and a long journey
// ends under another sky. Half are strewn through the cell; half lie in the
// galaxy's disc, a thin sheet level with the ship, which from inside it is
// a band along the horizon: the same band ./shaders.js draws.
//
// No star comes nearer than the generated sectors round the ship reach
// (those are places, expanse/; these are the stars past them), and one is
// out before it wraps to the cell's other side, so none blinks. Nothing
// here reads a clock or throws a die at runtime: every pilot at a place
// sees these stars.
//
// Pure numbers; ./starField.js draws them, its shader doing starSeen's
// sums for every star at once.
//
// STAR_CELL → the lattice's period, in the map's units
// STAR_LOOK → the numbers the shader and starSeen share
// starCatalogue(n) → { at: Float32Array(3n) (0 … 1 of a cell; a disc star's y its height, 0.5 level),
//   look: Float32Array(4n) (its colour, linear, and its luminosity), kind: Float32Array(2n) (1 in the disc, and a
//   number of its own for the cell's roll) }; the first n of a bigger catalogue are the same stars
// starFrame([x, y, z]) → { cam: [0 … 1) × 3, cell: [int × 3] }: the ship's place in the lattice, small whatever
//   the place (worked out in doubles here, so the shader's floats keep a star still)
// starSeen(catalogue, i, frame, vantage) → { dir: unit [x, y, z], bright, size, warm }: star i from there
//   (without the cell's roll, which only the shader adds)

import { SECTOR } from '../../../lib/space/address';
import { rng } from '../../../lib/noise';

export const STAR_CELL = 32 * SECTOR;

export const STAR_LOOK = Object.freeze({
  // a star is out by the cell's inner sphere (so before it wraps), and no nearer than the sectors that are places
  far: [0.38, 0.5],
  near: [0.045, 0.08],
  // the disc's half thickness, of a cell
  disc: 0.028,
  // brightness and size from the light that arrives: each a floor and a gain a doubling
  // how much of a star's light arrives from the cell's edge, of a brightness's doubling
  light: 0.32,
  bright: [0.17, 0.18, 1.15],
  size: [0.8, 0.42, 3.6],
  // the size a star has a halo and spikes from, and has them whole by
  big: [2.3, 3.4],
  // toward the heart: how much more light, and how much warmer; and how thin the empty side is at the rim
  heart: 1.4,
  warm: 0.6,
  empty: 0.12,
});

// a star's colour by how hot it is: deep orange, gold, near white, blue-white, blue (linear)
const RAMP = [
  [0, [1, 0.62, 0.42]],
  [0.25, [1, 0.8, 0.6]],
  [0.5, [1, 0.95, 0.88]],
  [0.7, [0.9, 0.94, 1]],
  [1, [0.62, 0.76, 1]],
];
const colourOf = (t) => {
  for (let i = 1; i < RAMP.length; i++) {
    const [t1, c1] = RAMP[i];
    if (t > t1) continue;
    const [t0, c0] = RAMP[i - 1];
    const k = (t - t0) / (t1 - t0);
    const c = c0.map((v, j) => v + (c1[j] - v) * k);
    const top = Math.max(...c);
    return c.map((v) => v / top);
  }
  return RAMP[RAMP.length - 1][1];
};

const SEED = 0x5ca1ab1e;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const num = (v) => (Number.isFinite(v) ? v : 0);

export function starCatalogue(n) {
  const rand = rng(SEED);
  const at = new Float32Array(n * 3);
  const look = new Float32Array(n * 4);
  const kind = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    // (eleven numbers a star, whatever it turns out to be: the first n of a bigger sky are these)
    const r = Array.from({ length: 11 }, rand);
    const disc = r[3] < 0.5;
    at[i * 3] = Math.min(r[0], 0.999999);
    at[i * 3 + 1] = disc ? clamp(0.5 + (r[1] + r[8] + r[9] - 1.5) * 2 * STAR_LOOK.disc, 0, 0.999999) : Math.min(r[1], 0.999999);
    at[i * 3 + 2] = Math.min(r[2], 0.999999);
    // one in twenty-five a giant: cool, and bright enough to be seen from far (the orange ones a sky has)
    const giant = r[6] < 0.04;
    const t = giant ? r[4] * 0.3 : 0.08 + 0.92 * r[4] ** 0.75;
    const c = colourOf(t);
    look[i * 4] = c[0];
    look[i * 4 + 1] = c[1];
    look[i * 4 + 2] = c[2];
    // (the hot ones the brighter, as they are)
    look[i * 4 + 3] = 2 ** ((r[5] + r[10] - 1) * 1.6 + (giant ? 2.2 : t - 0.5));
    kind[i * 2] = disc ? 1 : 0;
    kind[i * 2 + 1] = r[7];
  }
  return { at, look, kind };
}

export function starFrame(point) {
  const p = [0, 1, 2].map((i) => num(point?.[i]) / STAR_CELL);
  if (![0, 1, 2].every((i) => Number.isFinite(point?.[i]))) p.fill(0);
  const cell = p.map((v) => Math.floor(v) + 0);
  return { cam: p.map((v, i) => Math.min(v - cell[i], 0.9999999)), cell };
}

export function starSeen(cat, i, frame, vantage) {
  const L = STAR_LOOK;
  const wrap = (v) => v - Math.floor(v + 0.5);
  const rel = [0, 1, 2].map((j) => wrap(cat.at[i * 3 + j] - frame.cam[j]));
  // (a disc star's height is its own: the disc is level with the ship wherever it flies, as the band is)
  if (cat.kind[i * 2] > 0.5) rel[1] = cat.at[i * 3 + 1] - 0.5;
  const d = Math.hypot(rel[0], rel[1], rel[2]) || 1e-6;
  const dir = rel.map((v) => v / d);
  const core = vantage?.core ?? [1, 0, 0];
  const to = dir[0] * core[0] + dir[1] * core[1] + dir[2] * core[2];
  const toward = clamp(0.5 + 0.5 * to + (0.5 - 0.5 * to) * (vantage?.inside ?? 0), 0, 1);
  const near = vantage?.near ?? 0;
  const side = vantage?.side ?? 0;
  const gain = (1 + L.heart * near * toward ** 3) * (1 + (L.empty + (1 - L.empty) * toward ** 1.6 - 1) * side);
  const s = Math.log2(Math.max((cat.look[i * 4 + 3] * gain * L.light) / (d * d), 1e-4));
  const fade = (1 - smooth(L.far[0], L.far[1], d)) * smooth(L.near[0], L.near[1], d);
  return {
    dir,
    bright: clamp(L.bright[0] + L.bright[1] * s, 0, L.bright[2]) * fade,
    size: clamp(L.size[0] + L.size[1] * Math.max(s, 0), L.size[0], L.size[2]),
    warm: L.warm * near * toward * toward,
  };
}
