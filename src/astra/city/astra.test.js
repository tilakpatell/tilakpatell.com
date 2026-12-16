import { describe, expect, it } from 'vitest';
import { cityAstraGLSL, cityForAstra } from './astra.js';
import { districtAt, gridOf, hubAt } from './districts.js';
import { cubePoint } from './lattice.js';

const g = gridOf({ extent: 'planet', seed: 7, age: 0.7, rise: 1 }, 6120);
let eye = null;
for (let i = 3; i < 40 && !eye; i++) { const h = hubAt(cubePoint(5, i, 9, g.ns), g); if (!h) continue; const d = h.direction.map((x, n) => x + (n === 0 ? 1 : 0) * 6000 / g.radius), l = Math.hypot(...d); if (districtAt(d.map((x) => x / l), g).district.pattern) eye = d.map((x) => x / l); }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the city in Astra’s march', () => {
  const sun = [0.2, -0.4, 0.89].map((x) => x / Math.hypot(0.2, -0.4, 0.89));
  const { uniforms, packed, exposure } = cityForAstra(g, eye, { altitude: 300, sun, count: 4 });
  it('turns a ray by a square frame, so a direction crosses from Astra to the city and back unchanged', () => {
    const { uCaE1: a, uCaE2: b, uCaUp: c } = uniforms;
    for (const [u, v] of [[a, a], [b, b], [c, c]]) expect(dot(u, v)).toBeCloseTo(1, 12);
    for (const [u, v] of [[a, b], [a, c], [b, c]]) expect(dot(u, v)).toBeCloseTo(0, 12);
    expect(uniforms.uCaMetres).toEqual([g.radius]);
    expect(uniforms.uCaEye).toEqual([0, 0, 300]);
  });
  it('puts Astra’s sun into the city’s frame, and exposes by its height there', () => {
    expect(Math.hypot(...uniforms.uCsSun)).toBeCloseTo(1, 9);
    expect(uniforms.uCsSun[2]).toBeCloseTo(dot(sun, uniforms.uCaUp), 12);
    expect(exposure).toBeGreaterThan(1); expect(exposure).toBeLessThan(2);
  });
  it('packs the near districts’ tables, and declares every uniform it sets', () => {
    expect(packed.count).toBeGreaterThan(1000);
    const glsl = cityAstraGLSL(4);
    for (const name of Object.keys(uniforms)) expect(glsl, name).toContain(name);
    expect(glsl).toContain('float cityMarch(vec3 ro, vec3 rd, float tHit)');
  });
});
