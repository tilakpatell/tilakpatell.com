// The main asteroid belt and Jupiter's Trojans, from Kepler (pure: no three.js, tested in Node).
//
// The belt is the cloud of orbits between Mars and Jupiter. It is a thick torus, not a ring on a plate. Each body
// is an ellipse round the Sun: its semi-major axis drawn from the belt's measured spread (2.06 to 3.3 AU, emptied
// at the Kirkwood gaps, where Jupiter's resonances clear the orbits), its eccentricity and inclination from the
// belt's own spread (a mean eccentricity of about 0.14, a mean inclination of about 9°, some to 30° and more), its
// node, perihelion and mean anomaly at random. A point on the ellipse is found by Kepler's equation, then taken onto
// the map on the site's one law (lib/space/milkyway.js's orbitOf: its distance from the Sun compressed, its
// direction kept), so a body inclined 10° stands 10° out of the plane here too. The Trojans share Jupiter's orbit
// 60° ahead of it (L4) and 60° behind (L5), each swinging about its point.
//
// What is physical: the orbital elements' spread, the gaps at the resonances' semi-major axes (a ratio of the
// periods: P = a^1.5 years), the Trojans' points, the angles. What is compressed: distance from the Sun (orbitOf's
// power law, as for every planet). The bodies' own sizes are on the body law (bodyRadius).
//
// KIRKWOOD: the gaps, at the semi-major axis where an orbit's period is a simple fraction of Jupiter's
// beltWeight(a) → 0 … 1: how many orbits have semi-major axis a (AU), relative to the belt's most
// sampleBelt(n, seed) → [{ a, e, i, node, peri, M }] (AU, radians): n orbits of the main belt
// sampleTrojans(n, seed, jupiterLongitude) → n orbits of the Trojans, about L4 and L5 of a Jupiter at that longitude
// eclipticAt(orbit, M?) → [x, y, z] AU from the Sun, the ecliptic's frame (z its north)
// onMap(xyz, sunAt) → [x, y, z] on the map: the Sun at sunAt, the ecliptic's north up (+y), distance by orbitOf
// longitudeOnMap(at, sunAt) → the ecliptic longitude (radians) of a point on the map, as onMap lays it
// densityField({ samples, seed, jupiterAt, sunAt }) → { at(x, y, z) → 0 … 1, inner, outer, top } on the map: how
//   thick the belt's and the Trojans' bodies are at a point, against the belt's thickest (a share of the volume's)
// periodYears(a) → Kepler's third law round the Sun

import { eclipticToMap, mapToEcliptic, orbitOf } from '../../lib/space/milkyway';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// (the gaps' semi-major axes from the period ratio with Jupiter's 11.862 years: a = 5.2026 (p/q)^(2/3); depth how
// empty, width the half-width in AU, as the numbered asteroids' histogram shows them)
export const KIRKWOOD = Object.freeze([
  Object.freeze({ ratio: '3:1', au: 2.502, depth: 0.93, width: 0.014 }),
  Object.freeze({ ratio: '5:2', au: 2.825, depth: 0.9, width: 0.012 }),
  Object.freeze({ ratio: '7:3', au: 2.958, depth: 0.7, width: 0.008 }),
  Object.freeze({ ratio: '2:1', au: 3.279, depth: 0.97, width: 0.03 }),
]);
// the belt's edges in AU: the 4:1 resonance and the ν6 secular one hold the inner edge, the 2:1 the outer
export const MAIN_BELT = Object.freeze({ inner: 2.06, outer: 3.3, sigmaE: 0.11, sigmaI: 0.15, perihelion: 1.67 });
// Jupiter's orbit, and the Trojans' swing about each point (half-width in longitude, radians)
export const TROJANS = Object.freeze({ a: 5.2026, spreadA: 0.12, sigmaE: 0.05, sigmaI: 0.22, swing: 30 * DEG, l4Share: 0.6 });

export const periodYears = (a) => a ** 1.5;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function beltWeight(a) {
  const { inner, outer } = MAIN_BELT;
  if (a < inner - 0.02 || a > outer + 0.05) return 0;
  // (rising from the inner edge, the inner and middle belt the fullest, the outer belt past the 2:1 thinning)
  let w = smooth(inner - 0.02, inner + 0.06, a) * (1 - 0.4 * smooth(2.9, 3.25, a)) * (1 - smooth(outer, outer + 0.05, a));
  for (const g of KIRKWOOD) w *= 1 - g.depth * Math.exp(-(((a - g.au) / g.width) ** 2));
  return w;
}

