import { describe, expect, it } from 'vitest';
import { ARRIVE, CHART_CELL, arrivalShip, chartCellOf, landingOf, readSpot, spotQuery, windowPoint } from './arrival';
import { readSpot as readSpotLight, spotQuery as spotQueryLight } from './spot';
import { angleBetween, chartOf, dirOfLatLon, frameAt } from './sphere';
import { fieldKey, planetField } from './field';
import { roundSpec } from './fixtures/generated';
import { EXPANSE, planetSpecOf } from './fixtures/expanse.js';

const R = 20000;
const round = roundSpec({ radius: R });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const deg = (r) => (r * 180) / Math.PI;
// the way from `from` to `to` on the sphere, clockwise from north, in degrees
function bearingTo(from, to) {
  const { east, north } = frameAt(from);
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  return (deg(Math.atan2(dot(d, east), dot(d, north))) + 360) % 360;
}
// a cell's step in degrees, read off its first band's middle
const stepOf = (radius) => 2 * (chartCellOf(-90, 0, radius).lat + 90);

describe('where the flight starts, over the spot it was sent to', () => {
  it('reads the spot from the one module the page reads the chart from', () => {
    expect(readSpot).toBe(readSpotLight);
    expect(spotQuery).toBe(spotQueryLight);
  });

  it('charts a round planet round the spot’s cell, and starts over the spot', () => {
    const l = landingOf(round, { lat: 12, lon: -40, bearing: 90 });
    const c = chartCellOf(12, -40, R);
    expect(l.spec.round.at).toEqual(dirOfLatLon(c.lat, c.lon));
    expect(l.chart).toBe(c.key);
    const chart = chartOf(l.spec.round.at, R);
    expect(angleBetween(chart.toDir(...l.start), dirOfLatLon(12, -40))).toBeLessThan(1e-9);
    expect(Math.hypot(...l.start)).toBeLessThanOrEqual(0.75 * CHART_CELL);
    // (a metre the way the flight's nose points, (−sin yaw, −cos yaw), is due east of the spot)
    const ahead = chart.toDir(l.start[0] - Math.sin(l.yaw), l.start[1] - Math.cos(l.yaw));
    expect(Math.abs(bearingTo(dirOfLatLon(12, -40), ahead) - 90)).toBeLessThan(0.5);
    // (and its places charted again round the cell's middle)
    expect(l.spec.pois[0].at).not.toEqual(round.pois[0].at);
    expect(angleBetween(chart.toDir(...l.spec.pois[0].at), round.pois[0].dir)).toBeLessThan(1e-6);
  });

  it('stands the sun where the dive saw it, when the spot names a noon', () => {
    const l = landingOf(round, { lat: 12, lon: -40, bearing: 90, noon: { lat: 12, lon: -40 } });
    expect(angleBetween(l.spec.round.noon, dirOfLatLon(12, -40))).toBeLessThan(1e-9);
    // (and read back from a link)
    const back = landingOf(round, readSpot(`?${spotQuery({ lat: 12, lon: -40, bearing: 90, noon: { lat: -5, lon: 170 } })}`));
    expect(angleBetween(back.spec.round.noon, dirOfLatLon(-5, 170))).toBeLessThan(1e-6);
    // (none named: the planet's own, as before)
    expect(landingOf(round, { lat: 12, lon: -40, bearing: 90 }).spec.round.noon).toBeUndefined();
    expect(landingOf(round, { lat: 12, lon: -40, bearing: 90, noon: null }).spec.round.noon).toBeUndefined();
  });

  it('heads the way it was heading, whichever way that is', () => {
    for (const bearing of [0, 45, 180, 300]) {
      const l = landingOf(round, { lat: -33, lon: 151, bearing });
      const chart = chartOf(l.spec.round.at, R);
      const ahead = chart.toDir(l.start[0] - Math.sin(l.yaw), l.start[1] - Math.cos(l.yaw));
      const off = Math.abs(((bearingTo(dirOfLatLon(-33, 151), ahead) - bearing + 540) % 360) - 180);
      expect(off, `bearing ${bearing}`).toBeLessThan(0.5);
    }
  });

  it('puts everyone in a cell on one chart, and two cells on two', () => {
    const c = chartCellOf(12, -40, R);
    // (500 m apart, both inside the cell)
    const a = { lat: c.lat, lon: c.lon, bearing: 0 };
    const b = { lat: c.lat + deg(500 / R), lon: c.lon, bearing: 0 };
    const la = landingOf(round, a);
    const lb = landingOf(round, b);
    expect(lb.chart).toBe(la.chart);
    expect(lb.spec.round.at).toEqual(la.spec.round.at);
    const chart = chartOf(la.spec.round.at, R);
    expect(angleBetween(chart.toDir(...la.start), dirOfLatLon(a.lat, a.lon))).toBeLessThan(1e-9);
    expect(angleBetween(chart.toDir(...lb.start), dirOfLatLon(b.lat, b.lon))).toBeLessThan(1e-9);
    expect(Math.hypot(lb.start[0] - la.start[0], lb.start[1] - la.start[1])).toBeCloseTo(500, 3);
    // (either side of a band's edge)
    const edge = -90 + (Number(c.key.split(',')[0]) + 1) * stepOf(R);
    const below = landingOf(round, { lat: edge - 0.01, lon: -40 });
    const above = landingOf(round, { lat: edge + 0.01, lon: -40 });
    expect(above.chart).not.toBe(below.chart);
    expect(above.spec.round.at).not.toEqual(below.spec.round.at);
  });

  it('cuts the sphere into cells of about 4 km', () => {
    for (const radius of [15000, 37500, 60000]) {
      const step = stepOf(radius);
      const n = Math.round(180 / step);
      expect(Math.abs(180 / n - step)).toBeLessThan(1e-9);
      const band = (Math.PI * radius) / n;
      expect(band, `${radius}`).toBeGreaterThanOrEqual(3000);
      expect(band, `${radius}`).toBeLessThanOrEqual(5500);
      for (const lat of [-90, 90]) {
        for (const lon of [-180, 180]) {
          const [i, j] = chartCellOf(lat, lon, radius).key.split(',').map(Number);
          expect(i).toBeGreaterThanOrEqual(0);
          expect(i).toBeLessThanOrEqual(n - 1);
          expect(j).toBeGreaterThanOrEqual(0);
          expect(j).toBeLessThanOrEqual(2 * n - 1);
        }
      }
      expect(chartCellOf(10, 180, radius)).toEqual(chartCellOf(10, -180, radius));
    }
  });

  it('keeps the buildable Expanse planets on one chart and in one room for every landing', () => {
    for (const { id } of EXPANSE) {
      const spec = planetSpecOf(id);
      expect(spec.buildable).toBe(true);
      if (spec.soft) {
        expect(landingOf(spec, { lat: 12, lon: -40 })).toBeNull();
        continue;
      }
      const chart = chartOf(spec.round.at, spec.round.radius);
      const build = [455, -1200];
      const height = planetField(spec).heightAt(...build);
      for (const [lat, lon] of [[12, -40], [-33, 151], [90, 180]]) {
        const d = dirOfLatLon(lat, lon);
        const l = landingOf(spec, { lat, lon, bearing: 90, noon: { lat, lon } });
        expect(l.chart).toBeNull();
        expect(l.spec.round.at).toEqual(spec.round.at);
        expect(l.spec.round.arrival).toEqual(l.start);
        expect(l.spec.pois).toEqual(spec.pois);
        expect(fieldKey(l.spec)).toBe(fieldKey(spec));
        expect(planetField(l.spec).heightAt(...build)).toBe(height);
        expect(l.spec.round.noon).toEqual(d);
        expect(angleBetween(chart.toDir(...l.start), d)).toBeLessThan(1e-9);
        const ahead = chart.toDir(l.start[0] - Math.sin(l.yaw), l.start[1] - Math.cos(l.yaw));
        expect(Math.abs(bearingTo(d, ahead) - 90)).toBeLessThan(0.5);
      }
    }
  });

  it('projects even the antipode into the fixed chart', () => {
    const l = landingOf({ ...round, buildable: true }, { lat: 0, lon: 180 });
    expect(l.start).toEqual([Math.PI * R, 0]);
    expect(Number.isFinite(l.yaw)).toBe(true);
  });

  it('starts an authored plane at its window point', () => {
    const spec = planetSpecOf('hoth');
    expect(spec.round).toBeNull();
    const l = landingOf(spec, { lat: 12, lon: -40, bearing: 90 });
    expect(l.start).toEqual(windowPoint(12, -40));
    expect(l.yaw).toBeCloseTo(-Math.PI / 2, 12);
    expect(l.chart).toBeNull();
    expect(l.spec).toBe(spec);
    // (the plane bake's window: longitude 0 is its middle, north is −z)
    expect(windowPoint(0, 0)).toEqual([0, 0]);
    expect(windowPoint(90, 0)[1]).toBeCloseTo(-10000, 9);
    expect(windowPoint(0, 90)[0]).toBeCloseTo(10000, 9);
  });

  it('flies a gas giant as it always has', () => {
    const gas = { ...planetSpecOf('e:1,0:0:1'), soft: true };
    expect(landingOf(gas, { lat: 12, lon: -40, bearing: 90 })).toBeNull();
  });

  it('never throws on junk', () => {
    expect(landingOf(round, null)).toBeNull();
    expect(landingOf(null, { lat: 1, lon: 2, bearing: 0 })).toBeNull();
    expect(landingOf(round, { lat: 'x', lon: 2 })).toBeNull();
    expect(landingOf(round, { lat: 90, lon: 180, bearing: 0 })?.start.every(Number.isFinite)).toBe(true);
    expect(landingOf(round, { lat: -90, lon: -180, bearing: 359 })?.start.every(Number.isFinite)).toBe(true);
    expect(Number.isFinite(landingOf(round, { lat: 90, lon: 0, bearing: 0 }).yaw)).toBe(true);
  });

  it('comes down low, descending, over the spot', () => {
    const l = landingOf(round, { lat: 12, lon: -40, bearing: 90 });
    const s = arrivalShip(l, () => 40);
    expect(s).toMatchObject({ x: l.start[0], z: l.start[1], y: 360, yaw: l.yaw, roll: 0, speed: ARRIVE.speed });
    expect(s.pitch).toBeLessThan(0);
    expect(s.speed).toBe(110);
    expect(arrivalShip(l, () => NaN).y).toBe(320);
  });
});
