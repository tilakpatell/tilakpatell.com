import { describe, expect, it } from 'vitest';
import { EARTH } from './medium.js';
import { ATMOSPHERE_READ_GLSL, LEVELS, reachKm } from './atmosphere.js';
import { AERIAL_FRAG, ATMOSPHERE_GLSL, SKY_VIEW_FRAG } from './glsl.js';

describe('the levels', () => {
  it('every level is the same air: the same slices and tables, only fewer pixels and steps', () => {
    const slices = new Set(Object.values(LEVELS).map((l) => l.slices));
    expect(slices.size).toBe(1);
    const order = ['ultra', 'high', 'mid', 'low'];
    for (let i = 1; i < order.length; i++) {
      const a = LEVELS[order[i - 1]], b = LEVELS[order[i]];
      expect(b.sky[0] * b.sky[1]).toBeLessThanOrEqual(a.sky[0] * a.sky[1]);
      expect(b.aerial).toBeLessThanOrEqual(a.aerial);
      expect(b.aerialSteps).toBeLessThanOrEqual(a.aerialSteps);
    }
  });
});

describe('the volume’s reach', () => {
  it('reaches past the horizon and through the far air, at least 32 km', () => {
    expect(reachKm(0, EARTH)).toBeGreaterThan(1000);
    const h = Math.sqrt((EARTH.bottom + 10) ** 2 - EARTH.bottom ** 2);
    expect(reachKm(10, EARTH)).toBeGreaterThan(h);
    expect(reachKm(400, EARTH)).toBeGreaterThan(reachKm(10, EARTH));
  });
});

describe('the GLSL', () => {
  it('declares what each pass and material reads, once', () => {
    for (const f of ['atmMarch(', 'atmMarchTo(', 'atmSunTransmittance(', 'atmMulti(', 'atmSkyViewUV(', 'atmSkyViewDir(']) {
      expect(ATMOSPHERE_GLSL.split(`${f}`).length).toBeGreaterThan(1);
    }
    expect(SKY_VIEW_FRAG).toContain('atmSkyViewDir(');
    expect(AERIAL_FRAG).toContain('atmMarchTo(');
    // the volume marches through the ground: where a pixel stops is its depth's to say
    expect(AERIAL_FRAG).toMatch(/atmMarchTo\([^)]*false/);
    expect(ATMOSPHERE_READ_GLSL).toContain('vec3 atmSky(vec3 dir)');
    expect(ATMOSPHERE_READ_GLSL).toContain('void atmAerial(vec2 uv, float km, out vec3 through, out vec3 glow)');
    // the engine lead's call (#3001, 7774674478)
    expect(ATMOSPHERE_READ_GLSL).toContain('vec3 applyAir(vec3 c, vec3 ray, float km)');
  });
});