// a seeded uniform draw (mulberry32): the same belt every time, without three.js
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rayleigh = (rand, sigma) => sigma * Math.sqrt(-2 * Math.log(1 - rand()));

export function sampleBelt(n, seed = 1801) {
  const rand = seeded(seed);
  const { inner, outer, sigmaE, sigmaI, perihelion } = MAIN_BELT;
  const out = [];
  while (out.length < n) {
    const a = inner - 0.02 + rand() * (outer + 0.07 - inner);
    if (rand() > beltWeight(a)) continue;
    const e = rayleigh(rand, sigmaE);
    // (a Mars-crosser is not a belt body: its perihelion inside Mars's aphelion, 1.67 AU)
    if (e > 0.4 || a * (1 - e) < perihelion) continue;
    const s = rayleigh(rand, sigmaI);
    if (s >= 0.6) continue;
    out.push({ a, e, i: Math.asin(s), node: rand() * TAU, peri: rand() * TAU, M: rand() * TAU });
  }
  return out;
}

// (the Trojans: on Jupiter's orbit, their mean longitude 60° ahead or behind Jupiter's and swinging about it; the
// orbit's longitude of perihelion is what places the body, so its mean anomaly is set from the longitude wanted)
export function sampleTrojans(n, seed = 1906, jupiterLongitude = 0) {
  const rand = seeded(seed);
  const out = [];
  for (let k = 0; k < n; k++) {
    const lead = rand() < TROJANS.l4Share ? 1 : -1;
    const swing = Math.sin(rand() * TAU) * TROJANS.swing * Math.sqrt(rand());
    const a = TROJANS.a + (rand() - 0.5) * 2 * TROJANS.spreadA * rand();
    const e = Math.min(0.2, rayleigh(rand, TROJANS.sigmaE));
    const i = Math.asin(Math.min(0.7, rayleigh(rand, TROJANS.sigmaI)));
    const node = rand() * TAU;
    const peri = rand() * TAU;
    const lambda = jupiterLongitude + lead * 60 * DEG + swing;
    out.push({ a, e, i, node, peri, M: (((lambda - peri) % TAU) + TAU) % TAU, lead });
  }
  return out;
}

