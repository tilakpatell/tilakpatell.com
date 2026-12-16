import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { CARRY, groundMaterial } from './groundLook';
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

  it('carries the scan past its fade only when asked, and never under the layered ground', () => {
    const { material, shader } = compiled({ carry: true });
    expect(material.defines.CARRY).toBe('');
    expect(material.customProgramCacheKey()).toMatch(/:carry$/);
    const frag = shader.fragmentShader;
    expect(frag).toContain('uniform vec3 uScanFar;');
    // (the coarser repeat comes in as the fine one goes, and ends at its own far)
    const fine = frag.indexOf('c *= mix(vec3(1.0), sc, uScanK.y * scanNear);', frag.indexOf('#else'));
    const coarse = frag.indexOf('float scanFar = (1.0 - scanNear) * (1.0 - smoothstep(uScanFar.z * 0.5, uScanFar.z, dist));');
    expect(coarse).toBeGreaterThan(fine);
    expect(frag).toContain('c *= mix(vec3(1.0), sf, uScanFar.y * scanFar);');
    // (its size, its share of the scan's colour, and four times the fade's far: 360 m)
    const u = groundMaterial(site, { carry: true }).uniforms.uScanFar.value;
    expect(u.toArray()).toEqual([CARRY.scale, CARRY.color * 0.75, CARRY.far * 90]);
    // (a site says its own, or none)
    const own = { ground: { ...site.ground, detailLook: { color: 0.5, far: 60, carry: { scale: 0.3, color: 1, far: 3 } } } };
    expect(groundMaterial(own, { carry: true }).uniforms.uScanFar.value.toArray()).toEqual([0.3, 0.5, 180]);
    const none = { ground: { ...site.ground, detailLook: { carry: false } } };
    expect(groundMaterial(none, { carry: true }).material.customProgramCacheKey()).not.toContain('carry');
    // (not asked, layered, or with no scan: the shaders as they were, the strength nothing)
    // (a small ground wears the scan too, its 512 set, and carries it as any other)
    expect(groundMaterial(site, { carry: true, small: true }).material.customProgramCacheKey()).toContain('carry');
    for (const [o, st] of [[{}, site], [{ carry: true, splat: true }, site], [{ carry: true }, { ground: { ...site.ground, detail: undefined } }]]) {
      const m = groundMaterial(st, o);
      const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
      m.material.onBeforeCompile(sh);
      expect(m.material.defines?.CARRY).toBeUndefined();
      expect(m.material.customProgramCacheKey()).not.toContain('carry');
      expect(sh.fragmentShader).not.toMatch(/uScanFar|scanFar/);
      expect(m.uniforms.uScanFar.value.y).toBe(0);
    }
  });
});

describe('a small ground', () => {
  it('keeps the palette’s sparkle: a smaller ground is not a plainer one', () => {
    expect(groundMaterial(site, { small: true }).uniforms.uGrain.value.y).toBe(0.2);
    expect(groundMaterial(site).uniforms.uGrain.value.y).toBe(0.2);
  });
});

describe('snow', () => {
  const snowy = { ground: { ...site.ground, detail: 'snow', palette: { ...site.ground.palette, sparkle: 0.7 } } };
  const physical = (o, st = snowy) => {
    const { material, uniforms } = groundMaterial(st, o);
    const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
    material.onBeforeCompile(sh);
    return { material, uniforms, frag: sh.fragmentShader };
  };

  it('is a program of its own on a snow ground, at every level and size', () => {
    for (const o of [{}, { map }, { splat: true }, { small: true }, { carry: true }]) {
      const { material, uniforms, frag } = physical(o);
      expect(material.defines.SNOW).toBe('');
      expect(material.customProgramCacheKey()).toMatch(/:snow$/);
      // (the glints' strength from the palette's sparkle, the relief on, the ice's translucency)
      expect(uniforms.uSnow.value.toArray()).toEqual([16 * 0.7, 1, 0.55]);
      // (the light wrapped after three's physical light is declared, so its loop calls the snow's)
      expect(frag.indexOf('#define RE_Direct RE_Direct_Snow')).toBeGreaterThan(frag.indexOf('#include <lights_physical_pars_fragment>'));
      expect(frag.indexOf('#define RE_Direct RE_Direct_Snow')).toBeLessThan(frag.indexOf('#include <lights_fragment_begin>'));
      // (the snow on the ledges after the rock's mask, before it is laid on)
      expect(frag.indexOf('rock *= 1.0 - ledge;')).toBeGreaterThan(frag.indexOf('float rock = smoothstep('));
      expect(frag.indexOf('rock *= 1.0 - ledge;')).toBeLessThan(frag.indexOf('c = mix(c, rockC, rock);'));
      // (the relief's slope in the normal, after the ground's own tilt; the old pin-prick glints off)
      expect(frag.indexOf('gSnowTilt.x')).toBeGreaterThan(frag.indexOf('normal = normalize(normal - (viewMatrix * vec4(tilt, 0.0)).xyz);'));
      expect(frag).toContain('float glint = 0.0;');
    }
  });

  it('leaves every other ground as it was', () => {
    for (const o of [{}, { map }, { splat: true }]) {
      const { material, uniforms, frag } = physical(o, site);
      expect(material.defines?.SNOW).toBeUndefined();
      expect(uniforms.uSnow).toBeUndefined();
      expect(frag).not.toMatch(/SNOW|gSnow|RE_Direct_Snow/);
    }
  });
});

describe('the rock’s edge', () => {
  it('widens by the slope’s turn across a pixel and drops its noise where a pixel covers metres', () => {
    const { material } = groundMaterial(site, {});
    const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
    material.onBeforeCompile(sh);
    // (no teeth from a far leaf's coarse triangles: Hoth from 2.6 km, desktop run 49700442944)
    expect(sh.fragmentShader).toContain('uHeights.z + 0.14 + min(0.4, max(2.5 * fwidth(slope), 0.05 * rockFoot))');
    expect(sh.fragmentShader).toContain('(nMid - 0.5) * 0.16 * (1.0 - smoothstep(1.5, 8.0, rockFoot))');
  });
});
