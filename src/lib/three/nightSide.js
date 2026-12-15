// A world’s night side, lit by the sky alone. In space the side away from a
// star takes no sunlight. It was lifted to a seventh of the sun in a cool
// tint (the owner, of a planet from behind: “it looks like a black circle”),
// which read as a second, violet day; on the owner’s later word (2026-12-14,
// “photorealistic”, “like astra”) it is dark as a camera exposed for the day
// side sees it: a fiftieth of the sun, all but neutral (docs/decisions/
// 2026-12-14-the-night-side-is-dark.md). On the owner’s word “space is
// black” (2026-12-15) it is black: starlight is about a hundred-millionth of
// the sun, nothing a camera exposed for the day side records
// (docs/decisions/2026-12-15-a-night-side-is-black.md). What shows there is
// what is lit: a city’s lights, the
// air’s twilight at the terminator; and a world with its star right
// behind it glows round its limb, its air lit from behind, so its edge is a
// ring of light rather than a hole in the sky. The universe map’s planets
// (universe/planetShading.js) and the generated worlds and the galaxy’s
// (galaxy/bodyShaders.js) draw their night sides by it.
//
// NIGHT: the numbers. `day` and `deep`: the n·l above which a point is in
//   daylight (no night light) and below which it is wholly night; `share`:
//   how bright the night side is against the full sun on the same ground;
//   `tint`: starlight’s hue (made of no brightness: nightTint); `forward`: how
//   tight the backlit glow is round the line to the star; `rim`: how strong,
//   at most, against a rim’s full daylight strength
// nightOf(ndl) → 0 … 1, how much night light a point takes, from its n·l
// backlitOf(c) → 0 … 1, how much a limb glows with its star behind it, from the
//   cosine between the view (from the eye into the scene) and the way to the star
// nightTint() → starlight’s colour, linear [r, g, b], its luminance 1
// nightLight(full) → what a white ground’s night side gives, linear [r, g, b],
//   in a shader whose full sun on that ground is `full`
// NIGHT_GLSL: nightOf and backlitOf in GLSL, the same numbers

import { linearOf, luma } from '../colour';

export const NIGHT = Object.freeze({ day: 0.12, deep: -0.35, share: 0, tint: '#d3dcfb', forward: 6, rim: 1.2 });

const ease = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// (GLSL’s smoothstep is undefined with its edges the wrong way round: one minus the right way’s)
export const nightOf = (ndl) => 1 - ease(NIGHT.deep, NIGHT.day, ndl);
export const backlitOf = (c) => Math.max(c, 0) ** NIGHT.forward;

export function nightTint() {
  const c = linearOf(NIGHT.tint);
  const y = luma(c);
  return c.map((v) => v / y);
}
export const nightLight = (full) => nightTint().map((v) => v * NIGHT.share * full);

const f = (v, d = 3) => v.toFixed(d);
export const NIGHT_GLSL = /* glsl */ `
float nightOf(float ndl) { return 1.0 - smoothstep(${f(NIGHT.deep)}, ${f(NIGHT.day)}, ndl); }
float backlitOf(float c) { return pow(max(c, 0.0), ${f(NIGHT.forward, 1)}); }`;
