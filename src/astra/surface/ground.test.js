import { describe, expect, it } from 'vitest';
import { SCANS, SCAN_OF, groundGLSL, groundUniforms } from './ground.js';
import { LAYERS } from './splat.js';
import { PERIOD } from './tiling.js';

describe('the ground’s material, as the engine includes it', () => {
  it('gives each of the splat’s layers a scan, the six scans Astra already ships (credited in public/cc0/README.md)', () => {
    expect(Object.keys(SCAN_OF)).toEqual(LAYERS);
    expect(new Set(Object.values(SCAN_OF)).size).toBe(6);
    for (const s of SCANS) expect(s.maps).toMatch(/^\/astra\/cover\/cover_[a-z]+$/);
  });
  it('declares the interface: GroundIn in, GroundOut back, from groundSurface', () => {
    expect(groundGLSL).toMatch(/struct GroundIn\{[^}]*vec3 rel;[^}]*vec3 tile;[^}]*vec3 up;[^}]*vec3 normal;[^}]*float height;[^}]*float lat;[^}]*float footprint;[^}]*vec4 fields;[^}]*float lift;/s);
    expect(groundGLSL).toMatch(/struct GroundOut\{[^}]*vec3 albedo;[^}]*vec3 normal;[^}]*float roughness;[^}]*float metalness;[^}]*float ao;[^}]*float wet;/s);
    expect(groundGLSL).toMatch(/GroundOut groundSurface\(GroundIn g\)\{/);
    // it brings its parts: the splat, the tiling, the strata, the look
    for (const fn of ['gsSplat(', 'gsHexSample(', 'gsTriplanar(', 'cbBands(', 'gsWet(', 'gsCavity(']) expect(groundGLSL).toContain(fn);
  });
  it('hands the engine its uniforms: scan sizes that divide the wrap, the clock’s four shares, the seed, the level’s layers', () => {
    const u = groundUniforms({ clock: { wet: 0.4, puddle: 0.1, snow: 0.2, fresh: 0.9 }, seed: 42, sun: [0, 1, 0], quality: 1 });
    expect(u.uGroundSize.length).toBe(6);
    for (const s of u.uGroundSize) expect(Math.abs(PERIOD / s - Math.round(PERIOD / s))).toBeLessThan(1e-6);
    expect(u.uGroundClock).toEqual([0.4, 0.1, 0.2, 0.9]);
    expect(u.uGroundSeed).toBe(42);
    expect(u.uGroundLayers).toBe(3);
    // Low reads the two heaviest layers, never a hex sample of one tap (its cells would show)
    expect(groundUniforms({ seed: 42, sun: [0, 1, 0], quality: 0.3 }).uGroundLayers).toBe(2);
    expect(groundGLSL).not.toMatch(/gsHexSample\([^)]*,1,(true|false)\)/);
    // no clock: dry bare ground
    expect(groundUniforms({ seed: 1, sun: [0, 1, 0] }).uGroundClock).toEqual([0, 0, 0, 0]);
  });
  it('names nothing GLSL ES keeps for itself', () => {
    expect(groundGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource)\b/);
  });
});