// Kepler's equation, E − e sin E = M, by Newton's method
export function eccentricAnomaly(M, e) {
  // (a comet's e near 1 converges slowly from π: iterate till the step is gone, at most 60 times)
  const m = ((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let E = e < 0.8 ? m : Math.PI;
  for (let k = 0; k < 60; k++) {
    const step = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-12) break;
  }
  return E + (M - m);
}

// (`peri` here is the argument of perihelion's sum with the node, the longitude of perihelion ϖ, as JPL's tables
// give it; the in-plane angle from the node is ϖ − Ω)
export function eclipticAt({ a, e, i, node, peri, M }, at = M) {
  const E = eccentricAnomaly(at, e);
  const x = a * (Math.cos(E) - e);
  const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = peri - node;
  const u = x * Math.cos(w) - y * Math.sin(w);
  const v = x * Math.sin(w) + y * Math.cos(w);
  return [Math.cos(node) * u - Math.sin(node) * v * Math.cos(i), Math.sin(node) * u + Math.cos(node) * v * Math.cos(i), v * Math.sin(i)];
}

// (the ecliptic's x, its y and its north onto the map's x, −z and +y: a turn, not a mirror, the same hand as
// solarSystem.js's frame, whose north is up)
// (laid with the ecliptic's north up, then turned onto the map by its inclination to the galactic plane: milkyway.js's
// eclipticToMap; `flat` is the ecliptic's own frame, which the density field is sampled and read in)
function flat([x, y, z]) {
  const r = Math.hypot(x, y, z);
  const k = r > 0 ? orbitOf(r) / r : 0;
  return [x * k, z * k, -y * k];
}
export function onMap(xyz, sunAt = [0, 0, 0]) {
  const p = eclipticToMap(flat(xyz));
  return [sunAt[0] + p[0], sunAt[1] + p[1], sunAt[2] + p[2]];
}
const flatOf = (at, sunAt) => mapToEcliptic([at[0] - sunAt[0], at[1] - sunAt[1], at[2] - sunAt[2]]);
const longitudeFlat = (p) => Math.atan2(-p[2], p[0]);
export const longitudeOnMap = (at, sunAt = [0, 0, 0]) => longitudeFlat(flatOf(at, sunAt));

// The bodies' density on the map, from a sample of their orbits: an axisymmetric table in (distance from the Sun's
// axis, height) for the belt, and one in (distance, height, longitude from L4 or L5) for the Trojans, each count
// over its cell's volume, against the belt's fullest cell. Read at a point, the table's cell, smoothly.
export function densityField({ samples = 60000, seed = 1801, jupiterAt = null, sunAt = [0, 0, 0] } = {}) {
  const inner = orbitOf(MAIN_BELT.inner * (1 - 0.4));
  const outer = orbitOf(MAIN_BELT.outer * 1.4);
  const top = orbitOf(MAIN_BELT.outer) * 0.6;
  const NR = 96;
  const NY = 48;
  const belt = new Float32Array(NR * NY);
  const dR = (outer - inner) / NR;
  const dY = (2 * top) / NY;
  const cellOf = (R, Y) => {
    const ir = Math.floor((R - inner) / dR);
    const iy = Math.floor((Y + top) / dY);
    return ir < 0 || ir >= NR || iy < 0 || iy >= NY ? -1 : ir * NY + iy;
  };
  for (const o of sampleBelt(samples, seed)) {
    const p = flat(eclipticAt(o));
    const c = cellOf(Math.hypot(p[0], p[2]), p[1]);
    if (c >= 0) belt[c]++;
  }
  let most = 0;
  for (let ir = 0; ir < NR; ir++) {
    const vol = TAU * (inner + (ir + 0.5) * dR) * dR * dY;
    for (let iy = 0; iy < NY; iy++) {
      belt[ir * NY + iy] /= vol;
      most = Math.max(most, belt[ir * NY + iy]);
    }
  }
  for (let c = 0; c < belt.length; c++) belt[c] /= most || 1;
  // (the Trojans, about a third as many as the main belt's bodies of a size, on Jupiter's orbit)
  const jLon = jupiterAt ? longitudeOnMap(jupiterAt, sunAt) : 0;
  const tr = orbitOf(TROJANS.a);
  const tInner = orbitOf(TROJANS.a - 0.6);
  const tOuter = orbitOf(TROJANS.a + 0.6);
  const tTop = tr * 0.6;
  const TR = 24;
  const TY = 24;
  const TL = 36;
  const dTR = (tOuter - tInner) / TR;
  const dTY = (2 * tTop) / TY;
  const dTL = (2 * 60 * DEG) / TL;
  const trojan = new Float32Array(TR * TY * TL);
  const tCell = (R, Y, dl) => {
    const ir = Math.floor((R - tInner) / dTR);
    const iy = Math.floor((Y + tTop) / dTY);
    const il = Math.floor((dl + 60 * DEG) / dTL);
    return ir < 0 || ir >= TR || iy < 0 || iy >= TY || il < 0 || il >= TL ? -1 : (ir * TY + iy) * TL + il;
  };
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const tN = Math.round(samples / 3);
  for (const o of sampleTrojans(tN, seed + 105, 0)) {
    const p = flat(eclipticAt(o));
    const lon = longitudeFlat(p);
    const dl = wrap(lon - o.lead * 60 * DEG);
    const c = tCell(Math.hypot(p[0], p[2]), p[1], dl);
    if (c >= 0) trojan[c]++;
  }
  // (each Trojan cell's count over its volume, on the belt's same scale: a body there per volume as a body in the belt)
  for (let ir = 0; ir < TR; ir++) {
    const R = tInner + (ir + 0.5) * dTR;
    const vol = R * dTL * dTR * dTY;
    for (let k = 0; k < TY * TL; k++) trojan[ir * TY * TL + k] /= vol * (most || 1);
  }
  const at = (x, y, z) => {
    const [dx, dy, dz] = flatOf([x, y, z], sunAt);
    const R = Math.hypot(dx, dz);
    let d = 0;
    if (R >= inner && R < outer && Math.abs(dy) < top) {
      const c = cellOf(R, dy);
      if (c >= 0) d = belt[c];
    }
    if (R >= tInner && R < tOuter && Math.abs(dy) < tTop) {
      const lon = Math.atan2(-dz, dx);
      for (const lead of [1, -1]) {
        const dl = wrap(lon - jLon - lead * 60 * DEG);
        const c = tCell(R, dy, dl);
        if (c >= 0) d = Math.max(d, 0.4 * trojan[c]);
      }
    }
    return Math.min(1, d);
  };
  return { at, inner, outer, top, trojans: { inner: tInner, outer: tOuter, top: tTop, longitude: jLon } };
}
