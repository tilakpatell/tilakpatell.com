import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BAND, FOLK, PLAIN, SWATCHES, clothWeight, lookOf, outfit, outfitShader, readLook } from './folk';

describe('folk', () => {
  it('has every figure it names, at a person’s height', () => {
    for (const [who, s] of Object.entries(FOLK)) {
      expect(existsSync(join('public', s.url)), who).toBe(true);
      expect(s.h).toBeGreaterThan(1.4);
      expect(s.h).toBeLessThan(2);
    }
    expect(PLAIN).toEqual(['man', 'woman']);
  });

  it('dyes white and pale grey cloth, and leaves skin, hair and colour alone', () => {
    expect(clothWeight([0.95, 0.94, 0.92])).toBeGreaterThan(0.95); // white cotton
    expect(clothWeight([0.62, 0.62, 0.64])).toBeGreaterThan(0.9); // a fold in it
    expect(clothWeight([0.78, 0.55, 0.42])).toBe(0); // light brown skin
    expect(clothWeight([0.55, 0.37, 0.27])).toBe(0); // medium brown skin
    expect(clothWeight([0.08, 0.06, 0.05])).toBe(0); // black hair
    expect(clothWeight([0.2, 0.2, 0.21])).toBe(0); // a dark shoe sole
    expect(clothWeight([0.8, 0.1, 0.15])).toBe(0); // a red already there
  });

  it('gives a seed the same look each time, and looks that differ across seeds', () => {
    expect(lookOf(7)).toEqual(lookOf(7));
    const many = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(lookOf(i))));
    expect(many.size).toBeGreaterThan(15);
    for (let i = 0; i < 40; i++) {
      const l = lookOf(i);
      expect(SWATCHES[l.shirt]).toBeTypeOf('number');
      expect(SWATCHES[l.legs]).toBeTypeOf('number');
    }
  });

  it('believes a look off the wire only for ids it knows', () => {
    expect(readLook({ body: 'woman', shirt: 'teal', legs: 'denim' })).toEqual({ body: 'woman', shirt: 'teal', legs: 'denim' });
    expect(readLook({ body: 'woman', shirt: '#ff0000', legs: 'constructor' })).toEqual({ body: 'woman', shirt: 'white', legs: 'navy' });
    expect(readLook({ body: 'robot' })).toBeNull();
    expect(readLook({ body: 'toString' })).toBeNull();
    expect(readLook(null)).toBeNull();
    expect(readLook('man')).toBeNull();
  });

  it('lays the outfit into the shaders after the map is read', () => {
    const s = outfitShader({ vertexShader: 'void main(){\n#include <begin_vertex>\n}', fragmentShader: 'void main(){\n#include <map_fragment>\n}' });
    expect(s.vertexShader).toMatch(/#include <begin_vertex>\nvFolkY = position\.y;/);
    expect(s.fragmentShader).toMatch(/uniform vec3 uFolkShirt;/);
    expect(s.fragmentShader.indexOf('#include <map_fragment>')).toBeLessThan(s.fragmentShader.indexOf('uFolkBand.y'));
  });

  it('dyes a copy of the material in a look’s colours', () => {
    const base = new THREE.MeshStandardMaterial();
    const m = outfit(base, { shirt: 'red', legs: 'navy', band: [0, 1, 2] });
    expect(m).not.toBe(base);
    expect(m.userData.folk.uFolkShirt.value.getHex()).toBe(new THREE.Color(SWATCHES.red).getHex());
    expect(m.userData.folk.uFolkBand.value.toArray()).toEqual([0, 1, 2]);
    expect(m.customProgramCacheKey()).toBe('folk-outfit');
    expect(BAND[0]).toBeLessThan(BAND[1]);
    expect(BAND[1]).toBeLessThan(BAND[2]);
  });
});
