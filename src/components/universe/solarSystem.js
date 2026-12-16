// The Solar System in the stations’ moving frame. Astra supplies the JPL
// orbits (including their eccentricities and inclinations), the geocentric
// Moon and the bodies’ axes. We keep the Sun-to-Earth line on +X and one
// Earth distance fixed so every existing ship, station and save stays put.
// All other radii and distances use the same law as Earth and the Sun.
//
// solarSystemAt(ms) → an independent snapshot at UTC milliseconds.
// moveSolar(t), solarAt(id, t, out) take the shared clock in seconds.
// Navigation, collision and drawing hold the same live position arrays.

import { DAY, J2000, base, moonShare, orbitKm, rad, tilt0 } from '../../astra/ephemeris';
import { UP, axisAngle, rotate } from '../../lib/flight/orient';
import { MakeTime, Observer, ObserverVector, RotationAxis } from '../../astra/astronomy';
import { elements } from '../../astra/elements';
import { EARTH_ORBIT, EARTH_R, bodyRadius, eclipticToMap, moonOrbitOf, orbitOf } from '../../lib/space/milkyway';
import { EARTH, HOME_AT, MOON, SUN } from './layout';
import { eclipticAt } from './mainBelt';

const solar = base.map(([name, r, , , spin, tilt], i) => ({ i, name, r, spin, tilt }));
const earth = solar[3];
const moon = solar[9];
const source = solar.slice(1, 10);
const idOf = (o) => o === earth ? EARTH : o.name.toLowerCase();
const COLOR = {
  mercury: '#afa9a2', venus: '#eee0b8', [EARTH]: '#5898d3', mars: '#c6815c',
  jupiter: '#d0ac91', saturn: '#dfc99f', uranus: '#b1dce0', neptune: '#6892d8', moon: '#aaa9a6',
};

// Astra’s ecliptic normal in its Y-up equatorial coordinates.
const north = [0, Math.cos(tilt0), Math.sin(tilt0)];
const greenwich = new Observer(0, 0, 0); // the equator at the prime meridian
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a, length = Math.sqrt(dot(a, a))) => [a[0] / length, a[1] / length, a[2] / length];

// The main belt's four largest bodies (JPL's small-body database, osculating elements at JD 2461200.5, 2026-06-13):
// a (AU), e, i, Ω, ω, M (degrees), mean radius (km) and a colour from the measured geometric albedo (Ceres 0.090,
// Vesta 0.423, Pallas 0.155, Hygiea 0.072). Two-body Kepler from that epoch: the mean motion is the Sun's, n = 2π/a^1.5
// per year. Positions near 2026 are good to a fraction of a degree; the giants' pull is left out.
const SBDB_EPOCH = 2461200.5 - 2451545.0; // days from J2000
const AU_KM = 149597870.7;
const MINOR = [
  ['ceres', 'Ceres', 2.765552595, 0.0796922951, 10.5880278, 80.2486268, 73.2942145, 274.4193464, 469.7, '#5a5853'],
  ['vesta', 'Vesta', 2.361365965, 0.0902037438, 7.1439255, 103.7012933, 151.4686478, 81.1901561, 262.7, '#aea89e'],
  ['pallas', 'Pallas', 2.769559011, 0.2307000996, 34.9327932, 172.8866193, 310.9699162, 254.2496522, 256.5, '#726f6a'],
  ['hygiea', 'Hygiea', 3.150974034, 0.1067092741, 3.8295299, 283.1198928, 312.4242387, 252.0344242, 203.6, '#4f4d4a'],
].map(([id, name, a, e, i, node, w, M, r, color]) => ({ minor: true, id, name, r, color, el: { a, e, i: i * rad, node: node * rad, peri: (node + w) * rad, M: M * rad } }));

