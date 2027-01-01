import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { BAY_LIGHT, GRIME, GRIME_FRAG, HULL_SIZE, HullMaterial, ROOM_DEPTH, ROOM_FRAG, RoomMaterial, hullGeometry, hullMapUrl, hullMapUrls, hullMaterials, fineColour, fineRough } from './materials';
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

  it('weathers a hull in its own space, as space and use leave one, the worked stations the grubbiest', async () => {
    const mats = await hullMaterials({ level: 'low', load: vi.fn(async () => new THREE.Texture()), grime: GRIME.sw });
    for (const slot of ['plating', 'worn', 'dark', 'rust', 'bay']) {
      expect(mats[slot]).toBeInstanceOf(HullMaterial);
      expect(mats[slot].grime.value).toBe(GRIME.sw);
    }
    expect(mats.rock).not.toBeInstanceOf(HullMaterial);
    // (a clone's grime is its own: one station's family does not set another's)
    const c = mats.plating.clone();
    c.grime.value = GRIME.rm;
    expect(mats.plating.grime.value).toBe(GRIME.sw);
    expect(c).toBeInstanceOf(HullMaterial);
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <normal_fragment_maps>' };
    c.onBeforeCompile(shader);
    expect(shader.uniforms.uGrime).toBe(c.grime);
    expect(shader.vertexShader).toContain('vHullAt = position;');
    expect(shader.fragmentShader).toContain(GRIME_FRAG);
    expect(shader.fragmentShader).toContain('roughnessFactor = clamp(');
    // (on every channel the light reads, so the sun and the hull's own shadow show it: the dirt matt and no
    // metal, the scuffed paint bright and all metal, the normal pitted and buckled; each after the set's own map)
    const f = shader.fragmentShader;
    expect(f.indexOf('hullDirt = clamp(')).toBeGreaterThan(f.indexOf('#include <color_fragment>'));
    expect(f.indexOf('roughnessFactor = mix(')).toBeGreaterThan(f.indexOf('#include <roughnessmap_fragment>'));
    expect(f.indexOf('metalnessFactor = mix(')).toBeGreaterThan(f.indexOf('#include <metalnessmap_fragment>'));
    expect(f.indexOf('normal = hullBump(')).toBeGreaterThan(f.indexOf('#include <normal_fragment_maps>'));
    // (and none of it where there is none: every term is scaled by the grime)
    for (const line of f.split('\n').filter((l) => /hullDirt = clamp|^ +hullBare = |float h = /.test(l))) expect(line).toMatch(/uGrime|g1/);
    // (asked for a finer read, its colour and its roughness are read again as its normal is, under the weathering)
    const close = mats.plating.clone();
    close.fine = 6;
    const fs = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <normal_fragment_maps>' };
    close.onBeforeCompile(fs);
    expect(fs.fragmentShader).toContain(fineColour(6));
    expect(fs.fragmentShader).toContain(fineRough(6));
    expect(fs.fragmentShader.indexOf(fineColour(6))).toBeLessThan(fs.fragmentShader.indexOf('hullDirt = clamp('));
    expect(fs.fragmentShader.indexOf(fineRough(6))).toBeLessThan(fs.fragmentShader.indexOf('roughnessFactor = mix('));
    expect(close.customProgramCacheKey()).not.toBe(mats.plating.customProgramCacheKey());
    expect(f).not.toContain('fineUv');
    expect(GRIME.sw).toBeGreaterThan(GRIME.own);
    expect(GRIME.own).toBeGreaterThan(GRIME.rm);
  });

  it('makes a geometry of the builder’s numbers', () => {
    const g = hullGeometry({ position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array(6), color: new Float32Array(9).fill(1) });
    expect(g.attributes.position.count).toBe(3);
    expect(Object.keys(g.attributes).sort()).toEqual(['color', 'normal', 'position', 'uv']);
    expect(g.boundingSphere.radius).toBeGreaterThan(0);
  });

  it('keeps a pane’s room as it was without cells, and draws a band’s cells as panes with them', async () => {
    const { createHash } = await import('node:crypto');
    // (the room's fragment as main had it on 2026-12-17, before the cells: the gate's, wrecks' and mines' rooms)
    expect(createHash('sha256').update(ROOM_FRAG).digest('hex')).toBe('ff00e43231b915aa45a8db528430fea2723f04d863d1b192b9214db42c85de00');
    const plain = { vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <color_pars_fragment>\n#include <color_fragment>' };
    new RoomMaterial().onBeforeCompile(plain);
    expect(plain.fragmentShader).not.toContain('ROOM_CELLS');
    const rows = new RoomMaterial({ cells: { pane: [2.6, 1.5], cell: [3.5, 3.5], lit: 0.62 } });
    const shader = { vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <color_pars_fragment>\n#include <color_fragment>' };
    rows.clone().onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('ROOM_CELLS');
    expect(rows.clone().customProgramCacheKey()).toBe('hull-room-cells');
    expect(new RoomMaterial().customProgramCacheKey()).toBe('hull-room');
  });

  it('keeps every other hull’s shader as it was, and reads a station’s maps coarser far off and its weathering by its length, when asked', async () => {
    const { createHash } = await import('node:crypto');
    const compiled = (m) => {
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(shader);
      return shader;
    };
    const hash = (s) => createHash('sha256').update(`${s.vertexShader}\n//--\n${s.fragmentShader}`).digest('hex');
    // (main's, 2026-12-17: the gate's, the wrecks', the mines' and the lattice's hulls; on three r187's standard shader since
    // 2026-12-19, the patch the same: through r186's text it still gives that day's 94c0b66f… and 703641a3…)
    expect(hash(compiled(new HullMaterial()))).toBe('65eb94d4206ec645b567660822e92e2e5d686502c0b69315252dfda624c7ab45');
    expect(hash(compiled(new HullMaterial({ fine: 6 })))).toBe('5a2014e72f65500ff00089c9b5bc281c50d800e2474bc483cebb141c34d7be24');
    expect(new HullMaterial().customProgramCacheKey()).toBe('hull-grime');
    const station = new HullMaterial({ fine: 6, macro: 13.7, place: 1 / 1860 }).clone();
    const s = compiled(station);
    expect(s.fragmentShader).toContain('macroUv');
    expect(s.vertexShader).toContain(`vHullAt = position * ${(1 / 1860).toExponential(6)};`);
    expect(station.customProgramCacheKey()).toBe(`hull-grime-fine-6-macro-13.7-at-${(1 / 1860).toExponential(6)}`);
  });

  it('defers hullMaterialsNow texture fetches until released and skips them when cancelled', async () => {
    const { hullMaterialsNow } = await import('./materials');
    const load = vi.fn(async () => new THREE.Texture());
    let release;
    const stop = vi.fn();
    const held = hullMaterialsNow({
      level: 'mid',
      load,
      live: true,
      defer: (start) => {
        release = start;
        return stop;
      },
    });
    expect(load).not.toHaveBeenCalled();
    release();
    await new Promise((r) => setTimeout(r, 0));
    expect(load).toHaveBeenCalled();
    expect(held.plating.map?.isTexture).toBe(true);

    const load2 = vi.fn(async () => new THREE.Texture());
    let release2;
    const cancelled = hullMaterialsNow({
      level: 'mid',
      load: load2,
      live: true,
      defer: (start) => {
        release2 = start;
        return stop;
      },
    });
    cancelled.cancel();
    expect(stop).toHaveBeenCalledOnce();
    release2();
    await new Promise((r) => setTimeout(r, 0));
    expect(load2).not.toHaveBeenCalled();
  });
});
