import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SEA_SNAP, createWater } from './water';
import { waveMap } from './waveMap';
import { OCEAN_LEVELS } from './ocean/levels';
import { WRAP } from './ocean/seaSurface';
import { rowSpecOf as planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { lookupOf, randomSystems } from '../../../lib/land/flight/fixtures/generated';
import { planetSpecOf as rosterSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';

// (Scarif's sea as main drew it before a generated sea had one of its own)
const SCARIF = { color: '#247681', opacity: 0.86, roughness: 0.12, transparent: true };
const look = (spec, o) => {
  const scene = new THREE.Scene();
  const w = createWater(scene, spec, o);
  const m = w.mesh.material;
  const out = { color: `#${m.color.getHexString()}`, roughness: m.roughness, opacity: m.opacity, transparent: m.transparent };
  w.dispose?.();
  return out;
};
const rows = randomSystems(300, 9).flat();
const lookup = lookupOf(rows);
const generated = rows.filter((r) => r.type === 'ocean').slice(0, 12).map((r) => planetSpecOf(r.id, { expanse: lookup }));

describe('the planet flight’s water', () => {
  it('keeps the fifty’s seas as they were: Scarif’s, its material pinned', () => {
    // (Scarif, one of the fifty: no sea of its own, so the site's colour, roughness and clarity)
    expect(look(rosterSpecOf('scarif'))).toEqual(SCARIF);
  });

  it('wears a generated ocean’s own sea: its shallows, its glint by its chop, its clarity', () => {
    expect(generated.length).toBe(12);
    const seen = new Set();
    for (const spec of generated) {
      const w = spec.water;
      expect(w.shallow, spec.id).toMatch(/^#[0-9a-f]{6}$/);
      const m = look(spec);
      expect(m.roughness).toBe(w.rough);
      expect(m.opacity).toBe(w.clear);
      expect(m.color).toBe(`#${new THREE.Color(w.shallow).lerp(new THREE.Color(spec.palette.accent), 0.15).getHexString()}`);
      seen.add(`${m.color} ${m.roughness} ${m.opacity}`);
    }
    // (twelve oceans, twelve seas)
    expect(seen.size).toBe(12);
  });

  it('never lets lava or a swamp take a sea’s clarity or glint', () => {
    const spec = generated[0];
    for (const kind of ['lava', 'swamp']) {
      const plain = look({ ...spec, water: { kind, level: 0 } });
      expect(look({ ...spec, water: { kind, level: 0, shallow: '#00ff00', rough: 0.3, clear: 0.78 } })).toEqual(plain);
    }
  });

  const compile = (material) => {
    const sh = { ...THREE.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(sh);
    return sh;
  };

  it('gives a generated sea the whole spectral sea on every level and on a touch screen, in one program', () => {
    const keys = new Set();
    for (const [tier, touch, level] of [['low', false, 'low'], ['mid', false, 'mid'], ['high', false, 'high'], ['ultra', false, 'ultra'], ['mid', true, 'low'], ['low', true, 'low']]) {
      for (const spec of generated.slice(0, 3)) {
        const w = createWater(new THREE.Scene(), spec, { tier, touch });
        expect(w.sea, `${spec.id} ${tier}`).toBeTruthy();
        const row = OCEAN_LEVELS[level];
        expect(w.mesh.geometry.attributes.aCell.count).toBe((2 * row.grid + 1) ** 2);
        const sh = compile(w.mesh.material);
        expect(sh.uniforms.uReach.value.x).toBe(row.reach);
        expect(sh.uniforms.uReach.value.z).toBe(row.tile);
        for (const piece of ['uTileSwell', 'uTileSea', 'uTileChop']) {
          expect(sh.vertexShader).toContain(piece);
          expect(sh.fragmentShader).toContain(piece);
        }
        expect(sh.fragmentShader).toContain('whitecap');
        keys.add(w.mesh.material.customProgramCacheKey());
        w.dispose();
      }
    }
    // (every sea, every level: the level and the weather are uniforms, never in the shader's text)
    expect(keys.size).toBe(1);
    expect([...keys][0]).toContain('spectral-sea');
  });

  it('gives an authored world’s sea the same sea, and keeps a swamp a plain sheet snapped to kilometres', () => {
    const scarif = createWater(new THREE.Scene(), rosterSpecOf('scarif'), { tier: 'low', touch: false });
    expect(scarif.sea).toBeTruthy();
    expect(scarif.mesh.material.customProgramCacheKey()).toContain('spectral-sea');
    expect(scarif.sea.state().g).toBeCloseTo(9.80665, 5);
    scarif.dispose();
    const plain = new THREE.MeshStandardMaterial();
    const swamp = createWater(new THREE.Scene(), { ...rosterSpecOf('scarif'), water: { kind: 'swamp', level: 0 } }, { tier: 'high', touch: false });
    expect(swamp.sea).toBeNull();
    expect(swamp.mesh.material.onBeforeCompile).toBe(plain.onBeforeCompile);
    swamp.place({ x: 1499, z: -1501 }, [0, 0, 0], 3);
    expect([swamp.mesh.position.x, swamp.mesh.position.z]).toEqual([1000, -2000]);
    swamp.dispose();
  });

  it('reaches past the 38 km fog on high and ultra Astra flights', () => {
    const spec = { ...generated[0], astra: { gravity: 10 } };
    for (const [tier, touch, size] of [['high', false, 80000], ['ultra', false, 80000], ['mid', false, 60000], ['high', true, 60000]]) {
      const w = createWater(new THREE.Scene(), spec, { tier, touch });
      expect(w.mesh.geometry.parameters.width).toBe(size);
      expect(w.mesh.geometry.parameters.height).toBe(size);
      w.dispose();
    }
    const scarif = createWater(new THREE.Scene(), rosterSpecOf('scarif'), { tier: 'high', touch: false });
    expect(scarif.mesh.geometry.parameters.width).toBe(60000);
    scarif.dispose();
  });

  it('follows the ship in whole cells of its grid, at its level, whatever the origin', () => {
    for (const tier of ['low', 'high']) {
      const w = createWater(new THREE.Scene(), generated[0], { tier, touch: false });
      const step = OCEAN_LEVELS[tier].cell * SEA_SNAP;
      w.place({ x: 12345.67, z: -891.23, y: 300 }, [12000, 7, -1000], 5);
      const p = w.mesh.position;
      expect(((p.x + 12000) / step) % 1).toBeCloseTo(0, 9);
      expect(((p.z - 1000) / step) % 1).toBeCloseTo(0, 9);
      expect(Math.abs(p.x + 12000 - 12345.67)).toBeLessThanOrEqual(step / 2);
      expect(p.y).toBe(generated[0].water.level - 7);
      w.dispose();
    }
  });

  it('holds its waves to the world as the sheet moves: the anchor is the sheet’s own place, wrapped where every tile is whole', () => {
    const w = createWater(new THREE.Scene(), generated[0], { tier: 'mid', touch: false });
    const u = compile(w.mesh.material).uniforms;
    for (const [x, z] of [[0, 0], [600, -300], [WRAP * 7 + 6, -WRAP * 3 - 12], [-99996, 123456]]) {
      w.place({ x, z, y: 200 }, [0, 0, 0], 9);
      // (a point of the world, read through the sheet: its place on the sheet plus the anchor, a whole wrap apart at most)
      const local = [x - (w.mesh.position.x), -(z - w.mesh.position.z)];
      const world = [u.uAnchor.value.x + local[0] - x, u.uAnchor.value.y + local[1] + z];
      expect((world[0] / WRAP) % 1).toBeCloseTo(0, 6);
      expect((world[1] / WRAP) % 1).toBeCloseTo(0, 6);
      expect(u.uAnchor.value.x).toBeGreaterThanOrEqual(0);
      expect(u.uAnchor.value.x).toBeLessThan(WRAP);
    }
    // (960, 240 and 24 m, the chop's 3-4-5 turn and the far sea's 1.125: all whole at the wrap)
    for (const n of [WRAP / 960, WRAP / 240, (WRAP / 24) * 0.8, (WRAP / 24) * 0.6, ((WRAP * 1.125) / 240) * 0.8, ((WRAP * 1.125) / 240) * 0.6]) expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-9);
    w.dispose();
  });

  it('lands, leaves and lands again with the shore’s shared tile still live', () => {
    const map = waveMap();
    let freed = 0;
    map.addEventListener('dispose', () => freed++);
    for (let visit = 0; visit < 2; visit++) {
      const scene = new THREE.Scene();
      const w = createWater(scene, generated[visit], { tier: 'mid' });
      expect(scene.children).toContain(w.mesh);
      w.dispose();
      expect(scene.children).not.toContain(w.mesh);
      // (the flight scene's own teardown: every material in it freed, its textures left)
      scene.traverse((o) => o.material?.dispose());
    }
    expect(freed).toBe(0);
  });
});
