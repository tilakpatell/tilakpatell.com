import { describe, expect, it } from 'vitest';
import { classOf } from './pbr-classes.mjs';
import { declareWebp, wideVec3, zeroUv } from './glb-patch.mjs';
import { blur, constOrm, flatNormal, normalMap, ormMap } from './pbr-maps.mjs';

const ramp = (w, h) => {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.set([x * 4, x * 4, x * 4, 255], (y * w + x) * 4);
  return { w, h, rgba };
};

describe('what a material is', () => {
  it('keeps matte stuff off the metal and puts brass on it', () => {
    for (const [rel, name] of [['models/hogwarts/cast/snape.glb', 'baked'], ['models/hogwarts/creatures/dementor.glb', ''], ['kit/hogwarts/pine.glb', 'Leaves_Pine'], ['kit/hogwarts/pine.glb', 'Bark_NormalTree'], ['models/hogwarts/hall/sorting-hat.glb', 'cuero']])
      expect(classOf(rel, name).metal, `${rel} ${name}`).toBe(0);
    expect(classOf('models/hogwarts/props/express-engine.glb', 'Gold').metal[0]).toBeGreaterThanOrEqual(0.72);
    expect(classOf('models/hogwarts/props/express-engine.glb', 'Glass').id).toBe('glass');
    expect(classOf('kit/hogwarts/pine.glb', 'Leaves_Pine').id).toBe('foliage');
    expect(classOf('models/hogwarts/creatures/dementor.glb').rough[0]).toBeGreaterThanOrEqual(0.74);
  });
});

describe('the maps', () => {
  it('leans a ramp’s normal toward the dark side, +Y up, and keeps it a unit vector', () => {
    const n = normalMap(ramp(64, 64), classOf('models/hogwarts/props/stand.glb', 'x'));
    const i = (32 * 64 + 32) * 3;
    expect(n.rgb[i]).toBeLessThan(128);
    expect(Math.abs(n.rgb[i + 1] - 128)).toBeLessThanOrEqual(1);
    expect(n.rgb[i + 2]).toBeGreaterThan(128);
  });
  it('packs roughness in G inside the class range and metal in B only for metal', () => {
    const cloth = ormMap(ramp(64, 64), classOf('models/hogwarts/cast/snape.glb', 'baked'));
    const brass = ormMap(ramp(64, 64), classOf('models/hogwarts/props/express-engine.glb', 'Gold'));
    for (let i = 0; i < 64 * 64; i++) {
      expect(cloth.rgb[i * 3 + 1]).toBeGreaterThanOrEqual(Math.floor(0.56 * 255));
      expect(cloth.rgb[i * 3 + 2]).toBe(0);
      expect(brass.rgb[i * 3 + 2]).toBeGreaterThanOrEqual(Math.floor(0.72 * 255));
    }
    expect([...flatNormal().rgb.slice(0, 3)]).toEqual([128, 128, 255]);
    expect([...constOrm(1, 0.5, 0).rgb.slice(0, 3)]).toEqual([255, 128, 0]);
  });
  it('blurs a constant to itself', () => {
    expect(blur(new Float32Array(64).fill(0.5), 8, 8, 2).every((v) => Math.abs(v - 0.5) < 1e-5)).toBe(true);
  });
});

describe('the GLB json', () => {
  it('moves a plain WebP source behind the extension and declares it', () => {
    const json = { images: [{ mimeType: 'image/webp' }, { mimeType: 'image/png' }], textures: [{ source: 0 }, { source: 1 }] };
    expect(declareWebp(json)).toBe(1);
    expect(json.textures[0]).toEqual({ extensions: { EXT_texture_webp: { source: 0 } } });
    expect(json.textures[1]).toEqual({ source: 1 });
    expect(json.extensionsUsed).toContain('EXT_texture_webp');
  });
  it('gives a UV-less primitive zero UVs and finds the wide vec3 attributes', () => {
    const json = { accessors: [{ componentType: 5122, count: 3, type: 'VEC3' }, { componentType: 5120, count: 3, type: 'VEC3' }], meshes: [{ primitives: [{ material: 0, attributes: { POSITION: 0, NORMAL: 1 } }] }] };
    expect(zeroUv(json, 0)).toBe(1);
    expect(json.accessors[2]).toEqual({ componentType: 5126, count: 3, type: 'VEC2' });
    expect(wideVec3(json)).toEqual([{ attribute: 'NORMAL', componentType: 5120 }]);
  });
});
