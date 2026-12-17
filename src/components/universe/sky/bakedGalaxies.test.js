import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { reservedIn } from '../__fixtures__/glsl';
import { BAKED_STEPS, MEMBERS, SKY_KIND_TYPE, atlasSize, bakedGalaxyMode, bakedSteps, bakedUniformValues, pickAtlas } from './bakedGalaxies';
import { BAKED_GALAXY_FRAG } from './bakedGalaxyShader';
import { createBakedGalaxyMaps } from './bakedGalaxyMaps';
import { GALAXY_VOLUME_VERT } from './galaxyVolume';

// a meta.json as scripts/houdini/space/galaxies/galaxy_bake.py writes it, cut down to what the game reads
const member = (kind, seed, tile, extra = {}) => ({
  kind,
  seed,
  tile,
  heights: { old: 0.02, thick: 0.05, young: 0.012, dust: 0.006 },
  bulge: { re: 0.08, n: 2, q: 0.7, ie: 3 },
  axes: [1, 1, 0.7],
  globular: { channel: 2, light: 1e-5 },
  ...extra,
});
const META = {
  version: 1,
  gamma: 2.6,
  extent: 1.1,
  tile: 4096,
  globularTile: 3,
  globularScales: [5, 6, 7],
  members: [
    member('spiral', 1, 0, { scaleA: [1, 2, 3], scaleB: [4, 5, 6] }),
    member('barred', 1, 1, { scaleA: [1, 1, 1], scaleB: [1, 1, 1] }),
    member('lenticular', 1, 2, { scaleA: [1, 1, 1], scaleB: [1, 1, 1] }),
    member('elliptical', 1, -1, { bulge: { re: 0.3, n: 4, q: 0.8, ie: 2 }, axes: [1, 0.9, 0.7], globular: { channel: 0, light: 2e-5 } }),
  ],
};

