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
// mapOf([x, y, z] pc, sunAt = [0, 0, 0]) → map units; pcOf(map, sunAt) → parsecs back
// bodyRadius(earthRadii) → u; earthRadiiOf(u) → back
// starRadius(suns) → u
// orbitOf(au) → u from its star; auOf(u) → back
// moonOrbitOf(planetRadiusU, orbitInPlanetRadii) → u from its planet
// ECLIPTIC_TILT → the Solar System's ecliptic against the galactic plane, the map's (60.2°, radians)
// systemPlane(seed) → { up, toMap(v) }: a generated system's own plane, at its own inclination to the galactic plane
//   (isotropic, as real systems' are: its north uniform on the sphere, from the seed), and a vector laid with that
//   plane's north up (+y) turned onto the map
// eclipticToMap([x, y, z]) → a vector laid with the ecliptic's north up (+y), the Sun on −x from Earth, turned onto the
//   map: about the map's z by ECLIPTIC_TILT, so the Sun stands that far above a level ship at home; mapToEcliptic back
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

export const mapOf = (pc, sunAt = [0, 0, 0]) => [sunAt[0] + pc[0] * U, sunAt[1] + pc[1] * U, sunAt[2] + pc[2] * U];
export const pcOf = (at, sunAt = [0, 0, 0]) => [(at[0] - sunAt[0]) / U, (at[1] - sunAt[1]) / U, (at[2] - sunAt[2]) / U];

export const bodyRadius = (earthRadii) => EARTH_R * earthRadii ** POWER;
export const earthRadiiOf = (u) => (u / EARTH_R) ** (1 / POWER);
export const starRadius = (suns) => bodyRadius(suns * SUNS);
export const orbitOf = (au) => EARTH_ORBIT * au ** POWER;
export const auOf = (u) => (u / EARTH_ORBIT) ** (1 / POWER);
export const moonOrbitOf = (planetRadius, orbitInRadii) => planetRadius * orbitInRadii ** POWER;

// The ecliptic is inclined 60.2° to the galactic plane (the angle between the IAU's north galactic pole and the
// ecliptic's north pole). With the map's plane the galaxy's and every ship level in it, the home system laid in the map's
// plane put its Sun on a level deck's horizon, edge-on (docs/decisions/2026-12-15-the-key-meets-a-level-ship-edge-on-
// till-systems-are-inclined.md). The turn is about the map's z, which keeps the Sun-to-Earth line in the map's x-y
// plane and lifts the Sun by the whole of the tilt as seen from home.
export const ECLIPTIC_TILT = (60.2 * Math.PI) / 180;
const TILT_COS = Math.cos(ECLIPTIC_TILT);
const TILT_SIN = Math.sin(ECLIPTIC_TILT);
export const eclipticToMap = ([x, y, z]) => [x * TILT_COS + y * TILT_SIN, -x * TILT_SIN + y * TILT_COS, z];
export const mapToEcliptic = ([x, y, z]) => [x * TILT_COS - y * TILT_SIN, x * TILT_SIN + y * TILT_COS, z];

// A generated system's plane: real systems' planes point every way, the Solar System's at 60.2° to the galaxy's, so a
// system's north is drawn uniform on the sphere from its seed (two numbers from a small mixer of it). Its frame: `up`
// that north, `east` level in the map's plane (or the map's x where `up` is the map's), `north` their cross.
// (the real-scale relayout's step 2: docs/superpowers/plans/2026-12-16-the-real-scale-relayout.md)
function mix(seed) {
  // (a generator's seed is a BigInt, hash64.js's: its low 32 bits; a number's own)
  let a = (typeof seed === 'bigint' ? Number(seed & 0xffffffffn) ^ Number((seed >> 32n) & 0xffffffffn) : Math.floor(Math.abs(seed))) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function systemPlane(seed) {
  const r = mix(seed);
  const y = 2 * r() - 1;
  const a = 2 * Math.PI * r();
  const s = Math.sqrt(1 - y * y);
  const up = [s * Math.cos(a), y, s * Math.sin(a)];
  const lx = Math.hypot(up[0], up[2]) > 1e-9 ? [-up[2], 0, up[0]] : [1, 0, 0];
  const ll = Math.hypot(...lx);
  const east = lx.map((v) => v / ll);
  const north = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
  const toMap = ([x, yy, z]) => [east[0] * x + up[0] * yy + north[0] * z, east[1] * x + up[1] * yy + north[1] * z, east[2] * x + up[2] * yy + north[2] * z];
  return { up, east, north, toMap };
}

// a hole's shadow is SHADOW of its Schwarzschild radii across (2.95325 km to a sun's mass)
export const SHADOW = 2.6;
export const holeShadow = (suns) => bodyRadius((SHADOW * 2.95325 * suns) / EARTH_KM);

// The jump between stars: its tunnel grows with the logarithm of the way, as
// Astra's courses do, between a least and a most. Inside a system it is the
// length it has always been (nav.js's HYPER.length).
export const IN_SYSTEM_JUMP = 2.45;
export const JUMP = Object.freeze({ least: 4, most: 12, per: 1.5 });
export const jumpSeconds = (lightYears) => Math.min(JUMP.most, Math.max(JUMP.least, JUMP.least + JUMP.per * Math.log10(1 + Math.max(0, lightYears))));
