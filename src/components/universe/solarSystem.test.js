import { afterEach, describe, expect, it } from 'vitest';
import { Matrix3, Vector3 } from 'three';
import { DAY, J2000, earth, orbit, rad, solar } from '../../astra/catalog';
import { HelioVector, RotationAxis } from '../../astra/astronomy';
import { EARTH_ORBIT, EARTH_R, bodyRadius, eclipticToMap, mapToEcliptic, moonOrbitOf, orbitOf } from '../../lib/space/milkyway';
import { EARTH, HOME_AT, MOON, SUN } from './layout';
import { SOLAR_MAPS } from './solarMaps';
import { SOLAR_BODIES, SOLAR_PLANETS, moveSolar, solarAt, solarOrbitPath, solarSystemAt } from './solarSystem';

const t = Date.UTC(2026, 11, 15, 7, 54, 12, 345) / 1000;
const matrix = (body) => new Matrix3().fromArray(body.orientation.elements);
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
// (the map holds the ecliptic tilted onto the galactic plane, milkyway.js's eclipticToMap: each check below reads a
// map vector back in the ecliptic's own frame, the Sun on −x from Earth and its north up, as the ephemeris gives it)
const flat = (v) => mapToEcliptic(v);
const fromSun = (at) => flat(at.map((x, i) => x - SUN.at[i]));

afterEach(() => moveSolar(0));

