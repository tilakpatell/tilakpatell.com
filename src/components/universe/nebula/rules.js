// The nebulae's rules, apart from their drawing (./index.js draws them):
// where a cloud is drawn, at what level, its shape, whether you are inside
// one, and its young stars. No three.js
// here, so every rule is tested in Node.
//
// A nebula is a place, fixed in the map like a planet: its state is in
// absolute doubles, and it is drawn round the camera. One past the far
// plane is pulled in along its own direction and shrunk by the same
// factor, so its direction and its angle on the sky are its true ones
// (2·atan(r / d), with no floor). shaders.js mirrors envelope() line for
// line.

import { PALETTE } from '../palette';
import { reachOf, shellArcs, shellSet } from './outline';

// a cloud is near (marched finely, its young stars in) within NEAR_UNITS
// of its edge, and never further than NEAR radii: a small cloud from a
// little off, a vast one only once you're at it (its stars are specks
// from further). FADE the share either side the two levels blend over.
// from PAINT_OUT radii out a cloud is the landmarks' painting (shaders.js's
// nebPainted, the picture main drew); within PAINT_IN, its volume; between,
// the two crossfaded by distance
export const PAINT_IN = 1.5;
export const PAINT_OUT = 3;
// how far the painting reaches, in radii (paintAt: 1 the painting, 0 the volume)
export const paintAt = (dist, r) => smoothstep(PAINT_IN, PAINT_OUT, dist / r);
export const NEAR = 4;
export const NEAR_UNITS = 1000;
export const FADE = 0.2;
// the share of the camera's far plane a cloud is drawn within
export const LIMIT = 0.98;
// the least of a cloud's gas that counts as being in it
export const INSIDE_MIN = 0.02;

// A cloud's shape, in radii from its middle: its gas rises from inner to
// peak and falls from peak to outer (inner < 0: full from the middle);
// flat squashes it toward the map's plane; core is how hot its heart.
export const FORMS = Object.freeze({
  cloud: Object.freeze({ inner: -1, peak: 0.35, outer: 1, flat: 0.55, core: 1 }), // (a cloud, fullest at its heart)
  // (a remnant: hollow, brightest at its rim. Thin: a blast wave compresses
  // what it sweeps up four times, so the swept gas lies in about a twelfth of
  // its radius behind the shock, here the last fifth of its reach, as thin as
  // Low's 36 steps resolve)
  shell: Object.freeze({ inner: 0.7, peak: 0.88, outer: 0.98, flat: 0.8, core: 1 }),
  nursery: Object.freeze({ inner: -1, peak: 0.2, outer: 1, flat: 0.6, core: 2.2 }), // (a nursery: a hot heart where its stars are)
  // (a vortex: the Maelstrom round the Star Wars gate, a flat disc of gas
  // wound into arms that turn, faster in, about a white-hot eye: shaders.js's
  // nebVortex, the one form that turns)
  vortex: Object.freeze({ inner: 0.05, peak: 0.15, outer: 1, flat: 0.3, core: 1.8 }), // (its eye clear: the gate in it)
  // (a rift: the Central Finite Curve's whorl round the Rick portal, a vortex
  // as the show draws its portals: three tight arms, lopsided, its edge
  // wobbling and lit, and strewn with the realities it walls in, every colour)
  rift: Object.freeze({ inner: 0.05, peak: 0.15, outer: 1, flat: 0.3, core: 1.8 }),
});
export const FORM_INDEX = Object.freeze({ cloud: 0, shell: 1, nursery: 2, vortex: 3, rift: 4 });
// the vortex's arms: how many, how tightly wound (radians a factor of e
// out), and how fast its eye turns (radians a second; slower by 1 / radius out)
export const VORTEX = Object.freeze({ arms: 2, wind: 2.6, spin: 0.05 });

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// A description as a generator hands it in, made whole: colours padded by
// repeating (none: the palette's nebula), an unknown form a cloud. What
// can't be drawn is refused here, never drawn black or NaN.
export function checkDesc(desc) {
  const { id, at, r, colors, seed, form } = desc ?? {};
  if ((typeof id !== 'string' && typeof id !== 'number') || id === '') throw new TypeError('a nebula needs an id');
  if (!Array.isArray(at) || at.length !== 3 || !at.every(finite)) throw new TypeError(`nebula ${id}: at must be three finite numbers`);
  if (!finite(r) || r <= 0) throw new TypeError(`nebula ${id}: r must be above 0`);
  const given = Array.isArray(colors) ? colors.filter((c) => typeof c === 'string' && c) : [];
  const from = given.length ? given : [PALETTE.nebula.hex];
  return {
    id: String(id),
    at: [at[0], at[1], at[2]], // (a copy: the caller's array moving later moves nothing)
    r,
    colors: [0, 1, 2].map((i) => from[i % from.length]),
    seed: seed ?? id,
    form: Object.hasOwn(FORMS, form) ? form : 'cloud',
  };
}

