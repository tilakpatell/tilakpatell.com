import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PLAIN, buildPlainCruiser, createPlainCast, plainPaint } from './cruiserPlain';

describe('the cruiser and its cast, plainly lit', () => {
  it('paints a model in a material that takes a world’s own light, matt, with its picture on it', () => {
    const map = new THREE.Texture();
    const m = plainPaint(map);
    expect(m.isMeshStandardMaterial).toBe(true);
    expect(m.map).toBe(map);
    expect([m.roughness, m.metalness]).toEqual([PLAIN.roughness, PLAIN.metalness]);
    // (no light stepped down a ramp: that is the page's paint)
    expect(m.gradientMap).toBeUndefined();
    // (one with no picture takes its colour from the file, as the cast sets it)
    expect(plainPaint(null).map).toBeNull();
    expect(plainPaint(map, { roughness: 0.3 }).roughness).toBe(0.3);
  });

  it('makes a cast and builds a cruiser', () => {
    expect(typeof createPlainCast).toBe('function');
    expect(typeof buildPlainCruiser).toBe('function');
    const cast = createPlainCast({ loader: { loadAsync: async () => null } });
    expect(typeof cast.load).toBe('function');
    expect(typeof cast.make).toBe('function');
    cast.dispose?.();
  });

  // (one art a world, docs/health/RULES.md: what a world of another art draws from must name no ramp)
  it('names no toon ramp, nor the files that paint one', () => {
    const text = readFileSync(fileURLToPath(new URL('./cruiserPlain.js', import.meta.url)), 'utf8').replace(/\/\/.*$/gm, '');
    expect(text).not.toMatch(/MeshToonMaterial|gradientMap/);
    expect(text).not.toMatch(/from '\.\/(cruiser3d|portal\/meshyCast|wardrobe\/wear)'/);
  });
});
