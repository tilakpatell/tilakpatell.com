// Which star lights a point on the universe map, as plain numbers (the scene
// turns them into its lights; tested in Node).
//
// Every star is a light: the home sun, the suns out in deep space, both of
// the Twins (going round each other: their solids' positions, which
// deep.js's moveBinaries keeps up to date), the pulsar and the white dwarf,
// each with a colour, a strength and a reach. A star's weight at a point is
// its strength over the square of the distance (no more than at its own
// surface), cut off softly between its reach and half again. The heaviest
// is the key light, coming from that star; the second, if it counts for a
// tenth of the first, the fill; else a cool fill from the far side of the
// key and below, as the map always had one.
//
// How bright the key is goes by the square of the distance too (the owner's
// "different distances give different light amounts"): each star has a
// `full`, how far out its light is at the strength the map was always lit
// at, and past it the key falls as (full / distance)², lib/space/starlight.js.
// So the home system is lit as it was and the Core round it is not: a ship
// two thousand out from the sun is in the dusk of it. Deep space between the
// stars is never black: the key is floored. Inside a nebula the ambient takes
// a quarter of its colour.
// And the light of space itself (sky/place.js's spaceLightAt, handed in as
// `space`): in a region's glow or near the galaxy's heart the ambient and
// the map's own cool fill lean toward its colour, by under a half;
// the key never, and with none (or its k at nought, as all through the
// Core) the numbers are the ones they were.
//
// STARS → [{ id, at, r, colour, strength, reach, full }]: the stars drawn
// GLOWS → the same, for a neighbourhood's glow (`glow: true`); HOLES → the
// same, for a black hole's disk (HOLE_LIGHT's numbers, `glow: true`); LIGHTS → all three
// holeLight({ id, at, r, disk }, k) → a black hole's light at its own size (r its shadow,
//   disk its disk): the Maw's, or a generated one's, the scene's from what's drawn near
//   (things/gargantuans.js's holes()); `k` how much of it, as far as it's faded in
// weightOf(star, point) → its weight there
// shareOf(star, point) → how much of the key's full strength the star gives there, 0 … 1:
//   by the square past its `full` (a star with none, a generated one handed in without it or
//   a nova: by its weight against the home sun's far out, as the map always had it)
// lightAt(point, { stars, nova, space }) → { key, fill: { id, dir (from the star
//   toward the point, unit), colour (linear [r, g, b]), strength }, ambient }
//   (`nova`, { at, colour, strength } while one burns, is one more star)
//   (`space`, { colour: linear [r, g, b], k: 0 … 1 }: the light of space at the point)
// sunFor(id, { positions, stars }) → the unit direction from a planet toward
//   the star that lights it
// litBy(point, { stars }) → the light that weighs most at a point (a LIGHTS row), or null
//   past every reach
// hueOf(id, { stars }) → that light's colour, linear [r, g, b] at a luminance of 1, or null
// WORLD_LIGHT = { most, least }: the share of the key a hand-made world takes at the nearest
//   and the farthest (the least is the key's own floor: a far world is dim, never lost);
//   worldShare(point, star) → that share for a world at `point` lit by `star` (a glow's is
//   never over 1: it is no sun), 0 for a world with no star at all
// daySideApproach(at, sunDir, radius, from, { dist }) → a point `dist`
//   radii from `at` on the side facing `sunDir`, as near the way `from` is
//   as it can be: arrivals see a lit world, not a black disc
// dayYaw(sunDir) → the turn of the map (about its up axis, as the scene's
//   map.rotation.y) that brings `sunDir` round to point at the camera, which
//   looks from +z: a world picked on the map is seen from its day side

import { orbitOf } from '../../lib/space/milkyway';
import { POSITIONS, SUN } from './layout';
import { DEEP_SOLIDS, PULSAR_GLARE, WONDERS } from './deep';
import { SPREAD } from './scale';
import { NEIGHBOURHOODS, offsetFrom } from './neighbourhoods';
import { STARLIGHT, lightShare } from '../../lib/space/starlight';
import { starSpectrum } from '../../lib/space/starSpectrum';
import { linearOf, luma } from '../../lib/colour';
import { METER } from '../../lib/three/filmTone';

const solidAt = (id) => DEEP_SOLIDS.find((o) => o.id === id)?.at;

