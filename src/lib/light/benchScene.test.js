import { describe, expect, it } from 'vitest';
import { SUN } from '../three/pictureRules';
import { MATERIALS, SPACE, penumbraWidth } from './physics';
import { BENCH_SUN, EDGE, FRAMES, GLOSS, LIGHTS, VIEWS, partsOf, planetRadiance, plateFor, skyAt, skyMap, stageOf, starRadiance } from './benchScene';

describe('the bench’s stage', () => {
  it('lights by the one picture’s sun', () => {
    expect(BENCH_SUN).toBe(SUN);
  });

  it('centres a subject and makes its longest side 1', () => {
    const s = stageOf({ box: [[-10, 0, 0], [10, 2, 4]] });
    expect(s.centre).toEqual([0, 1, 2]);
    expect(s.scale).toBeCloseTo(1 / 20, 9);
    expect(Math.hypot(...s.eye)).toBeGreaterThan(0.5);
    expect(s.planet).toBeNull();
  });

  it('puts the planet at its stated size and lights it as a Lambert sphere', () => {
    const s = stageOf({ box: [[0, 0, 0], [1, 1, 1]], light: 'planet' });
    const d = Math.hypot(...s.planet.centre);
    expect((2 * Math.asin(s.planet.radius / d) * 180) / Math.PI).toBeCloseTo(70, 6);
    const full = planetRadiance(s.planet, s.star, s.star.dir);
    expect(full[1]).toBeCloseTo((0.3 * 0.92 * s.star.colour[1] * SUN) / Math.PI, 6);
    expect(planetRadiance(s.planet, s.star, s.star.dir.map((v) => -v))).toEqual([0, 0, 0]);
  });

  it('draws the star as bright as its irradiance asks', () => {
    const s = stageOf({ box: [[0, 0, 0], [1, 1, 1]] });
    const L = starRadiance(s.star)[0];
    expect(L * Math.PI * Math.sin(s.star.radius) ** 2).toBeCloseTo(SUN, 6);
  });

  it('lays out the spheres and the shadow', () => {
    expect(partsOf('spheres')).toHaveLength(18);
    expect(partsOf('shadow').map((p) => p.kind)).toEqual(['plate', 'sphere']);
  });

  it('lays out every named material polished and worn', () => {
    const parts = partsOf('gloss');
    expect(parts).toHaveLength(2 * GLOSS.length);
    for (const name of GLOSS) {
      const [least, most] = MATERIALS[name].roughness;
      expect(parts.find((p) => p.name === `${name} polished`).material.rough).toBe(least);
      expect(parts.find((p) => p.name === `${name} worn`).material.rough).toBe(most);
    }
    expect(parts.find((p) => p.name === 'steel polished').material.metal).toBe(1);
    expect(parts.find((p) => p.name === 'paintDark worn').material.metal).toBe(0);
  });

  it('looks close at the shadow’s edge, where the star’s ray carries the slab’s', () => {
    const s = stageOf({ box: [[-0.5, 0, -0.5], [0.5, 0.3005, 0.5]], frame: FRAMES.edge, aspect: 16 / 9 });
    const star = s.star.dir;
    // the slab's edge (x 0.15, 0.3 up) carried down the star's ray to the plate
    const t = EDGE.gap / star[1];
    expect(FRAMES.edge.at[0]).toBeCloseTo(0.15 - star[0] * t, 9);
    expect(FRAMES.edge.at[2]).toBeCloseTo(-star[2] * t, 9);
    expect(EDGE.along).toBeCloseTo(t * Math.hypot(...star), 2);
    // the eye straight over it, the picture a twentieth of the plate across: the soft edge tens of pixels of 320
    expect(s.eye[0]).toBeCloseTo(s.target[0], 9);
    expect(s.eye[1]).toBeGreaterThan(s.target[1]);
    const wide = Math.atan(Math.tan((s.fov * Math.PI) / 360) * s.aspect);
    expect(2 * (s.eye[1] - s.target[1]) * Math.tan(wide)).toBeCloseTo(0.05, 9);
    expect((penumbraWidth(EDGE.along, SPACE.sunRadius) / 0.05) * 320).toBeGreaterThan(20);
    expect(partsOf('edge').map((p) => p.name)).toEqual(['plate', 'caster', 'caster top']);
  });

  it('views a ship from its shade, and puts a plate behind it for its shadow', () => {
    const s = stageOf({ box: [[0, 0, 0], [1, 1, 1]], view: 'shade' });
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    expect(dot(VIEWS.shade, s.star.dir)).toBeLessThan(-0.8);
    const p = plateFor([[-6, -1, -5], [6, 2, 5]]);
    // square to the star, behind the ship along its ray, wider than the ship twice over
    expect(p.normal).toEqual([...s.star.dir]);
    expect(dot(p.at.map((v, i) => v - [0, 0.5, 0][i]), s.star.dir)).toBeCloseTo(-9, 6);
    expect(p.size).toBeCloseTo(28.8, 6);
  });

  it('has a known sky: no star, lopsided every way, the same as a map and along a direction', () => {
    const s = stageOf({ box: [[0, 0, 0], [1, 1, 1]], light: 'sky' });
    expect(s.sky).toBe(true);
    expect(s.star.irradiance).toBe(0);
    expect(LIGHTS.deep.sky).toBeUndefined();
    expect(stageOf({ box: [[0, 0, 0], [1, 1, 1]] }).star.irradiance).toBe(BENCH_SUN);
    // (no mirror plane through an axis leaves it as it is)
    const d = [0.3, 0.5, 0.81];
    for (const flip of [[-1, 1, 1], [1, -1, 1], [1, 1, -1], [-1, -1, -1]]) expect(Math.abs(skyAt(d.map((v, i) => v * flip[i]))[2] - skyAt(d)[2])).toBeGreaterThan(0.01);
    // the map's texel is the sky along three's direction for it: +x at the middle column, +y the top row
    const m = skyMap(64, 32);
    const texel = (x, y) => [...m.data.subarray((y * 64 + x) * 3, (y * 64 + x) * 3 + 3)];
    const lat = (0.5 - 16.5 / 32) * Math.PI;
    const lon = (32.5 / 64 - 0.5) * 2 * Math.PI;
    expect(texel(32, 16)[0]).toBeCloseTo(skyAt([Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)])[0], 6);
    expect(texel(10, 0)[1]).toBeCloseTo(skyAt([0, 1, 0])[1], 1);
  });
});
