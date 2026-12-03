import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { groundMaterial } from './groundLook';
import COMPILED from './groundLook.fixture.json';

// a walkable surface's ground, by hand: sand under a palette, with its scan (so `splat` layers it)
const site = {
  ground: {
    wind: 0.5,
    detail: 'sand',
    palette: { low: '#d2b083', high: '#ebd4a6', rock: '#a46a4e', accent: '#c69a6c', hLow: -4, hHigh: 12, rockAt: 0.36, accentCover: 0.22, ripple: { strength: 0.09, scale: 3.2 }, grain: 0.6, sparkle: 0.2, wet: { level: 1, band: 2, color: '#332211' }, roughness: 0.9 },
  },
};
// (a ground map as the material reads one: its uniforms; the patched text reads only that there is one)
const map = { uniforms: {} };
const CASES = { plain: {}, map: { map }, splat: { splat: true } };
const sha1 = (s) => createHash('sha1').update(s).digest('hex');
// three's own standard shaders, through the material's patch
const compiled = (o) => {
  const { material } = groundMaterial(site, o);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader);
  return { material, shader };
};

describe('the ground’s material', () => {
  it('compiles the galaxy’s ground as it did', () => {
    expect(Object.keys(COMPILED)).toEqual(Object.keys(CASES));
    for (const [name, o] of Object.entries(CASES)) {
      const { material, shader } = compiled(o);
      expect({ key: material.customProgramCacheKey(), defines: { ...material.defines }, vertex: sha1(shader.vertexShader), fragment: sha1(shader.fragmentShader) }, name).toEqual(COMPILED[name]);
    }
    // (the layered case is layered: the scan's splat, not the plain program again)
    expect(COMPILED.splat.key).toContain(':splat');
  });

  it('adds the tint only when asked', () => {
    for (const o of [{}, { map }, { splat: true }]) {
      const { material, shader } = compiled({ ...o, biome: true });
      expect(material.defines.BIOME).toBe('');
      expect(material.customProgramCacheKey()).toMatch(/:biome$/);
      const { vertexShader: vert, fragmentShader: frag } = shader;
      expect(vert).toContain('attribute vec4 aTint;');
      expect(vert).toContain('varying vec4 vTint;');
      expect(frag).toContain('varying vec4 vTint;');
      // (written in the vertex stage's main, not only declared)
      expect(vert.indexOf('vTint = aTint;')).toBeGreaterThan(vert.indexOf('void main()'));
      // (the tint leans the palette's colour, its accent's patches and its hollows too, in linear
      // light, before the rock on the slopes and the water's edge go over it)
      const lean = frag.indexOf('c = mix(c, sRGBTransferEOTF(vec4(vTint.rgb, 1.0)).rgb, vTint.a);');
      expect(lean).toBeGreaterThan(frag.indexOf('c = mix(c, uDeep,'));
      expect(lean).toBeLessThan(frag.indexOf('// rock where it'));
    }
    for (const o of [{}, { map }, { splat: true }, { biome: false }]) {
      const { material, shader } = compiled(o);
      expect(material.defines.BIOME).toBeUndefined();
      expect(material.customProgramCacheKey()).not.toContain('biome');
      for (const stage of [shader.vertexShader, shader.fragmentShader]) expect(stage).not.toMatch(/aTint|vTint/);
    }
  });
});