// (the reaches are the map's since it was scaled up, scale.js, and spread
// (SPREAD): the worlds lie 8,000 to 23,000 out from the home sun, the deep
// stars among them; every reach grows with the gaps, so each star lights
// what it lit before)
// (`full`: how far out a star's light is whole, before it falls by the square.
// The home sun's is three of its system's radii, so the stations, the belt
// and the way out of them are lit as they always were; a deep star's is where
// its fandoms' worlds go round it, 5,700 out, so the nearest of them is in
// more than the old light and the farthest in less; the Curve's sun's is the
// middle of its sector's spiral of worlds; a pulsar and a white dwarf, small
// as they are, light little past their own fields)
// SUN_LIGHT: the map's own light from the Sun (scene.js's sunLight), from where the Sun is, an orbit off. Light falls
// by the square of the distance (the owner: "make sure everything follows space physics"), here by the true distance
// from the Sun, its strength set so home, an orbit out, is as bright as the old home sun's light made the ring
// (890 · (RING / 85)^1.4 falling off as d^1.4: 890 / 85^1.4 wherever the ring stood); out to the heliopause. Nearer
// the Sun it is brighter, as the key is (SUN_MOST), and the camera stops down for it (lib/three/filmTone.js's meter)
export const SUN_LIGHT = Object.freeze({ intensity: (890 / 85 ** 1.4) * orbitOf(1) ** 2, range: orbitOf(120), decay: 2 });
// SUN_MOST: the most the Sun's key is of the whole light home has, by the square law, at the Sun's own face
export const SUN_MOST = (orbitOf(1) / SUN.r) ** 2;
// SUN_METER: the map's camera near the Sun. The film's meter stops down ten stops for a key over full
// (lib/three/filmTone.js's METER), and the Sun's key at its face is log2(SUN_MOST), over thirteen: inside about
// three of the Sun's radii a hull would be drawn up to 3.4 stops over what it is at home, white. The map's meter
// follows the key the whole way to the Sun's face, so a hull near the Sun is exposed as a hull at home is
export const SUN_METER = Object.freeze({ ...METER, down: Math.ceil(Math.log2(SUN_MOST)) });
// keyToward(now, want, dt, { full }) → the drawn key's strength a frame on. Up to the whole light home has (`full`) it
// moves as it always did, 2 a second; over it, by stops, as fast as the meter stops the camera down or opens it
// (SUN_METER's fall and rise), so key × exposure holds through the change. By the square law a key near the Sun is
// hundreds of home's: at 2 a second it took minutes to arrive while the camera had stopped down at once, a black hull
export function keyToward(now, want, dt, { full = KEY, meter = SUN_METER } = {}) {
  if (!(dt < Infinity)) return want;
  if (want <= full && now <= full) return now + Math.max(-2 * dt, Math.min(2 * dt, want - now));
  const from = Math.max(now, full * 1e-6);
  const gap = Math.log2(Math.max(want, full * 1e-6) / from);
  const step = (gap > 0 ? meter.fall : meter.rise) * Math.max(0, dt);
  return from * 2 ** Math.max(-step, Math.min(step, gap));
}
export const FULL = Object.freeze({ sun: orbitOf(1), star: 950 * SPREAD, curve: 3000, pulsar: 1500, dwarf: 1200, glow: 1500 * SPREAD });
export const STARS = [
  // (the Sun lights its whole system, out to the heliopause on the law the system is drawn on, lib/space/milkyway.js,
  // by the square of the distance all the way: whole at Earth's orbit, where home is, brighter nearer, to SUN_MOST)
  { id: 'sun', at: SUN.at, r: SUN.r, colour: '#fff6eb', strength: 1, reach: orbitOf(120), full: FULL.sun, most: SUN_MOST },
  // (a star can light further, as the home sun does, `light` says: the Rick and Morty sector's sun lights all of its sector, deep.js)
  ...WONDERS.filter((w) => w.kind === 'star').map((w) => ({ id: w.id, at: w.at, r: w.r, colour: w.color, strength: w.light?.strength ?? 0.8, reach: w.light?.reach ?? 7000 * SPREAD, full: w.light?.full ?? (w.sector ? FULL.curve : FULL.star) })),
  ...WONDERS.filter((w) => w.kind === 'binary').flatMap((w) => [
    { id: w.id, at: solidAt(w.id) ?? w.at, r: w.r, colour: w.color, strength: 0.5, reach: 7000 * SPREAD, full: FULL.star },
    { id: `${w.id}-2`, at: solidAt(`${w.id}-2`) ?? w.at, r: w.pair.r, colour: w.pair.color, strength: 0.5, reach: 7000 * SPREAD, full: FULL.star },
  ]),
  // (a pulsar is solid to its glare's edge, so its heat counts from there: starHeat.js's `glare`)
  ...WONDERS.filter((w) => w.kind === 'pulsar').map((w) => ({ id: w.id, at: w.at, r: w.r, glare: w.r * PULSAR_GLARE, colour: '#cfe6ff', strength: 0.3, reach: 3000 * SPREAD, full: FULL.pulsar })),
  ...WONDERS.filter((w) => w.kind === 'graveyard').map((w) => ({ id: w.id, at: w.at, r: w.r, colour: w.color, strength: 0.25, reach: 2500 * SPREAD, full: FULL.dwarf })),
];
// a neighbourhood with no star of its own is lit by its glow (neighbourhoods.js):
// a light alone, no star to flare or be eclipsed; LIGHTS is both, what lights a point
// (its light whole out past its worlds, 8,700 at the furthest: they are lit as they were)
export const GLOWS = NEIGHBOURHOODS.filter((n) => n.light).map((n) => ({ id: `glow:${n.id}`, at: offsetFrom(n, n.light.at), r: 50, colour: n.light.colour, strength: 0.8, reach: 7000 * SPREAD, full: FULL.glow, glow: true }));
// and a black hole's disk lights what's near it (the Maw's, deep.js): a glow's
// light, no star to flare or be eclipsed, gold as its disk burns; whole out
// to twice its pull's reach (maw.js's is ten shadows), then by the square,
// at the key's floor from about thirty shadows and gone past eighty.
// (Without it the home sun's far dusk lit a ship by the Maw, the disk
// blazing beside it and lighting nothing.) Every black hole lights so, by its
// own shadow: a generated one too, out in the endless space, as faded in as
// it's drawn (its weight, so it takes the key over smoothly as it comes).
export const HOLE_LIGHT = Object.freeze({ colour: '#ffbe78', strength: 0.3, full: 20, reach: 80 });
export const holeLight = ({ id, at, r, disk }, k = 1) => ({ id: `glow:${id}`, at, r: disk, colour: HOLE_LIGHT.colour, strength: HOLE_LIGHT.strength * k, reach: r * HOLE_LIGHT.reach, full: r * HOLE_LIGHT.full, glow: true });
export const HOLES = WONDERS.filter((w) => w.kind === 'black-hole').map((w) => holeLight(w));
export const LIGHTS = [...STARS, ...GLOWS, ...HOLES];
const HOME = STARS[0];
const NEBULAE = WONDERS.filter((w) => w.kind === 'nebula');

