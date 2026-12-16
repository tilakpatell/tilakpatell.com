// The Solar System past Neptune, as volumes (pure: no three.js, tested in Node).
//
// The Kuiper belt is a thick ring beyond Neptune: the cold classical bodies between the 3:2 and 2:1 resonances with
// Neptune (42 to 48 AU, nearly circular, inclinations of a few degrees), the hot ones on the same orbits tilted to
// 30° and more, and the plutinos in the 3:2 at 39.4 AU, Pluto's. The scattered disc is the orbits Neptune flung out:
// perihelia near 30 to 40 AU, semi-major axes to hundreds of AU, eccentric and steep. The long-period comets come in
// from the Oort cloud on orbits at any inclination, half of them retrograde. The Oort cloud is a far shell, about
// 2,000 to 100,000 AU, all but round. The heliosphere is the bubble the solar wind blows: the termination shock at
// about 90 AU, the heliopause at about 120 (where Voyager 1 and 2 crossed it), longer downwind of the Sun's way
// through the local cloud.
//
// What is physical: the orbits' spreads, the resonances' semi-major axes (P = a^1.5 years against Neptune's 164.8),
// the shapes and the angles. What is compressed: distance from the Sun, by lib/space/milkyway.js's orbitOf (the
// power law every planet is laid on), so the Oort cloud's 100,000 AU is 150,000 × 100,000^0.6 units out, not
// 100,000 times Earth's. None of this is bright: the Kuiper belt is drawn faint as the main belt is, and the comet
// cloud, the Oort shell and the heliosphere are seen only on the map, as a real eye would see none of them.
//
// KUIPER, SCATTERED, OORT, HELIOSPHERE: their numbers in AU
// sampleKuiper(n, seed) → orbits { a, e, i, node, peri, M } (AU, radians), as mainBelt.js's: cold, hot and plutinos
// sampleScattered(n, seed), sampleComets(n, seed) → the scattered disc's orbits, the long-period comets'
// oortPoints(n, seed, sunAt) → points on the map in the Oort shell
// heliosphereShape(direction) → AU from the Sun to the heliopause along a unit vector in the ecliptic's frame
// shellOnMap(au) → its radius on the map (orbitOf)

import { orbitOf } from '../../lib/space/milkyway';
import { seeded } from './mainBelt';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const rayleigh = (rand, sigma) => sigma * Math.sqrt(-2 * Math.log(1 - rand()));

export const NEPTUNE_A = 30.07;
// (the resonances with Neptune: a = 30.07 (p/q)^(2/3); the cold belt's share of the classical bodies about a third)
export const KUIPER = Object.freeze({ plutino: 39.4, inner: 42, outer: 48, coldShare: 0.35, plutinoShare: 0.2, coldI: 2.5 * DEG, hotI: 16 * DEG });
export const SCATTERED = Object.freeze({ q: [30, 40], a: [50, 500] });
export const OORT = Object.freeze({ inner: 2000, outer: 100000 });
// (Voyager 1 crossed the termination shock at 94 AU and the heliopause at 121.6; Voyager 2 at 84 and 119. The nose
// points about to ecliptic longitude 255°, latitude 5°: the Sun's way through the local interstellar cloud)
export const HELIOSPHERE = Object.freeze({ shock: 90, nose: 120, tail: 300, noseLon: 255 * DEG, noseLat: 5 * DEG });

export const shellOnMap = (au) => orbitOf(au);

export function sampleKuiper(n, seed = 1992) {
  const rand = seeded(seed);
  const out = [];
  for (let k = 0; k < n; k++) {
    const roll = rand();
    let a;
    let e;
    let i;
    if (roll < KUIPER.plutinoShare) {
      // (in the 3:2, their eccentricities to 0.3: Pluto's 0.25 brings it inside Neptune's orbit, and the resonance keeps them apart)
      a = KUIPER.plutino + (rand() - 0.5) * 0.4;
      e = Math.min(0.32, 0.05 + rayleigh(rand, 0.1));
      i = Math.abs(rayleigh(rand, 12 * DEG));
    } else {
      a = KUIPER.inner + rand() * (KUIPER.outer - KUIPER.inner);
      const cold = rand() < KUIPER.coldShare / (1 - KUIPER.plutinoShare);
      e = Math.min(0.2, rayleigh(rand, cold ? 0.04 : 0.08));
      i = rayleigh(rand, cold ? KUIPER.coldI : KUIPER.hotI);
    }
    out.push({ a, e, i: Math.min(i, 50 * DEG), node: rand() * TAU, peri: rand() * TAU, M: rand() * TAU });
  }
  return out;
}

export function sampleScattered(n, seed = 1996) {
  const rand = seeded(seed);
  const out = [];
  for (let k = 0; k < n; k++) {
    const q = SCATTERED.q[0] + rand() * (SCATTERED.q[1] - SCATTERED.q[0]);
    // (semi-major axes thinning outward: a log-uniform draw)
    const a = SCATTERED.a[0] * (SCATTERED.a[1] / SCATTERED.a[0]) ** rand();
    out.push({ a, e: 1 - q / a, i: Math.min(60 * DEG, rayleigh(rand, 20 * DEG)), node: rand() * TAU, peri: rand() * TAU, M: rand() * TAU });
  }
  return out;
}

// (long-period comets: from the Oort cloud, their inclinations uniform on the sphere, so cos i is uniform from −1 to
// 1 and half go round backwards; perihelia inside a few AU, where one is seen, the rest of the orbit far out)
export function sampleComets(n, seed = 1997) {
  const rand = seeded(seed);
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = 1000 * 30 ** rand();
    const q = 0.3 + rand() * 4.7;
    out.push({ a, e: 1 - q / a, i: Math.acos(1 - 2 * rand()), node: rand() * TAU, peri: rand() * TAU, M: rand() * TAU });
  }
  return out;
}

// points in the Oort shell on the map: round, its bodies thinning outward as r^-3.5 (the models' law) between its
// inner and outer edge, every direction alike (the inner cloud a little flattened toward the ecliptic is left out)
export function oortPoints(n, seed = 1950, sunAt = [0, 0, 0]) {
  const rand = seeded(seed);
  const out = [];
  const lo = OORT.inner ** -2.5;
  const hi = OORT.outer ** -2.5;
  for (let k = 0; k < n; k++) {
    // (r^-3.5 by volume is r^-1.5 by radius: invert its cumulative, r^-2.5 uniform between the edges')
    const au = (lo + rand() * (hi - lo)) ** (-1 / 2.5);
    const z = 1 - 2 * rand();
    const phi = rand() * TAU;
    const s = Math.sqrt(1 - z * z);
    const R = orbitOf(au);
    out.push([sunAt[0] + R * s * Math.cos(phi), sunAt[1] + R * z, sunAt[2] - R * s * Math.sin(phi)]);
  }
  return out;
}

// the heliopause's distance along a direction ([x, y, z] in the ecliptic's frame, z north): the nose's 120 AU upwind,
// drawn out to the tail's 300 downwind, smoothly between
export function heliosphereShape([x, y, z]) {
  const l = Math.hypot(x, y, z) || 1;
  const n = [Math.cos(HELIOSPHERE.noseLat) * Math.cos(HELIOSPHERE.noseLon), Math.cos(HELIOSPHERE.noseLat) * Math.sin(HELIOSPHERE.noseLon), Math.sin(HELIOSPHERE.noseLat)];
  const c = (x * n[0] + y * n[1] + z * n[2]) / l;
  const k = (1 - c) / 2;
  return HELIOSPHERE.nose + (HELIOSPHERE.tail - HELIOSPHERE.nose) * k * k;
}
