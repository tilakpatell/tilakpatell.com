import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROCK_SHAPES, createRibbon, createRocks, rockGeometry, shapeGeometry, warmRocks } from './glow';

describe('the rock a broken world throws', () => {
  it('is the house stone, round: its corners shared, 1,280 faces from mid up, 500 on the low tier', () => {
    const mid = rockGeometry('mid');
    expect(mid.index).not.toBeNull();
    expect(mid.index.count / 3).toBe(1280);
    expect(rockGeometry('low').index.count / 3).toBe(500);
    expect(rockGeometry('high')).toBe(mid);
    // (a unit across, near enough: the callers size it by its radius times two)
    mid.computeBoundingSphere();
    expect(mid.boundingSphere.radius).toBeGreaterThan(0.4);
    expect(mid.boundingSphere.radius).toBeLessThan(0.75);
    expect(mid.getAttribute('aGrain')).toBeTruthy();
  });

  it('deals its rocks round the shapes, each its own heat and seed, all hidden till placed', () => {
    const asked = [];
    const rocks = createRocks(12, { tier: 'mid', load: (n) => asked.push(n), now: () => undefined });
    expect(ROCK_SHAPES).toEqual(['chunk', 'shard', 'slab']);
    expect(rocks.parts.map((p) => p.mesh.count)).toEqual([4, 4, 4]);
    expect(rocks.mesh.children).toHaveLength(3);
    const seeds = rocks.parts.flatMap((p) => [...p.mesh.geometry.getAttribute('aSeed').array]);
    expect(new Set(seeds).size).toBe(12);
    const m = new THREE.Matrix4();
    const s = new THREE.Vector3();
    for (const p of rocks.parts)
      for (let i = 0; i < p.mesh.count; i++) {
        p.mesh.getMatrixAt(i, m);
        expect(s.setFromMatrixScale(m).length()).toBe(0);
      }
    // (rock 7 is the second shape's third: 7 mod 3 is 1, 7 over 3 is 2)
    rocks.set(7, new THREE.Matrix4().makeTranslation(1, 2, 3), 0.6);
    rocks.parts[1].mesh.getMatrixAt(2, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).toArray()).toEqual([1, 2, 3]);
    expect(rocks.parts[1].heat.array[2]).toBeCloseTo(0.6);
    // (one star and one colour for every shape: a burst sets them on the one material it's given)
    rocks.material.uniforms.uRock.value.set(1, 0, 0);
    for (const p of rocks.parts) expect(p.material.uniforms.uRock.value.r).toBe(1);
    expect(rocks.material.uniforms.uBump.value).toBeGreaterThan(0);
    // (its own copy of the stone: the shared one keeps no heat)
    expect(rockGeometry('mid').getAttribute('aHeat')).toBeUndefined();
    // (nothing fetched till it's drawn, then each shape asked for once)
    expect(asked).toEqual([]);
    rocks.commit();
    rocks.commit();
    expect(asked).toEqual(['chunk', 'shard', 'slab']);
    rocks.dispose();
  });

  // (the finer relief is the shader's whatever its strength: the low tier had it at 0, leaving it out for nothing;
  // the owner's rule, 2026-12-14: nothing left out at any level)
  it('draws the stone on the low tier, one draw, nothing fetched, with its finer relief', () => {
    const asked = [];
    const rocks = createRocks(5, { tier: 'low', load: (n) => asked.push(n), now: () => undefined });
    expect(rocks.parts).toHaveLength(1);
    expect(rocks.parts[0].mesh.count).toBe(5);
    expect(rocks.material.uniforms.uBump.value).toBeGreaterThan(0);
    rocks.commit();
    expect(asked).toEqual([]);
    expect(rocks.material.defines?.MAPS).toBeUndefined();
    rocks.dispose();
  });

  it('puts a shape’s model in the stone’s place once it’s in, its maps on, and keeps the stone where it failed', () => {
    const geometry = new THREE.BoxGeometry(2, 0.5, 1);
    const map = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1) });
    const got = { chunk: { geometry, material }, shard: null };
    const rocks = createRocks(6, { tier: 'mid', load: () => {}, now: (n) => got[n] });
    const stone = rocks.parts[0].mesh.geometry;
    rocks.commit();
    const [chunk, shard, slab] = rocks.parts;
    // (the model's own geometry, the rocks' heat and seeds carried over)
    expect(chunk.mesh.geometry).not.toBe(stone);
    expect(chunk.mesh.geometry.getAttribute('uv')).toBe(geometry.getAttribute('uv'));
    expect(chunk.mesh.geometry.getAttribute('aHeat')).toBe(chunk.heat);
    expect(chunk.mesh.geometry.getAttribute('aSeed')).toBe(chunk.seed);
    expect(chunk.material.defines).toEqual({ MAPS: 1, NORMAL_MAP: 1 });
    expect(chunk.material.uniforms.uMap.value).toBe(map);
    expect(chunk.material.uniforms.uNormalMap.value).toBe(normalMap);
    expect(chunk.material.uniforms.uNormalScale.value.y).toBe(-1);
    // (a file that failed: the stone for good, never asked again; one still coming: the stone till it's in)
    expect(shard.done).toBe(true);
    expect(shard.mesh.geometry.getAttribute('aGrain')).toBeTruthy();
    expect(shard.material.defines?.MAPS).toBeUndefined();
    expect(slab.done).toBe(false);
    expect(slab.mesh.geometry.getAttribute('aGrain')).toBeTruthy();
    rocks.dispose();
  });

  it('fits a shape to the stone’s bulk, centred, its longest side never past 1.6', () => {
    const fit = (g) => {
      const out = shapeGeometry(g);
      out.computeBoundingBox();
      return { size: out.boundingBox.getSize(new THREE.Vector3()), mid: out.boundingBox.getCenter(new THREE.Vector3()) };
    };
    const block = fit(new THREE.BoxGeometry(1, 0.9, 0.8).translate(3, 0, 0));
    expect(Math.cbrt(block.size.x * block.size.y * block.size.z)).toBeCloseTo(0.85, 5);
    expect(block.mid.length()).toBeCloseTo(0, 5);
    const spike = fit(new THREE.BoxGeometry(1, 0.1, 0.1));
    expect(Math.max(spike.size.x, spike.size.y, spike.size.z)).toBeCloseTo(1.6, 5);
  });

  it('fetches the shapes as it’s warmed, and nothing on the low tier', async () => {
    const asked = [];
    await warmRocks({ tier: 'low', load: (n) => asked.push(n) });
    expect(asked).toEqual([]);
    await warmRocks({ tier: 'mid', load: (n) => asked.push(n) });
    expect(asked).toEqual(ROCK_SHAPES);
  });
});

describe('a ribbon', () => {
  it('lays a strip along its points, turned square to the eye, as wide as asked', () => {
    const ribbon = createRibbon(3, new THREE.MeshBasicMaterial());
    ribbon.set(
      [
        [0, 0, 0],
        [1, 0, 0],
        [2, 0, 0],
      ],
      () => 0.5,
      new THREE.Vector3(1, 0, 10),
    );
    const p = ribbon.mesh.geometry.getAttribute('position').array;
    // (the line runs along x and the eye is up z, so the strip opens along y)
    expect(Math.abs(p[1])).toBeCloseTo(0.5);
    expect(p[4]).toBeCloseTo(-p[1]);
    expect(p[0]).toBeCloseTo(0);
    expect(p[2]).toBeCloseTo(0);
    ribbon.dispose();
  });
});