export const KEY = 2.35; // the key light's strength in the home system, as the map was always lit
const FLOOR = 0.9; // and its least, out between the stars
// (the shade's light: the fill 0.45 and the ambient 0.4 till the sky's rework,
// both a stronger violet; a rock's or a hull's far side came out a flat lilac.
// A fifth less of each and nearer the sky's own blue, and a thing has a dark
// side again, still read against black)
const FILL = { colour: '#8497e6', strength: 0.36 };
const AMBIENT = { colour: '#a9b6ea', strength: 0.31 };

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function weightOf(star, point) {
  const d = len(sub(point, star.at));
  const r = star.r ?? 1;
  return (star.strength / Math.max(d * d, r * r)) * smooth(star.reach * 1.5, star.reach, d);
}
// (the home sun's weight 36,000 out: what a light with no `full` of its own is
// weighed against, a nova, or a generated star handed in without one: whole
// anywhere its weight is that or more)
export const FULL_AT = 6000 * SPREAD;
const FULL_WEIGHT = HOME.strength / (FULL_AT * FULL_AT);

export function shareOf(star, point) {
  const d = len(sub(point, star.at));
  const cut = smooth(star.reach * 1.5, star.reach, d);
  if (star.full > 0) return lightShare(d, star.full, { most: star.most ?? 1, least: 0 }) * cut; // (most: the Sun's, the square law to its face)
  return Math.min(1, weightOf(star, point) / FULL_WEIGHT);
}

export const WORLD_LIGHT = Object.freeze({ most: STARLIGHT.most, least: FLOOR / KEY });
export function worldShare(point, star) {
  if (!star) return 0;
  const d = len(sub(point, star.at));
  return lightShare(d, star.full ?? d, { most: star.glow ? 1 : WORLD_LIGHT.most, least: WORLD_LIGHT.least });
}

// the stars by weight at a point, heaviest first; past every star's reach, by
// the square of the distance alone, so there's always a nearest
function ranked(point, stars) {
  let list = stars.map((s) => ({ s, w: weightOf(s, point) })).filter((x) => x.w > 0);
  if (!list.length) list = stars.map((s) => ({ s, w: s.strength / Math.max(1, len(sub(point, s.at)) ** 2), uncut: true }));
  return list.sort((a, b) => b.w - a.w);
}

