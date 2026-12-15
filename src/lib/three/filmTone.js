// The universe map's film: the curve its last pass maps light through, and
// the exposure it is metered at (docs/decisions/2026-12-14-the-map-is-shot-on-film.md).
//
// The curve is the fit to the ACES filmic transform that Astra's viewer
// draws through (Narkowicz's: x(ax + b) / (x(cx + d) + e)), with one number
// changed. Astra writes its picture with a power of 0.46, which lifts the
// dark; the map's canvas is sRGB, whose dark end is a straight line, so the
// same fit there drops the faint sky to a fifth of its light. The toe's
// slope (b / e) is raised from 0.21 to 0.5 and the two pictures agree at a
// light of 0.01: the Milky Way stays, the shoulder is the film's.
//
// Proved in proofs/Proofs/Film.lean with the constants as variables:
// nothing maps to nothing, the curve never falls and stays under a / c
// while a·d ≥ b·c, the dark is never under its toe line as far as
// toeReach, the inverse undoes it, and the exposure stays in its stops and
// never steps past where it is going.
//
// film(x) → 0 … 1, the light kept on the picture (before the sRGB encoding)
// filmInverse(y) → the light that lands on y
// toeSlope(), toeReach() → the dark end's slope, and how far film(x) ≥ slope·x holds
// FILM_GLSL → `vec3 film(vec3 x)`, the same numbers
// The picture's reference levels are Astra's (ASTRA), in Astra's unit: 1 is a
// white face square on to its star. Every world that draws through this
// film writes its light in one scene-linear unit and balances its sun, its
// stars, its sky and its lit ground against each other by these, never each
// by eye:
// unitOf(full) → that unit in a scene lit by a three.js key of intensity
//   `full` (a white Lambert face sends back full / π): an Astra level times
//   it is the scene's light
// exposureOf(full) → the one exposure such a scene is held at: Astra's 0.84
//   on that unit, so a white face lands where Astra puts it
// cardExposure(full) → the exposure at which a grey card (18 %) lit by a key
//   of intensity `full` lands on middle grey (a third of a stop under
//   exposureOf: a meter's answer, kept for a scene that wants one)
// meteredExposure({ key, full, sunShare, last, dt, reduced }) → the next
//   exposure: exposureOf(full), moved by a share of the stops the key has
//   fallen from `full` (METER.followDown of them for a key over full, which
//   stops the camera down as one metered on what is sunlit would, so a hull
//   near a sun is drawn as a hull at home is; METER.followUp for a key under
//   it, nought today, so a shadow or an eclipse never opens the camera and
//   the picture never pumps, as Astra's does not), within METER.down and
//   METER.up stops, less METER.sun stops for a sun that fills the frame
//   (nought today); eased in stops
//   (METER.rise a second up, METER.fall down), at once under reduced motion.
//   A world with a meter of its own passes `meter` (a row shaped as METER)
//   and `base`, the exposure its light is held at when `key` is `full`
//   (a world's frame meter: the planet flight's, its own row)
// glareLine(exposure) → the scene light over which the lens's glare starts:
//   where the film is METER.white at that exposure, so what glares is what
//   the picture cannot hold, not a number painted on a material

export const FILM = Object.freeze({ a: 2.51, b: 0.07, c: 2.43, d: 0.59, e: 0.14 });
export const GREY = 0.18;
// Astra's own levels (public/astra/explorer/explorer.mjs, pinned in scripts/astra-explorer.mjs), a white face
// square on to its star 1: the exposure every view is shown at; its sun's core; the most a star's point is
// drawn at; and its sky's plate, gain · image ^ power + floor · image
export const ASTRA = Object.freeze({ exposure: 0.84, white: 1, sunCore: 8, starCap: 2.1, sky: Object.freeze({ gain: 0.48, power: 2.2, floor: 0.009 }) });
export const unitOf = (full) => full / Math.PI;
export const exposureOf = (full) => ASTRA.exposure / unitOf(full);
// (followUp and sun are nought on the owner's word, "like Astra": Astra holds one exposure, so the map's
// picture never opens up in shade. followDown is whole on the owner's later word, "make sure everything
// follows space physics": a sun's light falls with the square of the distance, and down to ten stops of it,
// a ship four of the Sun's radii out under about 9.6 stops of home's light, is taken off by the camera, not
// by capping the light; what is still over the film's white is the shoulder's and the glare's)
export const METER = Object.freeze({ followDown: 1, followUp: 0, down: 10, up: 2, sun: 0, rise: 1.5, fall: 4, white: 0.92, least: 0.05 });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function film(x, F = FILM) {
  const v = Math.max(0, x);
  return Math.min(1, (v * (F.a * v + F.b)) / (v * (F.c * v + F.d) + F.e));
}

// y (c x² + d x + e) = a x² + b x, its root at or over nought
export function filmInverse(y, F = FILM) {
  const p = F.a - y * F.c;
  const q = F.b - y * F.d;
  return (-q + Math.sqrt(q * q + 4 * p * y * F.e)) / (2 * p);
}

export const toeSlope = (F = FILM) => F.b / F.e;
export const toeReach = (F = FILM) => (F.a * F.e - F.b * F.d) / (F.b * F.c);

export const FILM_GLSL = /* glsl */ `
vec3 film(vec3 x) {
  x = max(x, vec3(0.0));
  return min((x * (${FILM.a} * x + ${FILM.b})) / (x * (${FILM.c} * x + ${FILM.d}) + ${FILM.e}), vec3(1.0));
}`;

export const cardExposure = (full) => (filmInverse(GREY) * Math.PI) / (GREY * full);

export function meteredExposure({ key, full, sunShare = 0, last = 1, dt = 1 / 60, reduced = false, base = exposureOf(full), meter = METER }) {
  const fallen = Math.log2(full / Math.max(key, full * 1e-9));
  const follow = fallen < 0 ? meter.followDown : meter.followUp; // (proofs/Proofs/FilmTone.lean's `stops` holds for any share)
  const stops = clamp(follow * fallen, -meter.down, meter.up) - meter.sun * clamp(sunShare, 0, 1);
  const target = base * 2 ** stops;
  if (reduced || !(last > 0)) return target;
  const gap = Math.log2(target / last);
  const step = (gap > 0 ? meter.rise : meter.fall) * Math.max(0, dt);
  return last * 2 ** clamp(gap, -step, step);
}

export const glareLine = (exposure) => filmInverse(METER.white) / Math.max(exposure, METER.least);