describe('the Solar System in the frame of the stations', () => {
  it('shares each planet between navigation and flight, with Earth already drawn as travel', () => {
    expect(SOLAR_PLANETS.map((p) => p.id)).toEqual(['mercury', 'venus', EARTH, 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
    expect(SOLAR_BODIES.map((p) => p.id).sort()).toEqual(Object.keys(SOLAR_MAPS).sort());
    for (const body of SOLAR_BODIES) {
      if (body.id !== MOON.id) expect(SOLAR_PLANETS).toContain(body);
      expect(body.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(matrix(body).determinant()).toBeCloseTo(1, 10);
    }
  });

  it('scales the instantaneous JPL distances and true mean radii with the map’s existing law', () => {
    const { planets, bodies } = solarSystemAt(t * 1000);
    const days = (t * 1000 - J2000) / DAY;
    const moon = orbit(9, days);
    const sunToEarth = orbit(earth.i, days).addScaledVector(moon, -0.0121505856);
    expect(planets[2]).toMatchObject({ id: EARTH, at: HOME_AT, r: EARTH_R, orbit: EARTH_ORBIT });
    for (const [i, planet] of planets.entries()) {
      const real = solar[i + 1];
      expect(planet.r).toBeCloseTo(bodyRadius(real.r / earth.r), 9);
      const p = real === earth ? sunToEarth : orbit(real.i, days);
      expect(planet.orbit).toBeCloseTo(orbitOf(p.length() / sunToEarth.length()), 8);
      expect(distance(planet.at, SUN.at)).toBeCloseTo(planet.orbit, 8);
      expect(fromSun(planet.at)[0] / planet.orbit).toBeCloseTo(p.clone().normalize().dot(sunToEarth.clone().normalize()), 9);
    }
    const satellite = bodies.find((b) => b.id === MOON.id);
    expect(satellite.r).toBe(MOON.r);
    expect(distance(satellite.at, HOME_AT)).toBeCloseTo(moonOrbitOf(EARTH_R, moon.length() / earth.r), 9);
  });

  it('agrees with independent heliocentric vectors before and after distance compression', () => {
    // Check the complete transform against Astronomy Engine’s planetary
    // series in equatorial J2000 coordinates, including the sign of north.
    const north = new Vector3(0, -Math.sin(23.43928 * rad), Math.cos(23.43928 * rad));
    for (const ms of [J2000, Date.UTC(2026, 11, 15), Date.UTC(2040, 0, 1)]) {
      const vector = (name) => {
        const { x, y, z } = HelioVector(name, new Date(ms));
        return new Vector3(x, y, z);
      };
      const earthPosition = vector('Earth');
      const x = earthPosition.clone().normalize();
      const z = x.clone().cross(north).normalize();
      const y = z.clone().cross(x);
      for (const row of solarSystemAt(ms).planets) {
        const v = vector(row.name);
        const reference = new Vector3(v.dot(x), v.dot(y), v.dot(z));
        const drawn = new Vector3(...fromSun(row.at));
        expect(drawn.angleTo(reference) / rad, row.name).toBeLessThan(0.16);
        expect(Math.abs(drawn.length() / orbitOf(v.length() / earthPosition.length()) - 1), row.name).toBeLessThan(0.001);
      }
    }
  });

  it('aligns the north poles with the IAU axes and keeps the direction of retrograde spins', () => {
    const { bodies } = solarSystemAt(t * 1000);
    const days = (t * 1000 - J2000) / DAY;
    const x = orbit(earth.i, days).addScaledVector(orbit(9, days), -0.0121505856).normalize();
    for (const body of bodies) {
      const { north } = RotationAxis(body.id === MOON.id ? 'Moon' : body.name, days);
      const axis = new Vector3(north.x, north.z, -north.y);
      expect(flat(body.orientation.elements.slice(3, 6))[0], body.id).toBeCloseTo(x.dot(axis), 9);
      if (body.id === 'venus' || body.id === 'uranus') {
        const next = solarSystemAt(t * 1000 + 60000).bodies.find((b) => b.id === body.id);
        const facing = new Vector3(1, 0, 0).applyMatrix3(next.orientation).applyMatrix3(matrix(body).transpose());
        expect(facing.z).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the Sun over Greenwich at UTC noon within the seasonal equation of time', () => {
    // Subsolar longitudes east and latitudes north from the Sun’s apparent
    // equatorial coordinates and Greenwich sidereal time. Our map uses the
    // instantaneous geometric Sun, so allow 0.02° for aberration and JPL fits.
    for (const [ms, lon, lat] of [
      [J2000, 0.821, -23.034],
      [Date.UTC(2024, 2, 20, 12), 1.827, 0.146],
      [Date.UTC(2024, 11, 21, 12), -0.427, -23.439],
    ]) {
      const globe = solarSystemAt(ms).planets[2];
      const sun = new Vector3(...eclipticToMap([-1, 0, 0])).applyMatrix3(matrix(globe).transpose());
      expect(Math.abs(Math.atan2(-sun.z, sun.x) * 180 / Math.PI - lon)).toBeLessThan(0.02);
      expect(Math.abs(Math.asin(sun.y) * 180 / Math.PI - lat)).toBeLessThan(0.02);
    }
  });

  it('points the Moon’s near side towards Earth through the April 2024 eclipse and the next full moon', () => {
    for (const [ms, sunward] of [[Date.UTC(2024, 3, 8, 18), -1], [Date.UTC(2024, 3, 23, 23, 49), 1]]) {
      const moon = solarSystemAt(ms).bodies.find((p) => p.id === MOON.id);
      const direction = new Vector3(...moon.at).normalize();
      const prime = new Vector3(1, 0, 0).applyMatrix3(moon.orientation);
      expect(flat(direction.toArray())[0] * sunward).toBeGreaterThan(0.999);
      expect(prime.dot(direction)).toBeLessThan(-0.98);
    }
  });

  it('lays the ecliptic at its inclination to the galactic plane: the Sun 60.2° over a level deck at home', () => {
    const sun = SUN.at.map((x, i) => x - HOME_AT[i]);
    expect(Math.asin(sun[1] / Math.hypot(...sun)) / rad).toBeCloseTo(60.2, 9);
    expect(Math.hypot(...sun)).toBeCloseTo(EARTH_ORBIT, 6);
    // (every planet's path lies in the tilted ecliptic, Mercury's own 7° aside: none on the map's plane)
    for (const body of SOLAR_PLANETS) if (body.id !== EARTH) expect(Math.abs(fromSun(body.at)[1]) / body.orbit, body.id).toBeLessThan(0.13);
  });

  it('moves in place at the shared clock’s fractional seconds and keeps a historical read separate', () => {
    const mars = SOLAR_BODIES.find((p) => p.id === 'mars');
    const held = mars.at;
    moveSolar(t);
    const before = [...held];
    moveSolar(t + 0.5);
    expect(mars.at).toBe(held);
    expect(mars.epoch).toBe(t + 0.5);
    expect(distance(before, held)).toBeGreaterThan(0);
    expect(distance(before, held)).toBeLessThan(0.1);
    expect(solarAt('mars', t)).toEqual(before);
    expect(held).toEqual(solarAt('mars', t + 0.5));
    expect(solarAt('unknown', t)).toBeNull();
  });

  it('draws inclined, eccentric paths through the current centres, with the Moon’s path around Earth', () => {
    moveSolar(t);
    for (const body of [...SOLAR_PLANETS, SOLAR_BODIES.find((p) => p.id === MOON.id)]) {
      const path = solarOrbitPath(body.id, 64);
      expect(path).toHaveLength(65);
      expect(path[0]).toEqual(body.at);
      expect(path[64]).toEqual(path[0]);
      const radii = path.map((p) => distance(p, body.id === MOON.id ? HOME_AT : SUN.at));
      expect(Math.max(...radii) / Math.min(...radii)).toBeGreaterThan(body.id === 'mercury' ? 1.27 : 1.005);
      if (body.id === 'mercury') expect(Math.max(...path.map((p) => fromSun(p)[1]))).toBeGreaterThan(body.orbit * 0.09);
    }
  });
});
