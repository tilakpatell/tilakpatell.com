import { describe, expect, it } from 'vitest';
import { FINE, ORBIT_CYCLE, REV_K, bodiesAt, moonAt, orbitAt, revsFor, spaceTime, turnAt } from './orbits';
import { yearAt } from '../../../lib/space/year';
import { archOrbits, WIDE_MAX } from './systems';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const planet = { id: 'E:1,0:0:0', at: [241000, 30, 5000], centre: [240000, 0, 5000], orbit: 1000, revs: revsFor(1000), radius: 40 };
const moon = { id: 'E:1,0:0:0:0', orbit: 120, phase: 1.1, revs: revsFor(120), tilt: 0.2, radius: 6 };

describe('orbitAt', () => {
  it('is where the generator put it at t = 0, and keeps its distance', () => {
    expect(len(orbitAt(planet, 0), planet.at)).toBeLessThan(1e-9);
    for (const t of [1, 1e3, 1e6, 1.7e9]) expect(len(orbitAt(planet, t), planet.centre)).toBeCloseTo(len(planet.at, planet.centre), 6);
  });
  it('goes round a whole number of times in FINE cycles, so the end of them meets the start', () => {
    expect([ORBIT_CYCLE, REV_K, FINE, revsFor(1000), revsFor(250), revsFor(2600)]).toEqual([65536, 4, 64, 4, 32, 61 / 64]);
    for (let out = 60; out < 60000; out *= 1.3) expect(Number.isInteger(revsFor(out) * FINE), `out ${out}`).toBe(true);
    const far = { ...planet, at: [242600, 30, 5000], orbit: 2600, revs: revsFor(2600) };
    for (const p of [planet, far]) {
      expect(len(orbitAt(p, ORBIT_CYCLE * FINE), orbitAt(p, 0))).toBeLessThan(1e-6);
      for (const k of [1, 7, 419]) expect(len(orbitAt(p, k * ORBIT_CYCLE * FINE - 1e-3), orbitAt(p, k * ORBIT_CYCLE * FINE + 1e-3))).toBeLessThan(1e-3);
      for (const k of [1, 7, 26855]) expect(len(orbitAt(p, k * ORBIT_CYCLE - 1e-3), orbitAt(p, k * ORBIT_CYCLE + 1e-3))).toBeLessThan(1e-3);
    }
  });
  it('keeps Kepler’s law to a part in a hundred out to 2,600, and to four out to the widest system', () => {
    const off = (out) => Math.abs(ORBIT_CYCLE / revsFor(out) / yearAt(out) - 1);
    for (let out = 60; out <= 2600; out += 19) expect(off(out), `out ${out}`).toBeLessThan(0.01);
    // (planets stand a whole reach apart, so one goes round as far out as WIDE_MAX: there a year is fifteen
    // sixty-fourths of a cycle, and a sixty-fourth is a bigger share of it)
    for (let out = 2600; out <= WIDE_MAX; out += 19) expect(off(out), `out ${out}`).toBeLessThan(0.04);
  });
  it('gives a planet a shorter year than its neighbour outside it, nearer in than 2,600', () => {
    // (the generator puts a planet's neighbour at least 76 further out. Further out two could share a year,
    // where a sixty-fourth is more than 76's worth, though none of 10,109 neighbours in 225 sectors do: two
    // that did would only keep their distance, never passing)
    for (let out = 240; out + 76 <= 2600; out += 19) expect(revsFor(out + 76), `out ${out}`).toBeLessThan(revsFor(out));
  });
  it('leaves a planet on whole turns a cycle where it was', () => {
    // (the law before the finer one: 2π · revs · frac(t / ORBIT_CYCLE))
    const was = (revs, t) => 2 * Math.PI * revs * (t / ORBIT_CYCLE - Math.floor(t / ORBIT_CYCLE));
    for (const revs of [1, 4, 32])
      for (const t of [0, 123.4, 1e6, 1.7e9 + 0.5]) {
        const d = turnAt(revs, t) - was(revs, t);
        expect(Math.cos(d), `${revs} at ${t}`).toBeCloseTo(1, 9);
      }
  });
  it('stays smooth with the clock days or years from its epoch', () => {
    const most = (2 * Math.PI * len(planet.at, planet.centre) * planet.revs) / ORBIT_CYCLE / 60;
    for (const t0 of [1.7e9, 1e10]) {
      const step = len(orbitAt(planet, t0 + 1 / 60), orbitAt(planet, t0));
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThanOrEqual(most + 1e-6);
    }
  });
  it('carries a moon round its planet, and lists a system’s bodies where they are', () => {
    for (const t of [0, 500, 1e9]) expect(len(moonAt(moon, planet, t), orbitAt(planet, t))).toBeCloseTo(120, 6);
    const sys = { id: 'E:1,0:0', at: planet.centre, star: { size: 150 }, planets: [{ ...planet, moonList: [moon] }] };
    expect(bodiesAt(sys, 0).map((b) => [b.id, b.kind])).toEqual([['E:1,0:0', 'star'], [planet.id, 'planet'], [moon.id, 'moon']]);
  });
  it('starts a moon at its phase in the x-z plane, tilted about x, and lets a tilted one leave that plane', () => {
    const base = orbitAt(planet, 0);
    const off = moonAt(moon, planet, 0).map((v, a) => v - base[a]);
    const { orbit: o, phase: f, tilt: k } = moon;
    const want = [o * Math.cos(f), -o * Math.sin(f) * Math.sin(k), o * Math.sin(f) * Math.cos(k)];
    off.forEach((v, a) => expect(v).toBeCloseTo(want[a], 9));
    let off_plane = 0;
    for (const t of [0, 3000, 9000, 20000, 40000]) off_plane = Math.max(off_plane, Math.abs(moonAt(moon, planet, t)[1] - orbitAt(planet, t)[1]));
    expect(off_plane).toBeGreaterThan(1);
    const flat = { ...moon, tilt: 0 };
    for (const t of [0, 3000, 9000]) expect(moonAt(flat, planet, t)[1] - orbitAt(planet, t)[1]).toBeCloseTo(0, 9);
  });
  it('carries a planet round its star and a moon round its planet the same way: anticlockwise from above', () => {
    // (its turn about up: r × v, upward)
    const about = (r, v) => r[2] * v[0] - r[0] * v[2];
    const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    for (const t of [0, 5000, 1.7e9]) {
      const [p0, p1] = [orbitAt(planet, t), orbitAt(planet, t + 1)];
      expect(about(less(p0, planet.centre), less(p1, p0))).toBeGreaterThan(0);
      for (const m of [moon, { ...moon, tilt: -0.5, phase: 4 }]) {
        const [m0, m1] = [less(moonAt(m, planet, t), p0), less(moonAt(m, planet, t + 1), p1)];
        expect(about(m0, less(m1, m0))).toBeGreaterThan(0);
      }
    }
  });
  it('reads the shared clock in seconds', () => expect(spaceTime(1.5e12)).toBe(1.5e9));

  it('fits Astra ellipses inside the established gap and begins at the saved position', () => {
    const outer = { ...planet, seed: 255n, at: [241500, 30, 5000], orbit: 1500, slot: 1370, revs: revsFor(1500) };
    const [, shaped] = archOrbits([{ ...planet }, outer]);
    const start = orbitAt(shaped, 0);
    expect(start).toEqual(outer.at);
    expect(shaped.inwardShare).toBeGreaterThan(.02);
    const apoapsis = len(start, outer.centre);
    const halfYear = ORBIT_CYCLE / (2 * outer.revs);
    const periapsis = len(orbitAt(shaped, halfYear), outer.centre);
    expect(periapsis / apoapsis).toBeCloseTo(1 - shaped.inwardShare, 10);
    expect(periapsis).toBeGreaterThanOrEqual(outer.slot);
    expect(periapsis - outer.radius - planet.radius - len(planet.at, planet.centre)).toBeGreaterThan(40);
    expect(len(orbitAt(shaped, halfYear + 1), orbitAt(shaped, halfYear)))
      .toBeGreaterThan(len(orbitAt(shaped, 1), start));
    expect(orbitAt(shaped, ORBIT_CYCLE * FINE)).toEqual(start);
  });
});
