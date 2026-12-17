import { describe, expect, it } from 'vitest';
import { LAYERS, SPLAT, snowlineAt, splatOf, splatGLSL } from './splat.js';

// a point of ground: its slope (rise over run), crest (-1 hollow .. +1 crest), drained area (flow, 0..1),
// long-term moisture, height over the datum (m), latitude (radians), how far it faces the sun, the clock's
// snow pack, a ground-anchored noise, and the biome row's plant cover
const at = (o = {}) => ({ steep: 0.1, crest: 0, flow: 0, moisture: 0.5, height: 200, lat: 0.6, sunward: 0, pack: 0, noise: 0.5, plants: 0.8, ...o });
const top = (w) => LAYERS[w.indexOf(Math.max(...w))];

describe('the ground’s layers, weighted by what the land is', () => {
  it('names its six layers, and its weights are shares that sum to one everywhere', () => {
    expect(LAYERS).toEqual(['bedrock', 'scree', 'soil', 'sediment', 'cover', 'snow']);
    for (const steep of [0, 0.3, 0.6, 1, 3]) for (const crest of [-1, 0, 1]) for (const flow of [0, 0.5, 1]) for (const pack of [0, 0.5, 1]) {
      const w = splatOf(at({ steep, crest, flow, pack }));
      expect(w.length).toBe(6);
      for (const x of w) expect(x).toBeGreaterThanOrEqual(0);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    }
  });
  it('a cliff is bedrock; a gentle slope is soil and its plants; a crest sheds its cover sooner than a hollow', () => {
    expect(splatOf(at({ steep: 2 }))[0]).toBeGreaterThan(0.9);
    expect(['soil', 'cover']).toContain(top(splatOf(at({ steep: 0.05 }))));
    expect(splatOf(at({ steep: 0.6, crest: 0.8 }))[0]).toBeGreaterThan(splatOf(at({ steep: 0.6, crest: -0.8 }))[0]);
  });
  it('scree and talus gather at the foot of steep ground, in its hollows, not on its crests', () => {
    const foot = splatOf(at({ steep: 0.55, crest: -0.6 }));
    expect(top(foot)).toBe('scree');
    expect(foot[1]).toBeGreaterThan(splatOf(at({ steep: 0.55, crest: 0.6 }))[1]);
    expect(splatOf(at({ steep: 0.02 }))[1]).toBeLessThan(0.05);
  });
  it('sediment and gravel lie along the flow paths on gentle ground, and not on a face', () => {
    expect(top(splatOf(at({ flow: 0.9, steep: 0.05 })))).toBe('sediment');
    expect(splatOf(at({ flow: 0.9, steep: 1.5 }))[3]).toBeLessThan(0.05);
    expect(splatOf(at({ flow: 0, steep: 0.05 }))[3]).toBeLessThan(0.05);
  });
  it('a dry or bare ground has little cover; a wet one more', () => {
    expect(splatOf(at({ moisture: 0.05, plants: 0.8 }))[4]).toBeLessThan(splatOf(at({ moisture: 0.8, plants: 0.8 }))[4]);
    expect(splatOf(at({ plants: 0 }))[4]).toBe(0);
  });
  it('snow lies above the snowline and toward the poles, never on a cliff, and wherever the clock’s pack is deep', () => {
    expect(snowlineAt(0)).toBeGreaterThan(4000);
    expect(snowlineAt(1.3)).toBeLessThan(500);
    expect(snowlineAt(0.6)).toBeLessThan(snowlineAt(0.2));
    expect(top(splatOf(at({ height: 6000, lat: 0.1 })))).toBe('snow');
    expect(splatOf(at({ height: 100, lat: 0.1 }))[5]).toBe(0);
    expect(splatOf(at({ height: 100, lat: 1.45 }))[5]).toBeGreaterThan(0.8);
    expect(splatOf(at({ height: 6000, lat: 0.1, steep: 2.5 }))[5]).toBeLessThan(0.05);
    expect(splatOf(at({ pack: 1 }))[5]).toBeGreaterThan(0.9);
  });
  it('is the same at the same point, for every visitor', () => {
    const p = at({ steep: 0.4, crest: -0.2, flow: 0.3, pack: 0.3, noise: 0.77 });
    expect(splatOf(p)).toEqual(splatOf({ ...p }));
  });
  it('has a GLSL twin with its numbers, its own names, no texture and no reserved word', () => {
    for (const v of Object.values(SPLAT).flat()) expect(splatGLSL).toContain(String(v));
    expect(splatGLSL).toMatch(/void gsSplat\(/);
    // (its own part: what it includes keeps groundfields’ and snowlie’s names)
    const own = splatGLSL.slice(splatGLSL.indexOf('float gsSnowline'));
    expect(own).toMatch(/trRockShare\(/);
    expect(splatGLSL).toMatch(/float trRockShare\(/);
    expect(splatGLSL).not.toMatch(/trReliefDetail/);
    for (const [, name] of own.matchAll(/^\s*(?:float|vec2|vec3|vec4|void)\s+(\w+)\(/gm)) expect(name.startsWith('gs')).toBe(true);
    expect(splatGLSL).not.toMatch(/sampler|texture/);
    expect(splatGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource)\b/);
  });
});
