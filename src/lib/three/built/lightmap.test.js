import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RGBM, applyLightmaps, decodeRGBM, encodeRGBM, lightmapKind, meshKeys } from './lightmap';
import { createZone } from './room';

const std = (o = {}) => Object.assign(new THREE.MeshStandardMaterial(), o);

describe('a station’s baked light', () => {
  it('keeps irradiance through RGBM, the dark end in fine steps', () => {
    for (const v of [0, 0.004, 0.05, 0.7, 3, 20, 60]) {
      const [r] = decodeRGBM(encodeRGBM(v, v / 2, v / 4));
      expect(Math.abs(r - v), `${v}`).toBeLessThan(Math.max(0.002, v * 0.02));
    }
    // (past the range it holds the range)
    expect(decodeRGBM(encodeRGBM(500, 0, 0))[0]).toBeCloseTo(RGBM, 3);
  });

  it('says what each mesh is to the bake', () => {
    const box = new THREE.BoxGeometry();
    expect(lightmapKind(new THREE.Mesh(box, std()))).toBe('lm');
    expect(lightmapKind(new THREE.Mesh(box, std()), { moved: true })).toBe('occluder');
    expect(lightmapKind(new THREE.Mesh(box, new THREE.MeshBasicMaterial()))).toBe('emitter');
    expect(lightmapKind(new THREE.Mesh(box, std({ transparent: true })))).toBeNull();
    expect(lightmapKind(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending })))).toBeNull();
    expect(lightmapKind(new THREE.Mesh(box, new THREE.ShaderMaterial()))).toBeNull();
  });

  it('puts a room’s lightmap on the meshes the bake names, and leaves the others as they were', () => {
    const zone = createZone('bay', [0, 0, 0], [10, 5, 10], [5, 2, 5]);
    const wall = std();
    const a = new THREE.Mesh(new THREE.BoxGeometry(), wall);
    const b = new THREE.Mesh(new THREE.BoxGeometry(), wall); // (moves: not baked, the same material)
    const c = new THREE.Mesh(new THREE.BoxGeometry(), std()); // (built otherwise since: its count is not the bake’s)
    zone.group.add(a, b, c);
    zone.localize();
    expect(meshKeys(zone).map((k) => k.key)).toEqual(['bay:0', 'bay:1', 'bay:2']);
    const texture = new THREE.Texture();
    const n = applyLightmaps({ bay: zone }, { range: RGBM, zones: { bay: { texture, meshes: [{ key: 'bay:0', count: 36, uv: new Uint16Array(72) }, { key: 'bay:2', count: 12, uv: new Uint16Array(24) }] } } });
    expect(n).toBe(1);
    expect(a.geometry.index).toBeNull();
    expect(a.geometry.attributes.uv1.count).toBe(36);
    expect(a.material.lightMap).toBe(texture);
    expect(a.material.defines.LIGHTMAP_RGBM).toBe('64.0');
    expect(texture.channel).toBe(1);
    expect(b.material).not.toBe(a.material);
    expect(b.material.lightMap).toBeNull();
    expect(b.material.defines.LIGHTMAP_RGBM).toBeUndefined();
    expect(b.material.defines.BOX_ENV).toBe('');
    expect(c.material.lightMap).toBeNull();
    expect(c.geometry.attributes.uv1).toBeUndefined();
  });
});
