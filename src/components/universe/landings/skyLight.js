// The sky as a light on a landing: the rules. On the ground under a day sky
// the map's environment was still space's (the star field), so a figure was
// lit from one side by the key and by nothing a sky gives: no blue from
// overhead in its shade, no warmth thrown up from the sand it stands on.
// Here is what ./skyEnv.js makes into an environment and how strongly it
// lights: the dome in the landing's own colours (./sky.js's), the ground
// under it in the light that falls on it, the whole a set share of the key.
//
// SKY_LIGHT: share, the dome's light on a flat matte thing against the
//   sun's (a clear day's is about a fifth); floor, ceil, the environment's
//   strength kept between; from, the day below which it is space's again;
//   turn (radians) and step (a colour's channel), how far the sky moves
//   before it is made again; every, seconds between makings at most
// skyLevel(colours, key, day = 1) → the environment's strength (three's
//   scene.environmentIntensity): the dome's mean radiance L lights a matte
//   thing as a key of π·L would, so share · key / (π · L), kept within
//   floor…ceil, times the day
// bounceOf(ground, colours, e) → linear [r, g, b]: what the ground sends
//   back up, its colour times the light on it, the dome's and the sun's by
//   how high it stands (e, the sine of its elevation; the sun's light the
//   dome's over `share`, in the sun's own hue)
// skyState(sky, ground) → { colours: { zenith, horizon, sun }, ground, up, sun }
//   plain arrays of its own, from the foot scene's `sky` (./sky.js's vectors
//   and colours, which move on under it)
// skyChanged(prev, next) → whether next is far enough from prev to make again
//
// Pure: no three.js.

import { luma } from '../../../lib/colour';

export const SKY_LIGHT = Object.freeze({ share: 0.22, floor: 0.15, ceil: 1.5, from: 0.05, turn: 0.14, step: 0.06, every: 1 });

const rgb = (c) => (Array.isArray(c) ? [c[0], c[1], c[2]] : [c.r, c.g, c.b]);
const xyz = (v) => (Array.isArray(v) ? [v[0], v[1], v[2]] : [v.x, v.y, v.z]);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const domeOf = (colours) => {
  const z = rgb(colours.zenith);
  const h = rgb(colours.horizon);
  return [(z[0] + h[0]) / 2, (z[1] + h[1]) / 2, (z[2] + h[2]) / 2];
};

export function skyLevel(colours, key, day = 1) {
  if (!colours) return 1;
  const mean = Math.max(luma(domeOf(colours)), 1e-9);
  return clamp((SKY_LIGHT.share * key) / (Math.PI * mean), SKY_LIGHT.floor, SKY_LIGHT.ceil) * clamp(day, 0, 1);
}

export function bounceOf(ground, colours, e) {
  const dome = domeOf(colours);
  const sun = rgb(colours.sun);
  const hue = Math.max(luma(sun), 1e-9);
  const direct = (luma(dome) * clamp(e, 0, 1)) / SKY_LIGHT.share;
  const g = rgb(ground);
  return [0, 1, 2].map((i) => g[i] * (dome[i] + (sun[i] / hue) * direct));
}

export function skyState(sky, ground) {
  return {
    colours: { zenith: rgb(sky.colours.zenith), horizon: rgb(sky.colours.horizon), sun: rgb(sky.colours.sun) },
    ground: rgb(ground),
    up: xyz(sky.up),
    sun: xyz(sky.sun),
  };
}

const angle = (a, b) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
const apart = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

export function skyChanged(prev, next) {
  if (!prev) return true;
  if (angle(prev.up, next.up) > SKY_LIGHT.turn || angle(prev.sun, next.sun) > SKY_LIGHT.turn) return true;
  if (apart(prev.ground, next.ground) > SKY_LIGHT.step) return true;
  return ['zenith', 'horizon', 'sun'].some((k) => apart(prev.colours[k], next.colours[k]) > SKY_LIGHT.step);
}
