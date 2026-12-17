// The site's star light against real life, case by case: each case is one
// way a star's light behaves (its colour by temperature, the inverse square,
// the shade it leaves, the soft edge of a shadow by its disc), the number the
// site gives and the number real life gives, and how far apart they are in
// the case's own measure. Read by starCases.test.js, which holds each case's
// standing (passing, or failing by a recorded amount, so a fix or a slide
// shows) and prints the table (STAR_CASES=1). Pure numbers, no browser: what
// only a drawn picture can show is the light bench's (scripts/light/).
//
// CASES() → [{ id, group, what, site, real, off, unit, target, pass, owner, why }]
//   off: the distance in `unit` (stops: |log2| of the ratio; duv: CIE u′v′); pass: off ≤ target
// The real side is src/lib/light/realStar.js; the site's side is the code the map lights with.

import { starHex, starSpectrum } from '../../lib/space/starSpectrum';
import { linearOf } from '../../lib/colour';
import { CLASS_KELVIN, D65, EARTHSHINE, SHADE, adapt, discRadiusAtEqualLight, duv, irradiance, keyAlpha, starColour, xyzOfLinear } from '../../lib/light/realStar';
import { MATERIALS, SPACE as REAL, angularRadius, glintPeak } from '../../lib/light/physics';
import { orbitOf } from '../../lib/space/milkyway';
import { KEY, STARS, lightAt } from './lighting';
import { SHADE_FLOOR } from './skyLevel';
import { airless } from '../../lib/three/airless';
import { HULL_FILL } from './liveryCore';

const TARGET = Object.freeze({ duv: 0.006, stops: 1 / 3 });
const xyz = (rgb) => xyzOfLinear(rgb);
const abs2 = (r) => Math.abs(Math.log2(r));

const row = (c) => ({ ...c, pass: c.off <= c.target });

// the colour of a star's light, by class: the key a ship is lit by (starSpectrum, lighting.js's
// `incident`), and the disc drawn for it (starHex, near.js's star material)
function colours() {
  const out = [];
  for (const [cls, kelvin] of Object.entries(CLASS_KELVIN)) {
    const real = starColour(kelvin);
    const key = starSpectrum(cls);
    const disc = linearOf(starHex({ class: cls }));
    out.push(row({ id: `colour-key-${cls}`, group: 'colour', what: `${cls} star (${kelvin} K): the light on a ship`, site: key, real, off: duv(xyz(key), xyz(real)), unit: 'duv', target: TARGET.duv, owner: 'lib/space/starSpectrum.js' }));
    out.push(row({ id: `colour-disc-${cls}`, group: 'colour', what: `${cls} star: its drawn disc`, site: disc, real, off: duv(xyz(disc), xyz(real)), unit: 'duv', target: TARGET.duv, owner: 'lib/space/starSpectrum.js (starHex)' }));
    out.push(row({ id: `colour-same-${cls}`, group: 'colour', what: `${cls} star: disc and light one colour`, site: disc, real: key, off: duv(xyz(disc), xyz(key)), unit: 'duv', target: TARGET.duv, owner: 'lib/space/starSpectrum.js' }));
  }
  const sun = linearOf(STARS[0].colour);
  out.push(row({ id: 'colour-sun', group: 'colour', what: 'the Sun, white-balanced to itself', site: sun, real: [1, 1, 1], off: duv(xyz(sun), D65), unit: 'duv', target: TARGET.duv, owner: 'universe/lighting.js' }));
  // (a camera on daylight, D65, sees the Sun a little warm, as the site's '#fff6eb' had it till 2026-12-16; the site
  // is balanced on the Sun, a G star's light white, so this row is the one held as failing)
  const d65Sun = adapt(xyz(starColour(5772)), D65, D65);
  out.push(row({ id: 'colour-sun-d65', group: 'colour', what: 'the Sun, on a daylight (D65) camera', site: sun, real: d65Sun, off: duv(xyz(sun), adapt(xyz([1, 1, 1]), xyz(starColour(6504)), D65)), unit: 'duv', target: TARGET.duv, owner: 'universe/lighting.js' }));
  return out;
}

