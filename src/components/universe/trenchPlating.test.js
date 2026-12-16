import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HullMaterial } from '../../lib/three/hull/materials';
import { TRENCH_PLATING, aoColours, platedMaterial, plates, platingUrls } from './trenchPlating';

describe('the trench’s plating', () => {
  it('dresses the channel’s material alone', () => {
    expect(plates({ name: 'Hullplates2' })).toBe(true);
    for (const name of ['DirtyMetal', 'Glass', 'RedGlow', '']) expect(plates({ name })).toBe(false);
    expect(plates(null)).toBe(false);
  });

  it('is the space hull’s set at every level’s size: the same picture, made to run', () => {
    expect(platingUrls('ultra').color).toMatch(/plating-color-4k\.ktx2$/);
    expect(platingUrls('high').normal).toMatch(/plating-normal-4k\.ktx2$/);
    expect(platingUrls('mid').arm).toMatch(/plating-arm-2k\.ktx2$/);
    expect(platingUrls('low').color).toMatch(/plating-color-1k\.ktx2$/);
  });

  it('tiles finer than a 4K screen’s pixel from the chase camera inside the trench', () => {
    // (a model UV about 0.057 units on the galaxy's station: its channel's 120 repeats over its 6.8 units)
    const tile = 0.057 / TRENCH_PLATING.repeat;
    const pixel = (2 * 1.1 * Math.tan((17 * Math.PI) / 180)) / 2160;
    expect(tile / 4096).toBeLessThan(pixel);
    // and not so fine that the plates read as grain: a tile under a unit, over a third
    expect(tile).toBeGreaterThan(0.33);
    expect(tile).toBeLessThan(1);
  });

  it('lays the model’s baked occlusion on as a soft vertex colour', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    // (as three's loader names it: the file's `_AO` in lower case)
    g.setAttribute('_ao', new THREE.BufferAttribute(new Float32Array([0, 0.5, 1]), 1));
    aoColours(g);
    const c = g.getAttribute('color');
    expect(c.itemSize).toBe(3);
    expect(c.getX(0)).toBeCloseTo(1 - TRENCH_PLATING.ao, 6);
    expect(c.getY(1)).toBeCloseTo(1 - TRENCH_PLATING.ao / 2, 6);
    expect(c.getZ(2)).toBeCloseTo(1, 6);
    // without one, white: never black for want of an attribute
    const bare = new THREE.BufferGeometry();
    bare.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    expect([...aoColours(bare).getAttribute('color').array]).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('is a HullMaterial in the old tone, its maps copies tiled, the loaded ones left as they were', () => {
    const maps = { color: new THREE.Texture(), normal: new THREE.Texture(), arm: new THREE.Texture() };
    const m = platedMaterial({ name: 'Hullplates2' }, maps);
    expect(m).toBeInstanceOf(HullMaterial);
    expect(m.vertexColors).toBe(true);
    expect(m.map).not.toBe(maps.color);
    expect(m.map.source).toBe(maps.color.source);
    expect(m.map.repeat.x).toBeCloseTo(TRENCH_PLATING.repeat, 9);
    expect(m.map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(m.normalMap.repeat.y).toBeCloseTo(TRENCH_PLATING.repeat, 9);
    expect(m.roughnessMap).toBe(m.aoMap);
    expect(maps.color.repeat.x).toBe(1);
    expect(m.color.r).toBeCloseTo(TRENCH_PLATING.tone[0], 3);
    expect(TRENCH_PLATING.tone.every((v) => v > 0 && v <= 1)).toBe(true);
    expect(m.fine).toBe(TRENCH_PLATING.fine);
  });
});
