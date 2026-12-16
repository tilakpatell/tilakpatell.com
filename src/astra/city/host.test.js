import { describe, expect, it } from 'vitest';
import { cityAstraGLSL } from './astra.js';
import { districtAt, gridOf, hubAt } from './districts.js';
import { CITY_UNIFORMS, REPACK, cityHost, hourOf } from './host.js';
import { cubePoint } from './lattice.js';

const profile = { extent: 'planet', seed: 7, age: 0.7, rise: 1 };
const g = gridOf(profile, 6120);
let ground = null;
for (let i = 3; i < 40 && !ground; i++) { const h = hubAt(cubePoint(5, i, 9, g.ns), g); if (!h) continue; const d = h.direction.map((x, n) => x + (n === 0 ? 1 : 0) * 6000 / g.radius), l = Math.hypot(...d); if (districtAt(d.map((x) => x / l), g).district.pattern) ground = d.map((x) => x / l); }

describe('the city in Astra’s renderer', () => {
  it('reads the hour from the sun’s height on the evening side', () => {
    expect(hourOf(1)).toBeCloseTo(12, 9); expect(hourOf(0)).toBeCloseTo(18, 9); expect(hourOf(-1)).toBeCloseTo(24, 9);
  });
  it('names every uniform the chunk declares, and the chunk declares every one it names', () => {
    const glsl = cityAstraGLSL();
    for (const name of CITY_UNIFORMS) expect(glsl, name).toMatch(new RegExp(`uniform [^;]*\\b${name}\\b`));
    const declared = [...glsl.matchAll(/uniform [a-z0-9 ]+? (u[A-Z][A-Za-z0-9]+)/g)].map((m) => m[1]);
    for (const name of declared) expect(CITY_UNIFORMS, name).toContain(name);
  });
  it('draws nothing for a world whose row has no city, unless a proof gives it a scratch one', () => {
    const vars = cityHost(() => ({}))({ r: 6120 }, [0, 0, 1.0001], [0, 1, 0]);
    expect(vars).toEqual({ uCaOn: 0 });
    globalThis.__ASTRA_CITY__ = profile;
    try { expect(cityHost(() => ({}))({ r: 6120, k: 1 }, ground.map((x) => x * 1.0001), [0, 1, 0], { clearance: 1e-4 }).uCaOn).toEqual([1]); } finally { delete globalThis.__ASTRA_CITY__; }
  });
  it('makes the tables once round the eye, puts the eye in their frame, and makes them again only past REPACK', () => {
    let made = 0;
    const host = cityHost((data, w, h) => { made++; return { w, h, n: data.length }; });
    const world = { r: 6120, city: profile }, R = 6120e3, sun = [0.3, 0.9, 0.3].map((x) => x / Math.hypot(0.3, 0.9, 0.3));
    const clearance = 400 / R, eye = ground.map((x) => x * (1 + clearance));
    const a = host(world, eye, sun, { clearance });
    expect(made).toBe(2);
    expect(a.uCaOn).toEqual([1]);
    expect(a.uCaEye[0]).toBeCloseTo(0, 3); expect(a.uCaEye[1]).toBeCloseTo(0, 3); expect(a.uCaEye[2]).toBeCloseTo(400, 3);
    // A step of 300 m along the ground keeps the tables and moves the eye in their frame by as much.
    const t = a.uCaE1, step = eye.map((x, k) => x + t[k] * 300 / R);
    const b = host(world, step, sun, { clearance });
    expect(made).toBe(2);
    expect(Math.hypot(b.uCaEye[0], b.uCaEye[1])).toBeCloseTo(300, 0);
    // Past REPACK they are made again round the new place.
    const far = eye.map((x, k) => x + t[k] * (REPACK + 500) / R);
    host(world, far, sun, { clearance });
    expect(made).toBe(4);
  });
});