// three numbers in [0, 1) from any seed a generator makes (a number, a
// bigint, a string): FNV-1a over its text, then three splitmix steps
export function seedOf(seed) {
  const s = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const out = [];
  for (let k = 0; k < 3; k++) {
    h = (h + 0x9e3779b9) >>> 0;
    let z = h;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    z = (z ^ (z >>> 16)) >>> 0;
    out.push(z / 4294967296);
  }
  return out;
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// how much of a cloud's gas is at p (in radii from its middle, the map's
// axes), 0 to 1; GLSL's smoothstep is undefined with its edges reversed,
// so the falling edge is 1 − smoothstep (shaders.js's envelope is the same).
// With its seed (seedOf's three numbers), over its own outline as the march
// draws it (outline.js's reachOf, and a remnant's arcs); without, the plain
// ellipsoid.
export function envelope(form, p, seed = null) {
  const f = FORMS[form] ?? FORMS.cloud;
  const k = seed ? 1 / reachOf(form === 'vortex' || form === 'rift' ? [p[0], 0, p[2]] : p, seed) : 1;
  const rho = k * (seed && form === 'shell' ? shellSet(p, seed) : 1) * Math.hypot(p[0], p[1] / f.flat, p[2]);
  if (rho >= 1) return 0;
  const gas = (1 - smoothstep(f.peak, f.outer, rho)) * (f.inner < 0 ? 1 : smoothstep(f.inner, f.peak, rho));
  return seed && form === 'shell' ? gas * shellArcs(p, seed) : gas;
}

// Where a cloud is drawn: its middle less the camera, pulled inside `limit`
// along its own direction and shrunk by the same factor, so it keeps its
// true direction and angle. dist is its true distance.
export function placement(at, r, cam, limit) {
  const d = [at[0] - cam[0], at[1] - cam[1], at[2] - cam[2]];
  const dist = Math.hypot(d[0], d[1], d[2]);
  const scale = dist > limit ? limit / dist : 1;
  return { centre: [d[0] * scale, d[1] * scale, d[2] * scale], radius: r * scale, scale, dist };
}

// how near a cloud is drawn: 1 inside its near reach (less the fade), 0
// past it, smooth between
export const nearOf = (r) => Math.min(NEAR * r, r + NEAR_UNITS);
export const detailAt = (dist, r) => 1 - smoothstep(nearOf(r) * (1 - FADE), nearOf(r) * (1 + FADE), dist);

export const stepsAt = (detail, row) => Math.round(row.farSteps + (row.nearSteps - row.farSteps) * detail);

// Where the march's samples fall along a chord through a cloud (Astra's
// nebula.js, its cubic spacing): u runs −1 … 1 over the chord, from where
// the ray comes into the cloud's sphere to where it leaves, and marchAt(u)
// is the share of the half chord a sample at u lies from the chord's middle,
// the ray's nearest point to the cloud's heart. Its slope there is
// MARCH_CORE (under 1: the steps packed where the young stars are) and
// 3 − 2 · MARCH_CORE at either end. marchSlope is its slope; marchStart(y)
// its inverse, the u a ray that starts or ends part-way along (from inside,
// at the camera; or short, at something in the cloud) starts or ends at, by Newton's steps (MARCH_NEWTON of them, as the shader
// takes). A step's length is the difference of marchAt at its two ends, so
// the steps' lengths add up to the chord left, whatever their number
// (marchLengths). proofs/Proofs/Nebula.lean holds these; shaders.js is the
// same, line for line.
export const MARCH_CORE = 0.577;
export const MARCH_NEWTON = 4;
export const marchAt = (u) => u * (MARCH_CORE + (1 - MARCH_CORE) * u * u);
export const marchSlope = (u) => MARCH_CORE + 3 * (1 - MARCH_CORE) * u * u;
export function marchStart(y) {
  const target = Math.min(1, Math.max(-1, y));
  let u = target;
  for (let i = 0; i < MARCH_NEWTON; i++) u -= (marchAt(u) - target) / marchSlope(u);
  return Math.min(1, Math.max(-1, u));
}
// each step's length, as a share of the half chord, from u0 to the far end
export function marchLengths(u0, steps) {
  const du = (1 - u0) / steps;
  return Array.from({ length: steps }, (_, i) => marchAt(u0 + du * (i + 1)) - marchAt(u0 + du * i));
}

// A bright front's light between two samples of the march (nursery.js's
// nebFront, the same line for line). Astra's front is 2^(−k |f − f0|) of
// the front's value f; the map draws it `sharp` times thinner and as many
// times brighter, and counts it by its mean from the sample before
// (`before`) to this one, in closed form: with K = k · sharp and
// G(f) = sign(f − f0) (1 − 2^(−K |f − f0|)), (G(f) − G(before)) /
// (k ln 2 (f − before)). So a sheet thinner than a step is counted whole,
// once, whatever the steps, and never as more than `sharp`; with no sample
// before (null) it is Astra's own. proofs/Proofs/Nebula.lean holds it.
export function frontMean(f, f0, k, sharp = 1, before = null) {
  if (before == null) return 2 ** (-k * Math.abs(f - f0));
  const K = k * sharp;
  const span = f - before;
  if (Math.abs(span) < 1e-4) return sharp * 2 ** (-K * Math.abs(f - f0));
  const G = (x) => Math.sign(x - f0) * (1 - 2 ** (-K * Math.abs(x - f0)));
  return (G(f) - G(before)) / (k * Math.LN2 * span);
}

// The steps a cloud beyond its near reach is marched at while it still
// fills the view (an ionised cloud's filaments, out to MID_OUT radii):
// MID_STEPS drawn straight to the screen, a quarter of the near steps (never
// fewer than SLOT_STEPS, enough to tell the gas's broad threads apart,
// never more than the near) where the cloud has a slot of its own
// (index.js: the clouds nearest, marched apart at a share of the frame),
// tapering to the far steps by MID_OUT radii.
// The work of a cloud's march, in samples of its gas for each pixel of the frame, with the frame full of its gas
// (inside it: no ray ends early, a nebula hides almost nothing): its slot's share of the frame each way, squared,
// times its near steps, times the sample and the steps toward its star taken at every LIGHT_EVERY-th of them
// (nursery.js's nebLitWas). The owner: "super laggy inside"; Ultra's was 263 a pixel, and 158 with the light kept
// between. INSIDE_MOST is each level's budget, held by rules.test.js.
export const LIGHT_EVERY = 2;
export const marchWork = (row) => row.scale * row.scale * row.nearSteps * (1 + row.lightSteps / LIGHT_EVERY);
export const INSIDE_MOST = Object.freeze({ low: 8, mid: 30, high: 45, ultra: 160 });

export const MID_STEPS = 16;
export const SLOT_STEPS = 24;
export const MID_IN = 4;
export const MID_OUT = 12;
export const midSteps = (row, slotted) => Math.min(row.nearSteps, slotted ? Math.max(SLOT_STEPS, Math.round(row.nearSteps / 4)) : MID_STEPS);
// The share of the frame, each way, a slot is: the row's scaleOut while its
// cloud takes no more than those steps (seen whole from outside, its edge
// and a shell's holes hard), going over to the smaller scale as it takes
// more, up to the near steps (near or inside, where the gas fills the frame
// and is soft). Smoothly, step by step: a slot that changed size at one
// step showed as a jump in the gas's sharpness as you came in.
export function slotShare(row, steps) {
  const mid = midSteps(row, true);
  if (row.nearSteps <= mid) return row.scaleOut;
  const t = Math.min(1, Math.max(0, (steps - mid) / (row.nearSteps - mid)));
  return row.scaleOut + (row.scale - row.scaleOut) * t;
}

// How much of its slot, each way, a slotted cloud is marched in at the pace's step: `paced` the row at that step
// (../budget.js's nebulaAtStep), whose fewer near steps are the work the step sheds. A slotted cloud keeps the row's
// near steps at every step, and the step sheds the same work from the slot's pixels instead: the square root of the
// steps' share, each way, so steps × pixels is what the fewer steps cost. A count of steps changed moves every sample
// on every ray, and the gas is sliced anew in that frame (Low, 36 to 32 steps at two radii from the Veil: 3,485 of
// the frame's 129,600 pixels jumped and came straight back each time the pace stepped, and it steps back and forth
// as it tries to climb); a few per cent fewer pixels is the same gas, a little softer.
export const slotFit = (row, paced) => Math.sqrt(Math.min(1, Math.max(0, paced.nearSteps / Math.max(1, row.nearSteps))));

// The eye's adaptation to the glow round it. An eye or a camera sets its
// exposure by the light all round. A cloud's glow in a direction is the gas
// along it (its surface brightness, the same near or far), so the light round
// the eye is the column of gas averaged over the whole sky. For a ball of
// even gas, radius r, seen from D off its middle, that mean column is
// (1 / 4π) ∫ dV / s² = (r / 2) [1 + (r² − D²) / (2rD) · ln |(D + r) / (D − r)|],
// in radii: 1 at its middle, a half at its skin from either side, r² / 3D²
// far off (a cloud at ten radii, a third of a per cent). skyShare is that.
// The gas's light is taken down by 1 / (1 + ADAPT · it), the eye's own law
// (Weber's: what it sees is light against the light round it, so a glow it
// is wholly inside reads dim, as a cloud's gas does to an eye in a dark ship,
// and only its threads and its lit star stand out): unchanged far off (a
// cloud at ten radii, 0.99), 0.8 at two radii, 0.4 at the skin, a quarter
// at the middle, smooth across the edge (no corner there: the log's slope is
// gentle where a bare angle's is not). ADAPT 3: at 1, the heart was an even
// bright veil, 2 % of its frame dark where 97 % is with the nebulae hidden;
// at 3, 38 %, and 0.89 of the rim's contrast (scripts/nebula-check.mjs's
// `heart`, on Low; docs/superpowers/evidence/deep-space/2026-12-15-inside-a-nebula.md).
// A frame-wide exposure would be the post's to make.
export const ADAPT = 3;
export function skyShare(dist, r) {
  const x = dist / r;
  if (x < 1e-6) return 1;
  if (Math.abs(1 - x) < 1e-9) return 0.5;
  return 0.5 * (1 + ((1 - x * x) / (2 * x)) * Math.log(Math.abs((1 + x) / (1 - x))));
}
// How much of a filled ball's gas a form holds along a line through it: a remnant's is a hollow shell, its gas
// between FORMS.shell.inner and .outer of its reach, so from inside it the eye is ringed by a shell's gas, not a ball's.
// Taken as a ball's, the eye adapted to a quarter at a remnant's middle and its faint face-on sheets went black (the
// orchestrator, from the RTX 5090: "inside 0.6 radii the Veil is all but gone, a few faint wisps on black").
export const columnOf = (form) => (form === 'shell' ? FORMS.shell.outer - FORMS.shell.inner : 1);
export const adaptGain = (share) => 1 / (1 + ADAPT * Math.min(1, Math.max(0, share)));

// the cloud you are in, the deepest of those that hold you, and how deep
// (its gas where you are); null outside every one
export function insideOf(entries, position) {
  let best = null;
  for (const e of entries) {
    const p = [0, 1, 2].map((i) => (position[i] - e.at[i]) / e.r);
    const depth = envelope(e.form, p, e.seed ?? null);
    if (depth >= INSIDE_MIN && (!best || depth > best.depth)) best = { id: e.id, depth };
  }
  return best;
}

// a small seeded generator (mulberry32) from seedOf's first number
const rngOf = (seed) => {
  let a = Math.floor(seedOf(seed)[0] * 4294967296) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const SPREAD = { shell: 0.6, nursery: 0.35, cloud: 0.5 };

// A near cloud's young stars, crowded toward its middle, the same for a
// seed: at (units from the middle), size and bright as deepspace.js drew
// its sparks, pal the colour of the three each leans to.
export function youngStars(desc, n) {
  const rand = rngOf(desc.seed ?? desc.id);
  const spread = SPREAD[desc.form] ?? SPREAD.cloud;
  const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5;
  return Array.from({ length: n }, () => {
    const at = [gauss() * desc.r * spread, gauss() * desc.r * spread * 0.45, gauss() * desc.r * spread];
    const bright = 0.5 + rand() ** 6 * 5;
    const pal = Math.floor(rand() * 3);
    const size = 0.8 + rand() ** 3 * 2.5;
    return { at, size, bright, pal };
  });
}
