import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { BAY_LIGHT, HULL_SIZE, ROOM_DEPTH, ROOM_FRAG, RoomMaterial, hullGeometry, hullMapUrl, hullMapUrls, hullMaterials } from './materials';
import { createHull } from './build';

describe('the hull’s materials', () => {
  it('takes its maps at the level’s size: 4K on High and Ultra, 2K on Mid, 1K on Low, every one baked', () => {
    expect(HULL_SIZE).toEqual({ low: '1k', mid: '2k', high: '4k', ultra: '4k' });
    expect(hullMapUrl('plating', 'color', 'high')).toBe('/textures/space/hull/plating-color-4k.ktx2');
    expect(hullMapUrl('worn', 'arm', 'low')).toBe('/textures/space/hull/worn-arm-1k.ktx2');
    for (const level of Object.keys(HULL_SIZE))
      for (const [set, roles] of Object.entries({ plating: ['color', 'normal', 'arm'], worn: ['color', 'normal', 'arm'], dark: ['color', 'normal', 'arm'], rust: ['color', 'normal', 'arm'], rock: ['color', 'normal'] }))
        for (const role of roles) {
          const file = new URL(`../../../../public${hullMapUrl(set, role, level)}`, import.meta.url);
          expect(existsSync(file), String(file)).toBe(true);
        }
  });

  it('makes a material a slot: the sets tiled and painted by vertex colour, the bay lit by its baked light, the emitters as they are', async () => {
    const load = vi.fn(async () => new THREE.Texture());
    const mats = await hullMaterials({ level: 'mid', load });
    expect(Object.keys(mats).sort()).toEqual(['bay', 'blink', 'dark', 'glow', 'pane', 'plating', 'rock', 'room', 'rust', 'worn']);
    // (one ask a file, the rust set's three among them: the bay wears the worn plate's maps)
    expect(load).toHaveBeenCalledTimes(14);
    expect(hullMapUrls('mid')).toEqual(new Set(load.mock.calls.map(([url]) => url)));
    expect(load).toHaveBeenCalledWith('/textures/space/hull/plating-color-2k.ktx2', expect.objectContaining({ color: true, wrap: true }));
    expect(load).toHaveBeenCalledWith('/textures/space/hull/plating-normal-2k.ktx2', expect.objectContaining({ color: false, wrap: true }));
    for (const slot of ['plating', 'worn', 'dark', 'bay']) {
      const m = mats[slot];
      expect(m.isMeshStandardMaterial, slot).toBe(true);
      expect(m.vertexColors, slot).toBe(true);
      for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap']) expect(m[k]?.isTexture, `${slot} ${k}`).toBe(true);
    }
    expect(mats.bay.lightMap.isTexture).toBe(true);
    expect(mats.bay.lightMap.channel).toBe(0);
    expect(mats.bay.lightMapIntensity).toBe(BAY_LIGHT);
    expect(mats.plating.lightMap).toBe(null);
    expect(mats.rock.metalness).toBe(0);
    expect(mats.rock.roughnessMap).toBe(null);
    for (const slot of ['glow', 'blink']) {
      expect(mats[slot].isMeshBasicMaterial).toBe(true);
      expect(mats[slot].toneMapped).toBe(false); // (their colour is light, for the post's curve and bloom)
      expect(mats[slot].vertexColors).toBe(true);
    }
  });

  it('draws a lit window as a room behind its glass, the same room when cloned, its mean from far off', () => {
    const room = new RoomMaterial();
    expect(room.isMeshBasicMaterial).toBe(true);
    expect(room.toneMapped).toBe(false);
    expect(room.vertexColors).toBe(true);
    const shader = { vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <color_pars_fragment>\n#include <color_fragment>' };
    room.clone().onBeforeCompile(shader);
    expect(shader.vertexShader).toContain('vRoomUv = uv;');
    expect(shader.fragmentShader).toContain(ROOM_FRAG);
    expect(shader.fragmentShader).toContain('diffuseColor.rgb *= roomLight( vColor.rgb );');
    expect(room.clone().customProgramCacheKey()).toBe('hull-room');
    expect(ROOM_FRAG).toContain(`-${ROOM_DEPTH.toFixed(2)} / d.z`);
    // (a pane's UV is a unit its height, whatever the hull's texel or the frame's scale)
    const h = createHull({ texel: 1 / 26 });
    h.at([5, 0, 0], [0, 1, 0], (q) => q.pane('room', 3, 1.5), 1 / 64);
    const { uv } = h.done().slots.room;
    expect(Math.max(...uv.filter((_, i) => i % 2 === 0))).toBeCloseTo(2, 6);
    expect(Math.max(...uv.filter((_, i) => i % 2 === 1))).toBeCloseTo(1, 6);
    expect(Math.min(...uv)).toBeCloseTo(0, 6);
  });

  it('makes a geometry of the builder’s numbers', () => {
    const g = hullGeometry({ position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array(6), color: new Float32Array(9).fill(1) });
    expect(g.attributes.position.count).toBe(3);
    expect(Object.keys(g.attributes).sort()).toEqual(['color', 'normal', 'position', 'uv']);
    expect(g.boundingSphere.radius).toBeGreaterThan(0);
  });
});