// (km from the Sun in Astra's Y-up equatorial frame, as orbitKm gives a planet's; `phase` replaces the mean anomaly)
function minorKm(o, days, phase) {
  const n = (2 * Math.PI) / (365.25 * o.el.a ** 1.5);
  const M = phase ?? o.el.M + n * (days - SBDB_EPOCH);
  const [x, y, z] = eclipticAt(o.el, M);
  return [x * AU_KM, (y * Math.sin(tilt0) + z * Math.cos(tilt0)) * AU_KM, (z * Math.sin(tilt0) - y * Math.cos(tilt0)) * AU_KM];
}

function earthKm(days, lunar, phase) {
  const p = orbitKm(earth.i, days, phase);
  for (let i = 0; i < 3; i++) p[i] -= moonShare * lunar[i];
  return p;
}

function reference(ms) {
  const days = (ms - J2000) / DAY;
  const lunar = orbitKm(moon.i, days);
  const p = earthKm(days, lunar);
  const au = Math.sqrt(dot(p, p));
  const x = unit(p, au);
  const z = unit(cross(x, north));
  const y = cross(z, x);
  // (the ecliptic's frame turned onto the map, milkyway.js's eclipticToMap: a row of the map's coordinates is that
  // turn's mix of the ecliptic frame's rows, so every position and orientation below comes out tilted with it)
  const mix = (a, b, k, l) => [a[0] * k + b[0] * l, a[1] * k + b[1] * l, a[2] * k + b[2] * l];
  const [ex] = eclipticToMap([1, 0, 0]);
  const [ey] = eclipticToMap([0, 1, 0]);
  return { days, time: MakeTime(days), au, lunar, axes: [mix(x, y, ex, ey), mix(x, y, -ey, ex), z] };
}

// Astra’s Moon uses the IAU north pole and prime meridian. Do the same
// for every measured map. In SphereGeometry, 0° is +X and east is −Z.
// Write column-major numbers for Matrix4.setFromMatrix3 at draw time.
function orient(o, ref, out) {
  const axis = RotationAxis(o.name, ref.time);
  const pole = [axis.north.x, axis.north.z, -axis.north.y];
  // The terrestrial rotation angle uses a different origin. Its pole is
  // too close to the reference pole to define Greenwich by crossing them.
  let prime;
  if (o === earth) {
    const g = ObserverVector(ref.time, greenwich, false);
    prime = unit([g.x, g.z, -g.y]);
  } else {
    prime = rotate(axisAngle(pole, (axis.spin % 360) * rad), unit(cross(UP, pole)));
  }
  const west = cross(prime, pole);
  for (let i = 0; i < 3; i++) {
    out.elements[i] = dot(ref.axes[i], prime);
    out.elements[i + 3] = dot(ref.axes[i], pole);
    out.elements[i + 6] = dot(ref.axes[i], west);
  }
  return out;
}

function position(o, ref, phase, out) {
  const satellite = o === moon;
  const p = o.minor ? minorKm(o, ref.days, phase) : o === earth ? earthKm(ref.days, ref.lunar, phase) : satellite && phase == null ? ref.lunar : orbitKm(o.i, ref.days, phase);
  const distance = Math.sqrt(dot(p, p));
  const radius = satellite ? moonOrbitOf(EARTH_R, distance / earth.r) : orbitOf(distance / ref.au);
  const centre = satellite ? HOME_AT : SUN.at;
  for (let i = 0; i < 3; i++) out[i] = centre[i] + dot(ref.axes[i], p) * (radius / distance);
  return radius;
}

export function solarSystemAt(ms) {
  const ref = reference(ms);
  const rows = source.map((o) => {
    const id = idOf(o);
    const at = o === earth ? HOME_AT : [0, 0, 0];
    const r = o === moon ? MOON.r : bodyRadius(o.r / earth.r);
    const orientation = orient(o, ref, { elements: Array(9) });
    const radius = o === earth ? EARTH_ORBIT : position(o, ref, null, at);
    return { id, name: o === moon ? MOON.name : o.name, color: COLOR[id], at, r, orbit: radius, tilt: o.tilt, spin: o.spin, orientation, epoch: ms / 1000 };
  });
  const minor = MINOR.map((o) => {
    const at = [0, 0, 0];
    const orbit = position(o, ref, null, at);
    return { id: o.id, name: o.name, color: o.color, at, r: bodyRadius(o.r / earth.r), orbit, minor: true, epoch: ms / 1000 };
  });
  return { planets: rows.slice(0, 8), bodies: rows.filter((row) => row.id !== EARTH), minor };
}

