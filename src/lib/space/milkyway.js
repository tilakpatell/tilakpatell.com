// The map is the real Milky Way: the frame a real place is given in, the one
// number that turns it into the flown map, and the one law a system is drawn
// on inside (docs/superpowers/specs/2026-12-14-the-map-is-the-real-milky-way-
// design.md). Pure numbers, no imports: the layout, the nav and the generator
// read this, never the other way.
//
// THE FRAME. A place is parsecs from the Sun in the frame the star field's
// catalogue is stored in (universe/sky/catalogFrame.js): +X to the Galactic
// centre, +Y to the south Galactic pole, +Z to Galactic longitude 90°. The
// rows of EQ_TO_PLATE are the J2000 equatorial → Galactic matrix with its
// second and third rows swapped and the pole's negated, the same numbers the
// catalogue was built with.
//
// THE MAP. Map units are parsecs times U, everywhere outside a system, with
// no curve: 20,000,000 to the parsec, so a system that is flown (orbits out
// to a few million units) is a tenth of the way to the nearest star at the
// most and no two systems meet.
//
// THE LAW. A system cannot be flown at its true proportions (Earth's orbit
// is 23,455 Earth radii), so inside one every length, a radius or an orbit,
// is drawn on one power, POWER, from two anchors: Earth's radius is EARTH_R
// and Earth's orbit EARTH_ORBIT. Bigger is bigger and further is further
// (proofs/Proofs/SystemLaw.lean: the law is strictly monotone, its inverse
// undoes it, and a planet outside its star in truth is outside it as drawn).
// Nothing is sized by hand.
//
// U, PC_LY, AU_PC, POWER, EARTH_R, EARTH_ORBIT, SUNS (a sun in Earth radii)
// plateOf(raDeg, decDeg, pc) → [x, y, z] parsecs in the frame
// plateOfAstra([x, y, z], unitsAPc) → the same frame from Astra's (src/astra: J2000 equatorial, +y to the north pole,
//   −z to RA 6h; kilometres, so unitsAPc is Astra's PC): its places read straight onto the map's
// mapOf([x, y, z] pc, sunAt = [0, 0, 0]) → map units; pcOf(map, sunAt) → parsecs back
// bodyRadius(earthRadii) → u; earthRadiiOf(u) → back
// starRadius(suns) → u
// orbitOf(au) → u from its star; auOf(u) → back
// moonOrbitOf(planetRadiusU, orbitInPlanetRadii) → u from its planet
// holeShadow(suns) → u: a black hole's shadow (SHADOW Schwarzschild radii), on the body's law
// (how big and how bright a far body is drawn is not here: that law is lib/space/apparent.js, the star field's)
// IN_SYSTEM_JUMP, jumpSeconds(lightYears) → how long the jump's tunnel is between stars

export const PC_LY = 3.26156;
export const AU_PC = 1 / 206264.806;
export const U = 20_000_000;

export const POWER = 0.6;
export const EARTH_R = 86;
export const EARTH_ORBIT = 150_000;
export const SUNS = 109.2; // the Sun's radius in Earth's (695,700 km over 6,371)
const EARTH_KM = 6371;

const EQ_TO_PLATE = Object.freeze([
  Object.freeze([-0.05487556, -0.87343709, -0.48383502]),
  Object.freeze([0.86766615, 0.19807637, -0.45598378]),
  Object.freeze([0.49410943, -0.44482963, 0.74698224]),
]);
const RAD = Math.PI / 180;

export function plateOf(raDeg, decDeg, pc) {
  const ra = raDeg * RAD;
  const dec = decDeg * RAD;
  const e = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  return EQ_TO_PLATE.map((row) => (row[0] * e[0] + row[1] * e[1] + row[2] * e[2]) * pc);
}

// (Astra's vec(ra, dec, r) is r · (cos δ cos α, sin δ, −cos δ sin α): its x, −z, y are the equatorial x, y, z)
export function plateOfAstra([x, y, z], unitsAPc) {
  const e = [x / unitsAPc, -z / unitsAPc, y / unitsAPc];
  return EQ_TO_PLATE.map((row) => row[0] * e[0] + row[1] * e[1] + row[2] * e[2]);
}

export const mapOf = (pc, sunAt = [0, 0, 0]) => [sunAt[0] + pc[0] * U, sunAt[1] + pc[1] * U, sunAt[2] + pc[2] * U];
export const pcOf = (at, sunAt = [0, 0, 0]) => [(at[0] - sunAt[0]) / U, (at[1] - sunAt[1]) / U, (at[2] - sunAt[2]) / U];

export const bodyRadius = (earthRadii) => EARTH_R * earthRadii ** POWER;
export const earthRadiiOf = (u) => (u / EARTH_R) ** (1 / POWER);
export const starRadius = (suns) => bodyRadius(suns * SUNS);
export const orbitOf = (au) => EARTH_ORBIT * au ** POWER;
export const auOf = (u) => (u / EARTH_ORBIT) ** (1 / POWER);
export const moonOrbitOf = (planetRadius, orbitInRadii) => planetRadius * orbitInRadii ** POWER;

// a hole's shadow is SHADOW of its Schwarzschild radii across (2.95325 km to a sun's mass)
export const SHADOW = 2.6;
export const holeShadow = (suns) => bodyRadius((SHADOW * 2.95325 * suns) / EARTH_KM);

// The jump between stars: its tunnel grows with the logarithm of the way, as
// Astra's courses do, between a least and a most. Inside a system it is the
// length it has always been (nav.js's HYPER.length).
export const IN_SYSTEM_JUMP = 2.45;
export const JUMP = Object.freeze({ least: 4, most: 12, per: 1.5 });
export const jumpSeconds = (lightYears) => Math.min(JUMP.most, Math.max(JUMP.least, JUMP.least + JUMP.per * Math.log10(1 + Math.max(0, lightYears))));