describe('the baked galaxy family, as numbers', () => {
  it('is off unless the address asks for it', () => {
    expect(bakedGalaxyMode('')).toBe('off');
    expect(bakedGalaxyMode('?galaxies=procedural')).toBe('off');
    expect(bakedGalaxyMode('?quality=ultra&galaxies=baked')).toBe('baked');
    // (in Node there is no address: off)
    expect(bakedGalaxyMode()).toBe('off');
  });

  it('marches fewer steps on lower levels, never a different picture', () => {
    expect(bakedSteps({ level: 'ultra' })).toBe(BAKED_STEPS.ultra);
    expect(bakedSteps({ level: 'low' })).toBe(BAKED_STEPS.low);
    expect(bakedSteps({ small: true, level: 'ultra' })).toBe(BAKED_STEPS.low);
    expect(bakedSteps({})).toBe(BAKED_STEPS.mid);
    const order = ['low', 'mid', 'high', 'ultra'].map((level) => bakedSteps({ level }));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('loads the full tiles on Ultra and High where the card holds them, half elsewhere', () => {
    expect(atlasSize({ level: 'ultra' })).toBe(8192);
    expect(atlasSize({ level: 'high' })).toBe(8192);
    expect(atlasSize({ level: 'ultra', maxTexture: 4096 })).toBe(4096);
    expect(atlasSize({ level: 'mid' })).toBe(4096);
    expect(atlasSize({ small: true, level: 'ultra' })).toBe(4096);
  });

  it('loads the largest atlas the bake wrote that is no wider than wanted', () => {
    expect(pickAtlas([8192, 4096], 8192)).toBe(8192);
    expect(pickAtlas([8192, 4096], 4096)).toBe(4096);
    expect(pickAtlas([2048, 1024], 8192)).toBe(2048);
    expect(pickAtlas([8192], 4096)).toBe(8192);
    expect(pickAtlas(undefined, 4096)).toBe(4096);
  });

  it('draws each sky kind as a member of its type', () => {
    expect(SKY_KIND_TYPE).toEqual({ spiral: 'spiral', barred: 'barred', elliptical: 'elliptical', ring: 'lenticular' });
  });

  it('packs the meta into the shader’s slots', () => {
    const v = bakedUniformValues(META);
    expect(v.gamma).toBe(2.6);
    expect(v.globularScale).toEqual([5, 6, 7]);
    // spiral, barred, elliptical, ring → [first slot, how many]
    expect(v.kinds).toEqual([[0, 1, 0, 0], [1, 1, 0, 0], [3, 1, 0, 0], [2, 1, 0, 0]]);
    expect(v.scaleA[0]).toEqual([1, 2, 3, 0]);
    expect(v.scaleB[0]).toEqual([4, 5, 6, 0]);
    expect(v.scaleA[3]).toEqual([0, 0, 0, 0]);
    expect(v.heights[0]).toEqual([0.02, 0.05, 0.012, 0.006]);
    expect(v.axes[3]).toEqual([1, 0.9, 0.7, -1]);
    expect(v.globular[3]).toEqual([0, 2e-5, 0, 0]);
    // Sérsic's b(n), Ciotti and Bertin's series
    expect(v.bulge[3][3]).toBeCloseTo(7.669, 2);
    for (const k of ['scaleA', 'scaleB', 'heights', 'bulge', 'axes', 'globular']) expect(v[k]).toHaveLength(MEMBERS);
  });

  it('gives every slot zeros and no kind a member when there is no meta', () => {
    const v = bakedUniformValues(null);
    expect(v.kinds.every((k) => k[1] === 0)).toBe(true);
    expect(v.axes.every((a) => a.every((x) => x === 0))).toBe(true);
  });
});

describe('the baked galaxy shader', () => {
  const declared = (src) => [...src.matchAll(/uniform\s+\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((n) => n.trim().replace(/\[\d+\]$/, '')));

  it('declares every uniform the loader fills, and reads no other of its own', () => {
    const maps = createBakedGalaxyMaps();
    const own = Object.keys(maps.uniforms);
    const names = declared(BAKED_GALAXY_FRAG);
    for (const n of own) expect(names).toContain(n);
    expect(names.filter((n) => /^(baked|uBaked)/.test(n)).sort()).toEqual([...own].sort());
    maps.dispose();
  });

  it('reads the volume’s varyings as its vertex shader writes them, and uses no reserved word', () => {
    const varyings = (src) => [...src.matchAll(/varying\s+\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((n) => n.trim())).sort();
    expect(varyings(BAKED_GALAXY_FRAG)).toEqual(varyings(GALAXY_VOLUME_VERT));
    expect(reservedIn(BAKED_GALAXY_FRAG)).toEqual([]);
    expect(BAKED_GALAXY_FRAG).toMatch(/for\s*\(int i=0;i<BAKED_STEPS;/);
  });
});

describe('the baked galaxy maps', () => {
  it('waits for the meta and both atlases, then is ready, once', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => META });
    const load = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new THREE.Texture());
    const maps = createBakedGalaxyMaps({ level: 'mid' });
    try {
      expect(maps.uniforms.uBakedReady.value).toBe(0);
      await Promise.all([maps.load(), maps.load()]);
      expect(fetchSpy).toHaveBeenCalledOnce();
      expect(load.mock.calls.map((c) => c[0])).toEqual(['/houdini-space/galaxies/atlas-a-4096.webp', '/houdini-space/galaxies/atlas-b-4096.webp']);
      expect(maps.uniforms.uBakedReady.value).toBe(1);
      expect(maps.uniforms.uBakedTile.value).toBe(2048);
      expect(maps.uniforms.bakedA.value.colorSpace).toBe(THREE.NoColorSpace);
      expect(maps.uniforms.bakedA.value.flipY).toBe(false);
      expect(maps.uniforms.uBakedKinds.value[2].toArray()).toEqual([3, 1, 0, 0]);
    } finally {
      fetchSpy.mockRestore();
      load.mockRestore();
      maps.dispose();
    }
  });

  it('stays unready, and says so once, when an atlas does not come', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => META });
    const load = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockRejectedValue(new Error('404'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const maps = createBakedGalaxyMaps();
    try {
      await maps.load();
      expect(maps.uniforms.uBakedReady.value).toBe(0);
      expect(warn).toHaveBeenCalledOnce();
    } finally {
      fetchSpy.mockRestore();
      load.mockRestore();
      warn.mockRestore();
      maps.dispose();
    }
  });
});