// The same epoch as worldsNow.js before a time is set. Keep the previous
// frame for the ship’s carry, which reads both times for the same step.
export const { planets: SOLAR_PLANETS, bodies: SOLAR_BODIES, minor: SOLAR_MINOR } = solarSystemAt(0);
const MOVING = [...SOLAR_BODIES, ...SOLAR_MINOR];
export const SOLAR_MOVERS = MOVING.map((b) => b.id);
export const SOLAR_LAID = Object.fromEntries(MOVING.map((b) => [b.id, [...b.at]]));
const live = new Map(MOVING.map((b) => [b.id, b]));
const previous = new Map(MOVING.map((b) => [b.id, [...b.at]]));
let now = 0;
let last = 0;

export function moveSolar(t) {
  if (t === now) return;
  const ref = reference(t * 1000);
  last = now;
  now = t;
  for (const o of source) {
    const row = o === earth ? SOLAR_PLANETS[2] : live.get(idOf(o));
    if (o !== earth) {
      const was = previous.get(row.id);
      for (let i = 0; i < 3; i++) was[i] = row.at[i];
      row.orbit = position(o, ref, null, row.at);
    }
    orient(o, ref, row.orientation);
    row.epoch = t;
  }
  for (const o of MINOR) {
    const row = live.get(o.id);
    const was = previous.get(row.id);
    for (let i = 0; i < 3; i++) was[i] = row.at[i];
    row.orbit = position(o, ref, null, row.at);
    row.epoch = t;
  }
}

// a minor body's orbit traced on the map, as solarOrbitPath does a planet's
export function minorOrbitPath(id, segments = 128) {
  const o = MINOR.find((m) => m.id === id);
  if (!o) return [];
  const ref = reference(now * 1000);
  const path = [];
  for (let i = 0; i <= segments; i++) {
    const point = [0, 0, 0];
    position(o, ref, (i / segments) * 2 * Math.PI, point);
    path.push(point);
  }
  return path;
}

export function solarAt(id, t, out = [0, 0, 0]) {
  const row = live.get(id);
  if (!row) return null;
  const at = t === now ? row.at : t === last ? previous.get(id) : null;
  if (at) {
    for (let i = 0; i < 3; i++) out[i] = at[i];
  } else {
    // A time read from a save might be a finite number outside UTC dates.
    if (!Number.isFinite(new Date(t * 1000).getTime())) return null;
    position(source.find((o) => idOf(o) === id) ?? MINOR.find((o) => o.id === id), reference(t * 1000), null, out);
    if (!out.every(Number.isFinite)) return null;
  }
  return out;
}

// Trace a single orbit with the current elements. Astra's phase argument
// replaces a planet's mean anomaly but advances the Moon from its actual
// phase. Both paths begin and end exactly at the body's live chart mark.
export function solarOrbitPath(id, segments = 128) {
  const o = source.find((body) => idOf(body) === id);
  if (!o) return [];
  const at = o === earth ? HOME_AT : live.get(id).at;
  const ref = reference(now * 1000);
  const e = elements[o.i - 1];
  const phase = o === moon ? 0 : (e[3] - e[4] + (e[9] - e[10]) * ref.days / 36525) * rad;
  const path = [[...at]];
  for (let i = 1; i < segments; i++) {
    const point = [0, 0, 0];
    position(o, ref, phase + i * 2 * Math.PI / segments, point);
    path.push(point);
  }
  path.push([...at]);
  return path;
}