// how far the light of space takes the shade at its most: the ambient's
// colour and strength, and the cool fill's colour
export const SPACE = Object.freeze({ ambient: 0.45, lift: 0.25, fill: 0.4 });
const toward = (a, b, k) => a.map((c, i) => c + (b[i] - c) * k);

// Use the orbital and atmospheric spectrum for generated lights. Named
// stars retain their art direction and the home sun approaches solar white.
const incident = s => starSpectrum(s.system?.star?.class) ?? linearOf(s.colour);

export function lightAt(point, { stars = LIGHTS, nova = null, space = null } = {}) {
  const all = nova ? [...stars, { id: 'nova', at: nova.at, r: 1, colour: nova.colour, strength: nova.strength, reach: 4000 * SPREAD }] : stars;
  const [first, second] = ranked(point, all);
  const key = {
    id: first.s.id,
    dir: unit(sub(point, first.s.at)),
    colour: incident(first.s),
    strength: first.uncut ? FLOOR : Math.max(FLOOR, KEY * shareOf(first.s, point)),
  };
  const fill =
    second && !second.uncut && second.w > first.w * 0.1
      ? { id: second.s.id, dir: unit(sub(point, second.s.at)), colour: incident(second.s), strength: Math.min(1.2, Math.max(FILL.strength, KEY * shareOf(second.s, point) * 0.5)) }
      : // (else the map's cool fill: from the far side of the key, and from below)
        { id: null, dir: unit([-key.dir[0], 0.6 - key.dir[1] * 0.5, -key.dir[2]]), colour: linearOf(FILL.colour), strength: FILL.strength };
  // the ambient, a quarter of the way toward the colour of a nebula you're in
  let ambient = linearOf(AMBIENT.colour).map((c) => c * AMBIENT.strength);
  // (space's own light under it: the ambient toward its colour and a little up, the cool fill toward it)
  const k = space && space.k > 0 ? Math.min(1, space.k) : 0;
  if (k > 0) {
    ambient = toward(ambient, space.colour.map((c) => c * AMBIENT.strength), SPACE.ambient * k).map((c) => c * (1 + SPACE.lift * k));
    if (fill.id === null) fill.colour = toward(fill.colour, space.colour, SPACE.fill * k);
  }
  const neb = NEBULAE.find((w) => len(sub(point, w.at)) < (w.cloud ?? w.r)); // (in its gas: deep.js's cloud)
  if (neb) {
    const tint = linearOf(neb.colors[0]);
    ambient = ambient.map((c, i) => c * 0.75 + tint[i] * AMBIENT.strength * 0.25);
  }
  return { key, fill, ambient };
}

export function sunFor(id, { positions = POSITIONS, stars = LIGHTS } = {}) {
  const p = positions[id];
  const [first] = ranked(p, stars);
  return unit(sub(first.s.at, p));
}

// the colour of the light `id` (a star's, a glow's or a black hole's, LIGHTS), linear and
// its luminance 1: what a hand-made world is lit in (lib/three/bodyLight.js's `hue`), or null
export function hueOf(id, { stars = LIGHTS } = {}) {
  const s = stars.find((o) => o.id === id);
  if (!s) return null;
  const c = linearOf(s.colour);
  const y = Math.max(1e-4, luma(c));
  return c.map((v) => v / y);
}

export function litBy(point, { stars = LIGHTS } = {}) {
  const [first] = ranked(point, stars);
  return first && !first.uncut ? first.s : null;
}

export const dayYaw = (sun) => Math.atan2(-sun[0], sun[2]);

export function daySideApproach(at, sunDir, radius, from, { dist = 2.2 } = {}) {
  const s = unit(sunDir);
  const v = sub(from, at);
  let d = unit(v);
  const day = d[0] * s[0] + d[1] * s[1] + d[2] * s[2];
  if (day < 0) {
    // round to the rim of the day side, the nearest point of it to the way you came
    const k = v[0] * s[0] + v[1] * s[1] + v[2] * s[2];
    const rim = [v[0] - s[0] * k, v[1] - s[1] * k, v[2] - s[2] * k];
    // (straight from behind: any way round will do; level, if it can be)
    d = len(rim) > 1e-6 * (len(v) || 1) ? unit(rim) : unit(Math.abs(s[1]) < 0.9 ? [-s[2], 0, s[0]] : [1, 0, 0]);
  }
  return [at[0] + d[0] * dist * radius, at[1] + d[1] * dist * radius, at[2] + d[2] * dist * radius];
}