// the inverse square: the key on a ship along a line out from the Sun, against home's (Earth's orbit), and the
// same in real life
function distances() {
  const sun = STARS[0];
  const home = orbitOf(1);
  const keyAt = (d) => lightAt([sun.at[0] + d, sun.at[1], sun.at[2]], { stars: [sun] }).key.strength;
  const atHome = keyAt(home);
  const out = [];
  for (const [name, d] of [
    ['4 radii', 4 * sun.r],
    ['Mercury', orbitOf(0.387)],
    ['Venus', orbitOf(0.723)],
    ['Earth (home)', home],
    ['Mars', orbitOf(1.524)],
    ['Jupiter', orbitOf(5.2)],
    ['Neptune', orbitOf(30)],
    ['heliopause', orbitOf(120)],
  ]) {
    const site = keyAt(d) / atHome;
    const real = irradiance(d, home);
    out.push(row({ id: `square-${name.split(' ')[0].toLowerCase()}`, group: 'distance', what: `the Sun's light at ${name}, against home`, site, real, off: abs2(site / real), unit: 'stops', target: TARGET.stops, owner: 'universe/lighting.js (KEY, FULL, FLOOR)' }));
  }
  return out;
}

// the shade: what lights a face turned from the star, against the lit face (deep space: starlight alone)
function shade() {
  const rock = SHADE_FLOOR;
  const hull = SHADE_FLOOR + HULL_FILL / KEY;
  return [
    row({ id: 'shade-rock-deep', group: 'shade', what: "a rock's dark side, deep space", site: rock, real: SHADE.deep, off: abs2(rock / SHADE.deep), unit: 'stops', target: TARGET.stops, owner: 'universe/skyLevel.js (SHADE_FLOOR)', why: 'the owner: "very very dark"; a floor kept on purpose' }),
    row({ id: 'shade-hull-deep', group: 'shade', what: "a hull's dark side, deep space", site: hull, real: SHADE.deep, off: abs2(hull / SHADE.deep), unit: 'stops', target: TARGET.stops, owner: 'universe/liveryCore.js (HULL_FILL)', why: 'a fill with no source, a named stopgap (ship-light lead)' }),
    row({ id: 'shade-hull-leo', group: 'shade', what: "a hull's dark side low over a lit Earth", site: hull, real: SHADE.lowEarthOrbit, off: abs2(hull / SHADE.lowEarthOrbit), unit: 'stops', target: TARGET.stops, owner: 'reflections lane (planet-shine)', why: 'planet-shine is the probe, not counted here' }),
    row({ id: 'earthshine', group: 'shade', what: "the Moon's night side by earthshine", site: null, real: EARTHSHINE, off: NaN, unit: 'stops', target: TARGET.stops, owner: 'not measured: the bench draws it', why: 'a picture, not a number' }),
  ];
}

// the soft edge of a shadow: its width goes with the star's angular radius; the site's hero shadow is a fixed
// filter (lib/three/light/heroShadow.js's SOFT), the same under every star and at every distance
function penumbra() {
  const out = [];
  for (const cls of ['M', 'K', 'G', 'A', 'B']) {
    const real = discRadiusAtEqualLight(CLASS_KELVIN[cls]) / REAL.sunRadius;
    out.push(row({ id: `penumbra-${cls}`, group: 'penumbra', what: `a shadow's soft edge under a ${cls} star, at the Sun's light`, site: 1, real, off: abs2(1 / real), unit: 'stops', target: 0.5, owner: 'lib/three/light/heroShadow.js (shadows lane)' }));
  }
  const sun = STARS[0];
  const near = angularRadius(sun.r, 4 * sun.r) / angularRadius(sun.r, orbitOf(1));
  out.push(row({ id: 'penumbra-near-sun', group: 'penumbra', what: "a shadow's soft edge four of the Sun's radii out", site: 1, real: near, off: abs2(1 / near), unit: 'stops', target: 0.5, owner: 'lib/three/light/heroShadow.js (shadows lane)' }));
  return out;
}


