import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CLUMP, DRIFT, FOAM_FROM, TEAR, TILE, createWater, waveScale } from './water';
import { waveMap } from './waveMap';
import { planetSpecOf } from '../../../lib/land/flight/planetSpec';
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

  it('gives a generated sea waves by its chop, whitecaps past FOAM_FROM, and one program for every foaming sea', () => {
    const scene = new THREE.Scene();
    const seas = generated.map((spec) => [spec, createWater(scene, spec, { tier: 'mid' })]);
    expect(seas.some(([s]) => s.water.chop > FOAM_FROM)).toBe(true);
    expect(seas.some(([s]) => s.water.chop <= FOAM_FROM)).toBe(true);
    const keys = new Set();
    for (const [spec, w] of seas) {
      const m = w.mesh.material;
      expect(m.normalMap).toBe(waveMap());
      expect(m.normalScale.x).toBeCloseTo(waveScale(spec.water.chop));
      const foams = spec.water.chop > FOAM_FROM;
      expect(Boolean(m.customProgramCacheKey && m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey), spec.id).toBe(foams);
      if (foams) keys.add(m.customProgramCacheKey());
      w.dispose();
    }
    // (two seas of different chop, one program: the chop a uniform, never in the shader's text)
    expect([...keys]).toEqual(['flight-water-foam']);
    expect(waveMap().repeat.x * TILE).toBe(60000);
    expect(1000 % TILE).toBe(0);
  });

  it('keeps the fifty’s water and the low tier free of waves: no normal map, no foam, the same program', () => {
    const plain = new THREE.MeshStandardMaterial();
    for (const spec of [rosterSpecOf('scarif'), { ...generated[0], water: { ...generated[0].water, chop: 0.9 } }]) {
      const scene = new THREE.Scene();
      const w = createWater(scene, spec, { tier: spec.id === 'scarif' ? 'high' : 'low' });
      const m = w.mesh.material;
      expect(m.normalMap, spec.id).toBeNull();
      expect(m.onBeforeCompile, spec.id).toBe(plain.onBeforeCompile);
      expect(m.customProgramCacheKey(), spec.id).toBe(plain.customProgramCacheKey());
      w.dispose();
    }
  });

  it('reaches past the 38 km fog on high and ultra Astra flights, keeping a 40 m wave tile', () => {
    const spec = { ...generated[0], astra: { gravity: 10 } };
    for (const [tier, touch, size] of [['high', false, 80000], ['ultra', false, 80000], ['mid', false, 60000], ['high', true, 60000]]) {
      const w = createWater(new THREE.Scene(), spec, { tier, touch });
      const { geometry, material } = w.mesh;
      expect(geometry.parameters.width).toBe(size);
      expect(geometry.parameters.height).toBe(size);
      if (!touch) expect(material.normalMap.repeat.x * TILE).toBe(size);
      w.dispose();
    }
    const scarif = createWater(new THREE.Scene(), rosterSpecOf('scarif'), { tier: 'high', touch: false });
    expect(scarif.mesh.geometry.parameters.width).toBe(60000);
    scarif.dispose();
  });

  it('drifts the swell by the scene’s time alone, wrapped', () => {
    const scene = new THREE.Scene();
    const w = createWater(scene, generated[0], { tier: 'mid' });
    w.place({ x: 0, z: 0 }, [0, 0, 0], 0);
    const a = waveMap().offset.clone();
    w.place({ x: 999_999, z: -888_888 }, [0, 0, 0], 0);
    expect(waveMap().offset.equals(a)).toBe(true);
    w.place({ x: 0, z: 0 }, [0, 0, 0], 1e7);
    expect(waveMap().offset.x).toBeGreaterThanOrEqual(0);
    expect(waveMap().offset.x).toBeLessThan(25);
    w.dispose();
  });

  it('never moves the whitecaps’ readings at the sheet’s snap or the drift’s wrap: whole tiles each', () => {
    // (the larger and finer readings, turned by their 3-4-5 rotations, as the shader reads them)
    const turned = ([u, v], k, [a, b, c, d]) => [(a * u + c * v) * k, (b * u + d * v) * k];
    const whole = (x) => Math.abs(x - Math.round(x)) < 1e-9;
    // the snap moves the sheet's uv 25 tiles either way; the drift wraps at 25
    for (const jump of [[25, 0], [0, 25], [-25, 25]]) {
      for (const [k, m] of [[CLUMP, [0.8, -0.6, 0.6, 0.8]], [TEAR, [0.6, 0.8, -0.8, 0.6]]]) {
        const moved = turned(jump, k, m);
        expect(moved.every(whole), `${k} ${jump}`).toBe(true);
      }
    }
    const scene = new THREE.Scene();
    const w = createWater(scene, generated[0], { tier: 'mid' });
    // (just before and after the drift's wrap: the offset steps back 25 whole tiles, no less)
    const wrapAt = 25 / DRIFT[0];
    w.place({ x: 0, z: 0 }, [0, 0, 0], wrapAt - 1e-3);
    const before = waveMap().offset.x;
    w.place({ x: 0, z: 0 }, [0, 0, 0], wrapAt + 1e-3);
    expect(before - waveMap().offset.x).toBeCloseTo(25 - 2e-3 * DRIFT[0], 6);
    w.dispose();
  });

  it('lands, leaves and lands again on a sea with its waves still live', () => {
    const map = waveMap();
    let freed = 0;
    map.addEventListener('dispose', () => freed++);
    for (let visit = 0; visit < 2; visit++) {
      const scene = new THREE.Scene();
      const w = createWater(scene, generated[visit], { tier: 'mid' });
      expect(w.mesh.material.normalMap).toBe(map);
      w.dispose();
      // (the flight scene's own teardown: every material in it freed, its textures left)
      scene.traverse((o) => o.material?.dispose());
    }
    expect(freed).toBe(0);
  });

  it('leaves a touch screen’s sea without waves: a tablet’s frame measured past the plan’s 5 %', () => {
    const spec = { ...generated[0], water: { ...generated[0].water, chop: 0.9 } };
    const scene = new THREE.Scene();
    const w = createWater(scene, spec, { tier: 'mid', touch: true });
    expect(w.mesh.material.normalMap).toBeNull();
    expect(w.mesh.material.customProgramCacheKey()).toBe(new THREE.MeshStandardMaterial().customProgramCacheKey());
    w.dispose();
    const on = createWater(scene, spec, { tier: 'mid', touch: false });
    expect(on.mesh.material.normalMap).toBe(waveMap());
    on.dispose();
  });
});

