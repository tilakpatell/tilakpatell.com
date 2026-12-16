import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Matrix3, Matrix4, Vector3 } from 'three';
import { chartOf } from '../../../../lib/land/flight/sphere';
import { MORNING, bodyAxes, chartLight, dropAt, hostedFrame, morningOf } from './frame';
import { MORNING_UP } from '../../../../lib/land/flight/astraSpec';

// nav.js's own sums (src/astra/nav.js, tick's last lines), written out again: the frame the
// hosted one must equal where the camera stands on the landing spot itself
const radial = (a, b) => new Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
const mat = (x, y, z) => new Matrix3().setFromMatrix4(new Matrix4().makeBasis(x, y, z));
function navFrame({ a, b, height, heading, pitch, basis, o, fov, aspect }) {
  const n = radial(a, b);
  const eye = n.clone().multiplyScalar(1 + height);
  const pos = o.pos.clone().addScaledVector(eye.clone().applyMatrix3(basis), o.r);
  const up = n.clone().applyMatrix3(basis);
  const east = radial(a + Math.PI * 0.5, 0).applyMatrix3(basis).normalize();
  const north = east.clone().cross(up).negate().normalize();
  const fwd = north.clone().multiplyScalar(Math.cos(heading)).addScaledVector(east, Math.sin(heading)).normalize();
  const right = east.clone().multiplyScalar(Math.cos(heading)).addScaledVector(north, -Math.sin(heading)).normalize();
  const dir = up.clone().multiplyScalar(-Math.cos(pitch)).addScaledVector(fwd, Math.sin(pitch)).normalize();
  const screenUp = right.clone().cross(dir).normalize();
  const t = Math.tan(fov * Math.PI / 360);
  return { n, eye, pos, view: mat(right, screenUp, dir), scale: [t * aspect, t], right, screenUp, dir, basis };
}

// a body frame turned some way into space, as frame(o, day) turns it
const basisOf = (x, y, z) => new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)));
const o = { pos: new Vector3(1.2e8, -3e7, 4.4e7), r: 3100 };
const close = (a, b, eps) => a.toArray().forEach((v, i) => expect(v).toBeCloseTo(b.toArray()[i], eps));

// the site's camera as a three camera at chart metres, and what Astra sees of a chart point
function siteCamera(at, look, fov, aspect) {
  const c = new THREE.PerspectiveCamera(fov, aspect, 0.1, 1e6);
  c.position.set(...at);
  c.up.set(0, 1, 0);
  c.lookAt(...look);
  c.updateMatrixWorld(true);
  const e = c.matrixWorld.elements;
  return { c, cam: { at, right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]], back: [e[8], e[9], e[10]] } };
}
function astraNdc(f, chart, p, basis) {
  const R = chart.radius;
  const at = new Vector3(...chart.toDir(p[0], p[2])).multiplyScalar(1 + p[1] / R);
  const d = at.sub(f.eye).applyMatrix3(basis);
  const m = f.view.elements; // (columns: right, screen up, forward)
  const x = d.x * m[0] + d.y * m[1] + d.z * m[2];
  const y = d.x * m[3] + d.y * m[4] + d.z * m[5];
  const z = d.x * m[6] + d.y * m[7] + d.z * m[8];
  return [x / z / f.scale.x, y / z / f.scale.y];
}

