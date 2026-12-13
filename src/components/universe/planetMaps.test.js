import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

// (no network: each map "loads" at once, and one of them is missing)
vi.mock('../../lib/three/textures', async (own) => ({
  ...(await own()),
  loadTexture: vi.fn(async (url) => {
    if (url.includes('/earth-clouds')) throw new Error('404');
    return { url };
  }),
}));

const { FADE_S, MAP_NAMES, fadeStep, loadTextures, mapFade, mapFile } = await import('./planetMaps');

describe('loadTextures', () => {
  it('tells the share of the maps in as they come, ending whole even with one missing', async () => {
    const told = [];
    const T = await loadTextures({ level: 'high', onStep: (k) => told.push(k) });
    expect(told).toHaveLength(MAP_NAMES.length);
    expect(told.at(-1)).toBe(1);
    for (let i = 1; i < told.length; i++) expect(told[i]).toBeGreaterThan(told[i - 1]);
    expect(T.earth).toBeTruthy();
    expect(T['earth-clouds']).toBeUndefined();
  });

  it('starts a desktop on Cybertron’s 1024 maps, and every other planet on the file it always had', async () => {
    const T = await loadTextures({ level: 'high' });
    expect(T.transformers.url).toMatch(/\/transformers-sm\.webp$/);
    expect(T['transformers-normal'].url).toMatch(/\/transformers-normal-sm\.webp$/);
    expect(T.middleearth.url).toMatch(/\/middleearth\.webp$/);
    expect((await loadTextures({ level: 'ultra' })).transformers.url).toMatch(/\/transformers\.webp$/);
  });

  it('wraps the flowing sun and cloud maps across the longitude seam as they load', async () => {
    const T = await loadTextures({ level: 'high' });
    expect(T.sun.wrapS).toBe(THREE.RepeatWrapping);
    expect(T.sun.wrapT).toBeUndefined();
    expect(T['rickmorty-clouds'].wrapS).toBe(THREE.RepeatWrapping);
    expect(T['caribbean-clouds'].wrapS).toBe(THREE.RepeatWrapping);
    expect(T.rickmorty.wrapS).toBeUndefined();
  });
});

describe('loadTextures, for one who draws no planet', () => {
  it('loads only the maps it is asked for, and tells their share alone', async () => {
    const told = [];
    const T = await loadTextures({ level: 'high', only: ['plates', 'hull'], onStep: (k) => told.push(k) });
    expect(Object.keys(T).sort()).toEqual(['hull', 'plates', 'small']);
    expect(told).toEqual([0.5, 1]);
  });
});

describe('mapSwapper: a planet’s near maps put on in place of its own', () => {
  const tex = (o = {}) => Object.assign(new THREE.Texture(), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }, o);
  const planet = (map) => {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map });
    group.add(new THREE.Mesh(new THREE.SphereGeometry(1), mat));
    return { group, mat };
  };

  it('wears the near map, and one already set up as its own is not sent to the chip again', async () => {
    const { mapSwapper } = await import('./planetMaps');
    const own = tex();
    const near = tex(); // (as nearMaps has it: the same loader, colour flag and wrap, then uploaded)
    const { group, mat } = planet(own);
    const v = near.version;
    mapSwapper(group, { earth: own }, ['earth'])({ earth: near });
    expect(mat.map).toBe(near);
    expect(near.version).toBe(v); // (no second upload of a set already on the chip)
  });

  it('sends a near map again when it takes a wrap, colour space or sharpness its own had and it lacked', async () => {
    const { mapSwapper } = await import('./planetMaps');
    for (const [key, ownValue, nearValue] of [
      ['wrapS', THREE.RepeatWrapping, THREE.ClampToEdgeWrapping],
      ['wrapT', THREE.MirroredRepeatWrapping, THREE.ClampToEdgeWrapping],
      ['colorSpace', THREE.NoColorSpace, THREE.SRGBColorSpace],
      ['anisotropy', 16, 1],
    ]) {
      const own = tex({ [key]: ownValue });
      const near = tex({ [key]: nearValue });
      const { group } = planet(own);
      const v = near.version;
      mapSwapper(group, { earth: own }, ['earth'])({ earth: near });
      expect(near[key]).toBe(ownValue);
      // (sampler settings and the colour space are read as a texture's uploaded:
      // changed after, they reach the chip only with a new version)
      expect(near.version, key).toBeGreaterThan(v);
    }
  });

  it('puts its own back with null', async () => {
    const { mapSwapper } = await import('./planetMaps');
    const own = tex();
    const { group, mat } = planet(own);
    const swap = mapSwapper(group, { earth: own }, ['earth']);
    swap({ earth: tex() });
    swap(null);
    expect(mat.map).toBe(own);
  });
});

describe('the near maps cross-faded', () => {
  it('runs 0 to 1 over FADE_S, eased, and holds past it', () => {
    expect(fadeStep(10, 10)).toBe(0);
    expect(fadeStep(10, 10 + FADE_S / 2)).toBeCloseTo(0.5, 9);
    expect(fadeStep(10, 10 + FADE_S)).toBe(1);
    expect(fadeStep(10, 99)).toBe(1);
    expect(fadeStep(10, 9)).toBe(0);
  });

  it('reads both colour maps while it runs, hooked outside the ground’s own', () => {
    const far = new THREE.Texture();
    const mat = new THREE.MeshStandardMaterial({ map: far });
    mat.onBeforeCompile = (shader) => (shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n// ground'));
    mat.customProgramCacheKey = () => 'ground';
    const u = mapFade(mat);
    expect(u.uFadeMap.value).toBe(far);
    expect(u.uFadeMix.value).toBe(1);
    expect(mat.customProgramCacheKey()).toBe('fade-ground');
    const shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <map_fragment>' };
    mat.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('mix(texture2D(uFadeMap, vMapUv), sampledDiffuseColor, uFadeMix)');
    expect(shader.fragmentShader.indexOf('uFadeMix);')).toBeLessThan(shader.fragmentShader.indexOf('// ground'));
    expect(shader.uniforms.uFadeMix).toBe(u.uFadeMix);
    expect(mapFade(new THREE.MeshStandardMaterial())).toBeNull();
  });

  it('knows the roughness Music and Cybertron wear now, one file at every level', () => {
    for (const name of ['music-rough', 'transformers-rough']) {
      expect(MAP_NAMES).toContain(name);
      expect(mapFile(name, 'high')).toBe(`${name}.webp`);
      expect(mapFile(name, 'mid')).toBe(`${name}.webp`);
    }
  });
});