// a polished glint: the site draws a star as a point light (three's GGX), but since 2026-12-16 the key's lobe is
// widened by its star's disc where it is drawn (lib/three/light/finish.js's slDiscRough: realStar.js's keyAlpha,
// α′ = √(α² + (sin θ / 2)²)), so its peak is F0 · E / (4π α′²); a real star's disc caps it (physics.js's
// glintPeak). As a point (α′ = α) the peak near the Sun was tens of times the disc's and past what the map's
// half-float frame holds (65,504): an Inf, and NaN through the lens's blur (claude/sun-square-law's black hull
// with white speckles at four radii)
export const HALF_MAX = 65504;
function glints() {
  const sun = STARS[0];
  const home = orbitOf(1);
  const al = MATERIALS.aluminium;
  const alpha = al.roughness[0] ** 2;
  const f0 = al.f0[1];
  const out = [];
  for (const [name, d] of [['home', home], ['4 radii', 4 * sun.r]]) {
    const E = KEY * irradiance(d, home);
    const radius = angularRadius(sun.r, d);
    const drawn = keyAlpha(al.roughness[0], sun.r, d);
    const site = (f0 * E) / (4 * Math.PI * drawn * drawn);
    const real = glintPeak({ irradiance: E, radius, alpha, f0 });
    const tag = name.split(' ')[0];
    out.push(row({ id: `glint-${tag}`, group: 'glint', what: `polished aluminium's glint of the Sun at ${name}, by the square law`, site, real, off: abs2(site / real), unit: 'stops', target: 0.5, owner: 'ship-light lead (the key drawn as a disc: discAlpha)' }));
    out.push(row({ id: `glint-fits-${tag}`, group: 'glint', what: `that glint, in the map's half-float frame (${HALF_MAX})`, site, real: HALF_MAX, off: Math.max(0, Math.log2(site / HALF_MAX)), unit: 'stops', target: 0, owner: 'ship-light lead (pre-exposure, or the disc)' }));
  }
  return out;
}

// an airless rock lit from behind the eye: every photograph of a full Moon shows its disc as bright at the edge as
// in the middle (regolith, not Lambert: realStar.js's lommelSeeliger); a Lambert ball's edge is dark. The map's
// rocks take lib/three/airless.js's Lunar-Lambert law; a face near the limb (μ0 = μ = 0.2) against the middle
function rocks() {
  const limb = 0.2;
  const site = (limb * airless(limb, limb, 0)) / (1 * airless(1, 1, 0));
  const lambertBall = limb;
  return [
    row({ id: 'airless-full-limb', group: 'rock', what: "a full Moon's edge against its middle (airless.js)", site, real: 1, off: abs2(site), unit: 'stops', target: TARGET.stops, owner: 'lib/three/airless.js' }),
    row({ id: 'lambert-full-limb', group: 'rock', what: 'the same edge if a rock were Lambert (for scale)', site: lambertBall, real: 1, off: NaN, unit: 'stops', target: TARGET.stops, owner: '–', why: 'what airless.js avoids' }),
  ];
}

export const CASES = () => [...colours(), ...distances(), ...shade(), ...penumbra(), ...glints(), ...rocks()];

const fmt = (v) => (v == null ? '–' : Array.isArray(v) ? v.map((x) => x.toFixed(2)).join(' ') : Math.abs(v) < 0.01 || Math.abs(v) >= 1000 ? v.toExponential(1) : v.toFixed(3));
export function table(rows = CASES()) {
  const lines = ['| case | what | site | real | off | target | |', '| --- | --- | --- | --- | --- | --- | --- |'];
  for (const r of rows) lines.push(`| \`${r.id}\` | ${r.what} | ${fmt(r.site)} | ${fmt(r.real)} | ${Number.isNaN(r.off) ? '–' : `${r.off.toFixed(3)} ${r.unit}`} | ${Number(r.target.toFixed(3))} | ${Number.isNaN(r.off) ? 'not a number' : r.pass ? 'pass' : r.target > 0 ? `FAIL ×${(r.off / r.target).toFixed(1)}` : `FAIL, ${r.off.toFixed(1)} over`} |`);
  return lines.join('\n');
}
