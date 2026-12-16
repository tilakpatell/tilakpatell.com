import { describe, expect, it } from 'vitest';
import { LOOK, POROSITY, SHEEN, cavityOf, heightJoin, wetOf, lookGLSL } from './look.js';

describe('a wet surface (Lagarde’s porous model)', () => {
  it('darkens a porous layer and leaves a dense one nearly as it was; dry is unchanged', () => {
    const dry = wetOf([0.4, 0.35, 0.3], 0.8, 0, 0, POROSITY.soil);
    expect(dry.albedo).toEqual([0.4, 0.35, 0.3]);
    expect(dry.roughness).toBe(0.8);
    const soil = wetOf([0.4, 0.35, 0.3], 0.8, 1, 0, POROSITY.soil), rock = wetOf([0.4, 0.35, 0.3], 0.8, 1, 0, POROSITY.bedrock);
    expect(soil.albedo[0]).toBeLessThan(0.6 * 0.4);
    expect(rock.albedo[0]).toBeGreaterThan(soil.albedo[0]);
    // the film makes every wet surface smoother, the dense one most (water fills its pores less)
    expect(soil.roughness).toBeLessThan(0.8);
    expect(rock.roughness).toBeLessThan(soil.roughness);
  });
  it('wet leaves and litter stay rough; wet rock shines; only a pool is smoother than the film’s floor', () => {
    const grass = wetOf([0.2, 0.3, 0.1], 0.9, 1, 0, POROSITY.cover, SHEEN.cover), rock = wetOf([0.4, 0.4, 0.4], 0.9, 1, 0, POROSITY.bedrock, SHEEN.bedrock);
    expect(grass.roughness).toBeGreaterThan(0.7);
    expect(rock.roughness).toBeLessThan(grass.roughness);
    for (const k of Object.keys(SHEEN)) expect(wetOf([0.3, 0.3, 0.3], 0.9, 1, 0, POROSITY[k], SHEEN[k]).roughness).toBeGreaterThanOrEqual(LOOK.filmFloor - 1e-9);
  });
  it('a pool is water over the ground: darker still, and a mirror', () => {
    const pool = wetOf([0.4, 0.35, 0.3], 0.8, 1, 1, POROSITY.soil);
    expect(pool.roughness).toBeLessThanOrEqual(LOOK.poolRough + 1e-9);
    expect(pool.albedo[0]).toBeLessThan(wetOf([0.4, 0.35, 0.3], 0.8, 1, 0, POROSITY.soil).albedo[0]);
  });
  it('gives every layer a porosity, and soil, sediment and the cover are more porous than bedrock', () => {
    for (const k of ['bedrock', 'scree', 'soil', 'sediment', 'cover', 'snow']) expect(POROSITY[k]).toBeGreaterThanOrEqual(0);
    expect(POROSITY.soil).toBeGreaterThan(POROSITY.bedrock);
    expect(POROSITY.sediment).toBeGreaterThan(POROSITY.bedrock);
  });
});

describe('crevices and ridges', () => {
  it('a hollow is darker, sees less sky and holds water first; a crest is lighter and drier; even ground is as it is', () => {
    const flat = cavityOf(0, 0.5), hollow = cavityOf(-0.8, 0.5), crest = cavityOf(0.8, 0.5);
    expect(flat).toEqual({ tone: 1, ao: 1, wet: 0.5 });
    expect(hollow.tone).toBeLessThan(1);
    expect(hollow.ao).toBeLessThan(1);
    expect(hollow.wet).toBeGreaterThan(0.5);
    expect(crest.tone).toBeGreaterThan(1);
    expect(crest.wet).toBeLessThan(0.5);
    expect(crest.ao).toBe(1);
    for (const c of [hollow, crest]) expect(c.wet).toBeGreaterThanOrEqual(0) && expect(c.wet).toBeLessThanOrEqual(1);
  });
});

describe('joining layers by their scanned heights', () => {
  it('keeps the weights where the heights are equal, lets the higher surface show through near an edge, and sums to one', () => {
    const even = heightJoin([0.5, 0.5], [0.5, 0.5]);
    expect(even[0]).toBeCloseTo(0.5, 9);
    const stones = heightJoin([0.5, 0.5], [0.9, 0.2]);
    expect(stones[0]).toBeGreaterThan(0.9);
    expect(stones[0] + stones[1]).toBeCloseTo(1, 9);
    // a layer with no weight never shows, however high
    expect(heightJoin([1, 0], [0.1, 1])[1]).toBe(0);
  });
});

describe('the GLSL twin', () => {
  it('carries the same numbers, its own names, no texture and no reserved word', () => {
    for (const v of [...Object.values(LOOK), ...Object.values(POROSITY), ...Object.values(SHEEN)]) expect(lookGLSL).toContain(String(v));
    for (const [, name] of lookGLSL.matchAll(/^\s*(?:float|vec2|vec3|vec4|void)\s+(\w+)\(/gm)) expect(name.startsWith('gs')).toBe(true);
    expect(lookGLSL).not.toMatch(/sampler|texture/);
    expect(lookGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource)\b/);
  });
});
