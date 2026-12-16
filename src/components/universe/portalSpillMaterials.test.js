import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SETS, STUFF, dressed, stuffMaps, stuffOf } from './portalSpillMaterials';
import { METRES, PROPS } from './portalSpillProps';

describe('what the Rift’s things are made of', () => {
  it('reads each part’s surface back to its stuff', () => {
    expect(stuffOf(0.92, 0)).toBe('fabric');
    expect(stuffOf(0.62, 0)).toBe('wood');
    expect(stuffOf(0.48, 0.05)).toBe('paint');
    expect(stuffOf(0.38, 0)).toBe('composite');
    expect(stuffOf(0.55, 0)).toBe('composite');
    expect(stuffOf(0.06, 0)).toBe('glass');
    expect(stuffOf(0.32, 1)).toBe('metal');
  });

  it('gives every stuff a set of the hull library, and every set a tile under a metre and a half', () => {
    for (const kind of STUFF) {
      expect(SETS[kind].set).toMatch(/^[a-z]+$/);
      expect(SETS[kind].tile).toBeGreaterThan(0.1);
      expect(SETS[kind].tile).toBeLessThanOrEqual(1.5);
    }
  });

  it('keeps every thing’s shape and sorts its triangles into a group a stuff, with UVs at its true size', () => {
    for (const kind of Object.keys(PROPS)) {
      const raw = PROPS[kind]();
      const before = raw.getAttribute('position').count;
      const box = new THREE.Box3().setFromBufferAttribute(raw.getAttribute('position'));
      const geo = dressed(raw, METRES[kind]);
      expect(geo.getAttribute('position').count).toBe(before);
      expect(new THREE.Box3().setFromBufferAttribute(geo.getAttribute('position')).equals(box)).toBe(true);
      // the groups cover every triangle once, in STUFF's order
      expect(geo.groups.reduce((n, g) => n + g.count, 0)).toBe(before);
      geo.groups.forEach((g, i) => {
        if (i) expect(g.materialIndex).toBeGreaterThan(geo.groups[i - 1].materialIndex);
        const sur = geo.getAttribute('surface');
        for (let v = g.start; v < g.start + g.count; v += 3) expect(stuffOf(sur.getX(v), sur.getY(v), sur.getZ(v))).toBe(STUFF[g.materialIndex]);
      });
      // a UV unit is the stuff's tile in metres: across the thing's longest side (one unit), METRES / tile repeats at most
      const uv = geo.getAttribute('uv');
      expect(uv.count).toBe(before);
      let most = 0;
      for (let i = 0; i < uv.count; i++) most = Math.max(most, Math.abs(uv.getX(i)), Math.abs(uv.getY(i)));
      const finest = Math.min(...STUFF.map((s) => SETS[s].tile));
      expect(most).toBeLessThanOrEqual((METRES[kind] / finest) * 0.5 + 1e-6);
      expect(most).toBeGreaterThan(0);
    }
  });

  it('asks the loader for each stuff’s maps at the level’s size', async () => {
    const asked = [];
    const maps = stuffMaps('mid', (url, o) => (asked.push([url, o.color]), Promise.resolve({ url })));
    const fabric = await maps.fabric;
    expect(fabric.map.url).toBe('/textures/space/hull/fabric-color-2k.ktx2');
    expect(fabric.normalMap.url).toBe('/textures/space/hull/fabric-normal-2k.ktx2');
    expect(fabric.roughnessMap.url).toBe('/textures/space/hull/fabric-arm-2k.ktx2');
    const glass = await maps.glass;
    expect(glass.map).toBeUndefined(); // (clear: its smudges alone)
    expect(glass.roughnessMap.url).toBe('/textures/space/hull/worn-arm-2k.ktx2');
    expect(asked.filter(([, colour]) => colour).every(([u]) => u.includes('-color-'))).toBe(true);
    const failed = stuffMaps('low', () => Promise.reject(new Error('offline')));
    expect(await failed.metal).toBeNull();
  });
});
