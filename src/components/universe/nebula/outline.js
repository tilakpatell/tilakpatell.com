// A nebula's outline, apart from its drawing: how far its gas reaches each
// way (reachOf, which shaders.js's nebReach is line for line), and how near a
// drawn outline is to a plain ellipse (outlineDeviation, read off a mask of
// where the gas shows: rules.test.js's projections and the browser's shots,
// scripts/lib/nebula-shots.mjs's `round`).
//
// Why a reach of its own. A nebula is gas the stars and the shocks have
// pushed about: Orion's, the Lagoon's, Carina's edges run out in lobes and
// bays, and none is a ball. A cloud's gas fell off with its distance from
// the middle alone, so however broken inside, its edge was a sphere's, and
// from far off it read as a disc on the sky (the owner: "it looks like a
// circle in the sky and not natural gas"). So how far it reaches is a sum of
// a few waves over the direction from its middle, from its seed (the
// broadest only stretches a cloud, which an ellipse is too: the lobes and
// bays are the middle waves', and they carry most of it): between REACH_MID − REACH_SPAN and REACH_MID + REACH_SPAN of its
// bounding radius, so its gas is gone before the sphere that is marched
// (breathing, 3.5 % more, too: nothing is ever cut by the sphere, which
// would be a circle again).

export const REACH_MID = 0.67;
export const REACH_SPAN = 0.28;
// (each wave: its weight, how many crests it has across the sky, and which of the seed's three numbers turn its axis and its phase)
export const WAVES = Object.freeze([
  Object.freeze({ weight: 0.28, k: 2.1 }),
  Object.freeze({ weight: 0.3, k: 3.9 }),
  Object.freeze({ weight: 0.26, k: 6.1 }),
  Object.freeze({ weight: 0.16, k: 9.4 }),
]);

const TAU = 2 * Math.PI;
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
// each wave's axis and phase from the seed's three numbers (shaders.js's nebReach writes the same out)
let lastSeed = null;
let lastAxes = null;
export function waveAxes(seed) {
  if (seed === lastSeed) return lastAxes; // (a cloud's outline is asked for many points in a row)
  lastSeed = seed;
  lastAxes = axesOf(seed);
  return lastAxes;
}
function axesOf(seed) {
  const [a, b, c] = seed.map((s) => TAU * s);
  return [
    { axis: norm([Math.cos(a), 0.35, Math.sin(a)]), phase: 1.7 * b },
    { axis: norm([0.45, Math.cos(b), Math.sin(b)]), phase: 2.3 * c },
    { axis: norm([Math.sin(c), Math.cos(c), 0.6]), phase: 3.1 * a },
    { axis: norm([Math.cos(a + b), Math.sin(b + c), Math.cos(c) + 1.2]), phase: b },
  ];
}

// A remnant's shell broken into arcs (shaders.js's nebArcs): where a second
// set of the waves (the seed turned by `turn`) reaches less than `from`, no
// shell; past `to`, all of it. About a third of the shell is gap, as the
// Veil's arcs leave a third of the Cygnus Loop's ring open.
export const SHELL_GAPS = Object.freeze({ from: 0.56, to: 0.76, turn: 0.37 });

// how far the gas reaches toward p (radii from the middle, the map's axes), as a share of the bounding radius; seed: seedOf's three numbers
export function reachOf(p, seed) {
  const l = Math.hypot(p[0], p[1], p[2]);
  if (!(l > 1e-8)) return REACH_MID;
  const d = [p[0] / l, p[1] / l, p[2] / l];
  const axes = waveAxes(seed);
  let sum = 0;
  WAVES.forEach((w, i) => {
    const { axis, phase } = axes[i];
    sum += w.weight * Math.sin(w.k * (d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]) + phase);
  });
  return REACH_MID + REACH_SPAN * sum;
}

// How far a drawn outline is from a plain ellipse: the mask's largest part,
// its farthest pixel from its middle in each of `bins` directions, against
// the ellipse with the same middle and second moments (and so the same
// area), as the mean of |r / r_ellipse − 1|. A disc or an ellipse reads
// under a few hundredths (its pixels' steps); Orion's or the Lagoon's
// outline, a tenth and more. Null when the part is too small to judge
// (under `least` pixels).
export function outlineDeviation(mask, width, { bins = 180, least = 400 } = {}) {
  const height = mask.length / width;
  // its largest part, four-connected
  const seen = new Uint8Array(mask.length);
  let best = null;
  const stack = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    const part = [];
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const q = stack.pop();
      part.push(q);
      const x = q % width;
      const y = (q - x) / width;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (mask[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (!best || part.length > best.length) best = part;
  }
  if (!best || best.length < least) return null;
  let mx = 0, my = 0;
  for (const q of best) {
    mx += q % width;
    my += Math.floor(q / width);
  }
  mx /= best.length;
  my /= best.length;
  let xx = 0, yy = 0, xy = 0;
  for (const q of best) {
    const dx = (q % width) - mx;
    const dy = Math.floor(q / width) - my;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  xx /= best.length;
  yy /= best.length;
  xy /= best.length;
  // (a filled ellipse of semi-axes A, B has second moments A² / 4 and B² / 4 along its axes)
  const tr = xx + yy;
  const det = xx * yy - xy * xy;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc;
  const l2 = Math.max(1e-9, tr / 2 - disc);
  const A = 2 * Math.sqrt(l1);
  const B = 2 * Math.sqrt(l2);
  const theta = 0.5 * Math.atan2(2 * xy, xx - yy);
  const far = new Float64Array(bins);
  for (const q of best) {
    const dx = (q % width) + 0.5 - (mx + 0.5);
    const dy = Math.floor(q / width) + 0.5 - (my + 0.5);
    const r = Math.hypot(dx, dy) + 0.5; // (to the pixel's far side)
    const bin = Math.floor(((Math.atan2(dy, dx) + Math.PI) / TAU) * bins) % bins;
    if (r > far[bin]) far[bin] = r;
  }
  let sum = 0, n = 0;
  for (let b = 0; b < bins; b++) {
    if (!far[b]) continue;
    const phi = ((b + 0.5) / bins) * TAU - Math.PI - theta;
    const re = 1 / Math.sqrt((Math.cos(phi) / A) ** 2 + (Math.sin(phi) / B) ** 2);
    sum += Math.abs(far[b] / re - 1);
    n++;
  }
  return n ? sum / n : null;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const fract = (x) => x - Math.floor(x);
// how much of a remnant's shell is there toward p, 0 … 1
export const shellArcs = (p, seed) => smooth(SHELL_GAPS.from, SHELL_GAPS.to, reachOf(p, [fract(seed[2] + SHELL_GAPS.turn), fract(seed[0] + SHELL_GAPS.turn), fract(seed[1] + SHELL_GAPS.turn)]));
