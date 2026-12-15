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

const { loadTexture } = await import('../../lib/three/textures');
const { FADE_S, MAP_NAMES, fadeStep, loadTextures, mapFade, mapFile, nearSet } = await import('./planetMaps');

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

  it('shares Astra’s native solar map on capable desktops and respects the texture limit', async () => {
    const only = ['sun'];
    for (const level of ['high', 'ultra']) {
      const T = await loadTextures({ only, level, maxTextureSize: 4096 });
      expect(T.sun.url).toBe('/astra/explorer/assets/sun.webp');
      const limited = await loadTextures({ only, level, maxTextureSize: 2048 });
      expect(limited.sun.url).toBe('/textures/universe/' + mapFile('sun', level));
    }
    for (const level of ['mid', 'low']) {
      const T = await loadTextures({ only, level });
      expect(T.sun.url).toBe('/textures/universe/sun-sm.webp');
    }
  });

  it('falls back to the local solar map and reports progress only once if the native file fails', async () => {
    loadTexture.mockRejectedValueOnce(new Error('404'));
    const told = [];
    const T = await loadTextures({ only: ['sun'], level: 'ultra', onStep: (k) => told.push(k) });
    expect(T.sun.url).toBe('/textures/universe/sun-hq.webp');
    expect(T.sun.wrapS).toBe(THREE.RepeatWrapping);
    expect(told).toEqual([1]);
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

describe('native planet detail within the texture and memory budgets', () => {
  const capable = { memory: 8, auto: 'high', detail: 'high' };
  const files = (id, level, options) => nearSet(id, level, options).map((m) => m.file);

  it('loads Earth’s 8K source maps in orbit and restores the local 4K pair if they fail', async () => {
    const options = { maxTextureSize: 8192, hardware: capable };
    const T = await loadTextures({ only: ['earth', 'earth-normal'], level: 'high', ...options });
    expect(T.earth.url).toBe('/textures/universe/earth.webp');
    expect(T['earth-normal'].url).toBe('/textures/universe/earth-normal.webp');
    expect(T['earth-normal'].wrapS).toBe(THREE.RepeatWrapping);
    const set = nearSet('travel', 'high', options);
    expect(set).toEqual(expect.arrayContaining([
      { name: 'earth', file: 'earth-8k.webp', fallback: 'earth-hq.webp', colour: true },
      { name: 'earth-night', file: 'earth-night-8k.webp', fallback: 'earth-night-hq.webp', colour: true },
      { name: 'earth-clouds', file: 'earth-clouds-4k.webp', fallback: 'earth-clouds-hq.webp', colour: false },
      { name: 'earth-rough', file: 'earth-rough-4k.webp', colour: false },
      { name: 'earth-normal', file: 'earth-normal-8k.webp', fallback: 'earth-normal-4k.webp', colour: false },
    ]));
    // Ultra already holds the HQ pair. Eviction must never dispose it.
    const ultra = nearSet('travel', 'ultra', options);
    expect(ultra).toHaveLength(5);
    expect(ultra.filter((m) => m.fallback).map((m) => m.name)).toEqual(['earth-normal']);
  });

  it('wears the 16,384 day side only at Ultra, where it is baked and the chip goes that wide', () => {
    const real16 = new Set(['earth']);
    const day = (level, options) => nearSet('travel', level, { hardware: capable, real16, ...options }).find((m) => m.name === 'earth');
    expect(day('ultra', { maxTextureSize: 16384 })).toEqual({ name: 'earth', file: 'earth-16k.ktx2', fallback: 'earth-8k.webp', colour: true });
    expect(day('ultra', { maxTextureSize: 8192 }).file).toBe('earth-8k.webp');
    expect(day('high', { maxTextureSize: 16384 }).file).toBe('earth-8k.webp');
    expect(day('ultra', { maxTextureSize: 16384, real16: new Set() }).file).toBe('earth-8k.webp');
    // (under 8 GB the far 4,096 it already holds is what it keeps)
    expect(day('ultra', { maxTextureSize: 16384, hardware: { memory: 6, auto: 'high', detail: 'high' } })).toBeUndefined();
  });

  it('gives every level Earth’s measured day, night, relief and seas, smaller where the device is', async () => {
    const earth = ['earth', 'earth-night', 'earth-normal', 'earth-rough'];
    for (const level of ['low', 'mid']) {
      const T = await loadTextures({ small: true, level, only: earth, hardware: { phone: true } });
      expect(earth.map((n) => T[n].url.split('/').pop())).toEqual(['earth-sm.webp', 'earth-night-sm.webp', 'earth-normal-sm.webp', 'earth-rough.webp']);
    }
    expect(files('travel', 'low', { hardware: { phone: true } })).toEqual([]);
    expect(files('travel', 'mid', { hardware: { memory: 4, auto: 'mid', detail: 'mid' } })).toEqual(expect.arrayContaining(['earth.webp', 'earth-night.webp', 'earth-normal.webp']));
  });

  it('keeps the relief and the seas at 4,096 where the device stops there', () => {
    const set = nearSet('travel', 'high', { hardware: capable, maxTextureSize: 4096 });
    expect(set).toEqual(expect.arrayContaining([
      { name: 'earth-normal', file: 'earth-normal-4k.webp', colour: false },
      { name: 'earth-rough', file: 'earth-rough-4k.webp', colour: false },
    ]));
  });

  it('uses native 4096 maps at manual Mid only on a capable desktop, without pulling in 8192', async () => {
    const hardware = { ...capable, detail: 'mid' };
    const options = { hardware, maxTextureSize: 8192 };
    const T = await loadTextures({ small: true, only: ['sun'], ...options });
    expect(T.sun.url).toBe('/astra/explorer/assets/sun.webp');
    expect(files('travel', 'mid', options)).toEqual(expect.arrayContaining(['earth-hq.webp', 'earth-night-hq.webp', 'earth-clouds-4k.webp']));
    expect(files('office', 'mid', options)).toContain('office-xl.ktx2');
    expect(files('office', 'mid', { hardware: { ...hardware, auto: 'mid' } })).not.toContain('office-xl.ktx2');
  });

  it('limits native day and night to the device, even under an explicit quality override', async () => {
    const options = { hardware: capable, maxTextureSize: 4096 };
    expect(files('travel', 'high', options)).toContain('earth-hq.webp');
    for (const limited of [{ maxTextureSize: 2048 }, { hardware: { memory: 4 } }, { hardware: { phone: true } }, { hardware: { saveData: true } }]) {
      const cap = { ...options, ...limited };
      expect(files('travel', 'ultra', cap)).toEqual([]);
      expect(files('marvel', 'high', cap)).toContain('marvel-hq.webp');
      const T = await loadTextures({ level: 'ultra', only: ['sun', 'earth'], ...cap });
      expect(T.sun.url).toBe('/textures/universe/sun-hq.webp');
      expect(T.earth.url).toBe('/textures/universe/earth.webp');
    }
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