describe('the frame Astra draws a hosted planet from', () => {
  it('is nav.js’s own frame where the camera stands on the landing spot', () => {
    for (const [a, b, heading, pitch, h] of [[0.3, 0.4, 0.2, 1.2, 2e-4], [2.1, -0.9, -1.4, 1.5, 3e-6], [-1.2, 1.1, 2.9, 0.8, 0.01]]) {
      const basis = basisOf(0.4, -1.1, 0.25);
      const nav = navFrame({ a, b, height: h, heading, pitch, basis, o, fov: 62, aspect: 16 / 9 });
      const chart = chartOf(nav.n.toArray(), o.r * 1000);
      // nav's axes, read back as chart vectors at the spot (+x east, +y up, −z north)
      const { toChart } = bodyAxes(chart, 0, 0);
      const local = basis.clone().transpose();
      const asChart = (v) => toChart(v.clone().applyMatrix3(local).toArray());
      const cam = { at: [0, h * chart.radius, 0], right: asChart(nav.right), up: asChart(nav.screenUp), back: asChart(nav.dir.clone().negate()) };
      const light = new Vector3(0.3, 0.8, -0.2).normalize();
      const f = hostedFrame({ chart, cam, fov: 62, aspect: 16 / 9, ground: 0, o, basis, light });
      close(f.eye, nav.eye, 9);
      close(f.pos, nav.pos, 3);
      f.view.elements.forEach((v, i) => expect(v).toBeCloseTo(nav.view.elements[i], 9));
      expect([f.scale.x, f.scale.y]).toEqual(nav.scale.map((v) => expect.closeTo(v, 12)));
      expect(f.clearance).toBeCloseTo(h, 12);
      close(f.local, basis.clone().transpose(), 12);
    }
  });

  it('puts a chart point where the site’s camera sees it, off the spot too, but for the sphere’s fall', () => {
    const basis = basisOf(-0.7, 0.3, 1.9);
    const chart = chartOf([0.2, 0.9, -0.4], o.r * 1000);
    let seen = 0;
    for (const [at, look] of [[[0, 1.8, 0], [30, 1.2, -40]], [[18000, 420, -26000], [18900, 300, -27400]], [[-41000, 90, 7000], [-41030, 88, 7400]]]) {
      const { c, cam } = siteCamera(at, look, 62, 16 / 9);
      const f = hostedFrame({ chart, cam, fov: 62, aspect: 16 / 9, ground: 0, o, basis, light: new Vector3(1, 0, 0) });
      for (const [dx, dy, dz] of [[20, -1, -30], [-200, 30, -600], [700, -40, -1600], [5, 0.5, -8]]) {
        const p = [at[0] + dx + (look[0] - at[0]) * 0.3, at[1] + dy, at[2] + dz + (look[2] - at[2]) * 0.3];
        const s = new Vector3(...p).project(c);
        if (s.z > 1 || Math.abs(s.x) > 1.2 || Math.abs(s.y) > 1.2) continue;
        // (the sphere falls under the chart's plane: put the point that far down the site's side)
        const fall = dropAt(p[0] - at[0], p[2] - at[2], chart.radius);
        const sf = new Vector3(p[0], p[1] - fall, p[2]).project(c);
        const [x, y] = astraNdc(f, chart, p, basis);
        expect(Math.abs(x - sf.x), `${at} ${p} x`).toBeLessThan(2e-3);
        expect(Math.abs(y - sf.y), `${at} ${p} y`).toBeLessThan(2e-3);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(8);
  });

  it('gives the star back as a chart vector that Astra’s frame agrees with', () => {
    const basis = basisOf(0.2, 0.5, -0.8);
    const chart = chartOf([0.6, -0.1, 0.79], o.r * 1000);
    const light = new Vector3(-0.4, 0.5, 0.77).normalize();
    for (const [x, z] of [[0, 0], [25000, -9000]]) {
      const l = chartLight(chart, x, z, light, basis);
      expect(Math.hypot(...l)).toBeCloseTo(1, 9);
      // (its height over the horizon is the same as Astra's up · light)
      const f = hostedFrame({ chart, cam: { at: [x, 0, z], right: [1, 0, 0], up: [0, 0, -1], back: [0, 1, 0] }, fov: 60, aspect: 1, ground: 0, o, basis, light });
      expect(l[1]).toBeCloseTo(f.up.dot(light), 9);
    }
  });

  it('falls as the sphere does: none at the camera, half the square over the radius near it', () => {
    expect(dropAt(0, 0, 3.1e6)).toBe(0);
    expect(dropAt(3000, 4000, 3.1e6)).toBeCloseTo(25e6 / 6.2e6, 4);
  });

  it('comes down in the planet’s morning: the star 0.7 up and climbing', () => {
    const o = { spin: 1.3 };
    const spun = (d) => new Matrix3().setFromMatrix4(new Matrix4().makeRotationY((d / 1.3) * 2 * Math.PI));
    const at = [0.6, 0.3, 0.74];
    const light = () => new Vector3(1, 0.1, 0).normalize();
    let updated = null;
    const d = morningOf(o, at, { frame: (_, day) => spun(day), update: (day) => (updated = day), light });
    const h = (day) => new Vector3(...at).normalize().applyMatrix3(spun(day)).dot(light());
    expect(updated).toBe(d);
    expect(d).toBeGreaterThanOrEqual(0);
    expect(d).toBeLessThan(1.3);
    expect(Math.abs(h(d) - MORNING)).toBeLessThan(0.08);
    expect(h(d + 0.01)).toBeGreaterThan(h(d));
  });

  it('looks through the year when this turn’s star never climbs that high: the spot’s polar night or low winter sun', () => {
    // (a world turning once a day round y, a year of 10 days, its pole tipped 60° so the star's declination
    // swings ±60°: on day 0 it stands 60° south, and a spot at 53° north never sees it)
    const o = { spin: 1, period: 10 };
    let season = 0;
    const spun = (d) => new Matrix3().setFromMatrix4(new Matrix4().makeRotationY(d * 2 * Math.PI));
    const light = () => {
      const dec = (-60 * Math.cos((season / 10) * 2 * Math.PI) * Math.PI) / 180;
      return new Vector3(Math.cos(dec), Math.sin(dec), 0);
    };
    const at = [0.6, 0.8, 0];
    const h = (day) => ((season = day), new Vector3(...at).applyMatrix3(spun(day)).dot(light()));
    let updated = null;
    const d = morningOf(o, at, { frame: (_, day) => spun(day), update: (day) => ((season = day), (updated = day)), light });
    expect(updated).toBe(d);
    expect(d).toBeGreaterThan(1);
    expect(d).toBeLessThan(10);
    expect(Math.abs(h(d) - MORNING)).toBeLessThan(0.08);
    expect(h(d + 0.01)).toBeGreaterThan(h(d));
    // (and the first day's best was night: the fault this looks past)
    let first = -2;
    for (let i = 0; i < 48; i++) first = Math.max(first, h(i / 48));
    expect(first).toBeLessThan(0);
  });

  it('starts a visit at the height the spec’s spot was chosen for', () => {
    expect(MORNING_UP).toBe(MORNING);
  });
});
