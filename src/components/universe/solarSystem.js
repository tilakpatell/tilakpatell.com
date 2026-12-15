// The Solar System in the stations’ moving frame. Astra supplies the JPL
// orbits (including their eccentricities and inclinations), the geocentric
// Moon and the bodies’ axes. We keep the Sun-to-Earth line on +X and one
// Earth distance fixed so every existing ship, station and save stays put.
// All other radii and distances use the same law as Earth and the Sun.
//
// solarSystemAt(ms) → an independent snapshot at UTC milliseconds.
// moveSolar(t), solarAt(id, t, out) take the shared clock in seconds.
// Navigation, collision and drawing hold the same live position arrays.

import { Matrix3, Vector3 } from 'three';
import { DAY, J2000, earth, orbit, rad, solar } from '../../astra/catalog';
import { MakeTime, Observer, ObserverVector, RotationAxis } from '../../astra/astronomy';
import { elements } from '../../astra/elements';
import { EARTH_ORBIT, EARTH_R, bodyRadius, moonOrbitOf, orbitOf } from '../../lib/space/milkyway';
import { EARTH, HOME_AT, MOON, SUN } from './layout';

const moon = solar[9];
const source = solar.slice(1, 10);
const idOf = (o) => o === earth ? EARTH : o.name.toLowerCase();
const COLOR = {
  mercury: '#afa9a2', venus: '#eee0b8', [EARTH]: '#5898d3', mars: '#c6815c',
  jupiter: '#d0ac91', saturn: '#dfc99f', uranus: '#b1dce0', neptune: '#6892d8', moon: '#aaa9a6',
};

// Astra’s ecliptic normal in its Y-up equatorial coordinates (catalog.js).
const north = new Vector3(0, Math.cos(23.43928 * rad), Math.sin(23.43928 * rad));
const greenwich = new Observer(0, 0, 0); // the equator at the prime meridian
const moonShare = 0.0121505856; // Earth-Moon barycentre correction, as in Astra’s updateSolar

function reference(ms) {
  const days = (ms - J2000) / DAY;
  const lunar = orbit(moon.i, days);
  const x = orbit(earth.i, days).addScaledVector(lunar, -moonShare);
  const unit = x.length();
  x.normalize();
  const z = x.clone().cross(north).normalize();
  const y = z.clone().cross(x);
  const toMap = new Matrix3().set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z);
  return { days, time: MakeTime(days), unit, lunar, toMap };
}

// Astra’s Moon uses the IAU north pole and prime meridian. Do the same
// for every measured map. In SphereGeometry, 0° is +X and east is −Z.
function orient(o, ref, out) {
  const axis = RotationAxis(o.name, ref.time);
  const pole = new Vector3(axis.north.x, axis.north.z, -axis.north.y);
  // The terrestrial rotation angle uses a different origin. Its pole is
  // too close to the reference pole to define Greenwich by crossing them.
  const prime = new Vector3();
  if (o === earth) {
    const g = ObserverVector(ref.time, greenwich, false);
    prime.set(g.x, g.z, -g.y).normalize();
  } else {
    prime.set(0, 1, 0).cross(pole).normalize().applyAxisAngle(pole, (axis.spin % 360) * rad);
  }
  const west = prime.clone().cross(pole);
  out.set(prime.x, pole.x, west.x, prime.y, pole.y, west.y, prime.z, pole.z, west.z);
  return out.premultiply(ref.toMap);
}

function position(o, ref, phase, out) {
  const satellite = o === moon;
  const p = satellite && phase == null ? ref.lunar.clone() : orbit(o.i, ref.days, phase);
  if (o === earth) p.addScaledVector(ref.lunar, -moonShare);
  const radius = satellite ? moonOrbitOf(EARTH_R, p.length() / earth.r) : orbitOf(p.length() / ref.unit);
  p.setLength(radius).applyMatrix3(ref.toMap).toArray(out);
  const centre = satellite ? HOME_AT : SUN.at;
  for (let i = 0; i < 3; i++) out[i] += centre[i];
  return radius;
}

export function solarSystemAt(ms) {
  const ref = reference(ms);
  const rows = source.map((o) => {
    const id = idOf(o);
    const at = o === earth ? HOME_AT : [0, 0, 0];
    const r = o === moon ? MOON.r : bodyRadius(o.r / earth.r);
    const orientation = orient(o, ref, new Matrix3());
    const radius = o === earth ? EARTH_ORBIT : position(o, ref, null, at);
    return { id, name: o === moon ? MOON.name : o.name, color: COLOR[id], at, r, orbit: radius, tilt: o.tilt, spin: o.spin, orientation, epoch: ms / 1000 };
  });
  return { planets: rows.slice(0, 8), bodies: rows.filter((row) => row.id !== EARTH) };
}

// The same epoch as worldsNow.js before a time is set. Keep the previous
// frame for the ship’s carry, which reads both times for the same step.
export const { planets: SOLAR_PLANETS, bodies: SOLAR_BODIES } = solarSystemAt(0);
export const SOLAR_MOVERS = SOLAR_BODIES.map((b) => b.id);
export const SOLAR_LAID = Object.fromEntries(SOLAR_BODIES.map((b) => [b.id, [...b.at]]));
const live = new Map(SOLAR_BODIES.map((b) => [b.id, b]));
const previous = new Map(SOLAR_BODIES.map((b) => [b.id, [...b.at]]));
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
    position(source.find((o) => idOf(o) === id), reference(t * 1000), null, out);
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
