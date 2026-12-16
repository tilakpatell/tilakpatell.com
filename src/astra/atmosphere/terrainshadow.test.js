import { describe, expect, it } from 'vitest';
import { SHADOW_STEPS, TERRAIN_SHADOW_GLSL, heightfieldShadow, shadowSteps } from './terrainshadow.js';

const N = 129, CELL = 250; // 32 km a side
const field = (f) => {
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = f((i - (N - 1) / 2) * CELL, (j - (N - 1) / 2) * CELL);
  return h;
};
const sunAt = (elDeg, azDeg) => {
  const e = (elDeg * Math.PI) / 180, a = (azDeg * Math.PI) / 180; // azimuth from east, toward north
  return [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
};
const centre = (vis) => vis[((N - 1) / 2) * N + (N - 1) / 2];

describe('the steps toward the sun', () => {
  it('go a cell at a time to the reach, and no farther than SHADOW_STEPS cells', () => {
    const s = shadowSteps(CELL, 30000);
    expect(s[0]).toBe(CELL);
    expect(s[s.length - 1]).toBe(30000);
    for (let k = 1; k < s.length; k++) expect(s[k] - s[k - 1]).toBe(CELL);
    expect(shadowSteps(10, 1e6).length).toBe(SHADOW_STEPS);
  });
});

describe('the ground’s shadow on itself', () => {
  it('on flat ground the sun is seen just over the horizon and not under it', () => {
    const flat = field(() => 0);
    expect(centre(heightfieldShadow({ heights: flat, n: N, cellM: CELL, sun: sunAt(1, 0) }))).toBe(1);
    expect(centre(heightfieldShadow({ heights: flat, n: N, cellM: CELL, sun: sunAt(-1, 0) }))).toBe(0);
  });

  it('a 1,000 m ridge 5 km east hides a sun under 11.3° in the east, not one over it or in the west', () => {
    const ridge = field((x) => 1000 * Math.max(0, 1 - Math.abs(x - 5000) / 400));
    const vis = (el, az) => centre(heightfieldShadow({ heights: ridge, n: N, cellM: CELL, sun: sunAt(el, az) }));
    expect(vis(10, 0)).toBe(0);
    expect(vis(13, 0)).toBe(1);
    expect(vis(5, 180)).toBe(1);
  });

  it('the shadow’s edge is soft across the sun’s disc', () => {
    const ridge = field((x) => 1000 * Math.max(0, 1 - Math.abs(x - 5000) / 400));
    const edge = (Math.atan2(1000, 5000) * 180) / Math.PI;
    const mid = centre(heightfieldShadow({ heights: ridge, n: N, cellM: CELL, sun: sunAt(edge, 0) }));
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(0.9);
  });

  it('the world’s curve lowers a far peak: heights are over the eye’s tangent plane', () => {
    const R = 6.36e6;
    // a 1,000 m peak 15 km out, on a world curving away under the plane
    const curved = field((x, y) => 1000 * Math.max(0, 1 - Math.hypot(x - 15000, y) / 500) - (x * x + y * y) / (2 * R));
    const flatPeak = field((x, y) => 1000 * Math.max(0, 1 - Math.hypot(x - 15000, y) / 500));
    const at = (h, el) => centre(heightfieldShadow({ heights: h, n: N, cellM: CELL, sun: sunAt(el, 0) }));
    // over the flat plane the peak stands at 3.81°; the curve lowers it by about 0.07°
    expect(at(flatPeak, 3.78)).toBeLessThan(0.5);
    expect(at(curved, 3.78)).toBeGreaterThan(0.5);
  });

  it('the GLSL takes the same steps', () => {
    expect(TERRAIN_SHADOW_GLSL).toContain('float terrainSunAt(');
    expect(TERRAIN_SHADOW_GLSL).toContain(`const int SHADOW_STEPS = ${SHADOW_STEPS};`);
  });
});
