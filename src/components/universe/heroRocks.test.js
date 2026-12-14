import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createBelt } from './belt';
import { HERO_FAR, HERO_LEVEL, heroFrom, heroUrl, loadHero } from './heroRocks';

// a level as the loader hands it over: whole numbers scaled by their node, tangents and uvs with them
function level(triangles) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Int16Array([0, 0, 0, 1000, 0, 0, 0, 1000, 0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('tangent', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1]), 4));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2));
  const normalMap = new THREE.Texture();
  const aoMap = new THREE.Texture();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ normalMap, aoMap }));
  mesh.scale.setScalar(0.001);
  mesh.name = String(triangles);
  const scene = new THREE.Group();
  scene.add(mesh);
  return { scene, normalMap, aoMap };
}

describe('the hero rocks', () => {
  it('is one rock on every level: a lower rung of the same ladder for a weaker chip, and files that are there', () => {
    expect(HERO_LEVEL.high).toBeGreaterThan(HERO_LEVEL.mid);
    expect(HERO_LEVEL.mid).toBeGreaterThan(HERO_LEVEL.low);
    expect(HERO_LEVEL.low).toBeGreaterThan(HERO_FAR);
    const record = JSON.parse(readFileSync(new URL('../../../public/models/universe/rocks/bennu.json', import.meta.url), 'utf8'));
    for (const rung of [...Object.values(HERO_LEVEL), HERO_FAR]) {
      expect(existsSync(new URL(`../../../public${heroUrl('bennu', rung)}`, import.meta.url)), String(rung)).toBe(true);
      expect(record.levels.some((l) => l.file === `bennu-${rung}.glb`), String(rung)).toBe(true);
    }
  });

  it('takes a level in floats with its node’s size baked in, and its baked maps', () => {
    const gltf = level(30000);
    const hero = heroFrom(gltf);
    expect(hero.geometry.attributes.position.array).toBeInstanceOf(Float32Array);
    expect(hero.geometry.attributes.position.getX(1)).toBeCloseTo(1, 6);
    expect(hero.geometry.attributes.tangent.count).toBe(3);
    expect(hero.normalMap).toBe(gltf.normalMap);
    expect(hero.aoMap).toBe(gltf.aoMap);
    expect(heroFrom(null)).toBe(null);
  });

  it('loads the tier’s rung for the close rocks and the last rung for the far, and the belt wears both', async () => {
    const asked = [];
    const loader = { loadAsync: async (url) => (asked.push(url), level(url)) };
    const hero = await loadHero('test-rock', { tier: 'mid', loader });
    expect(asked.sort()).toEqual([heroUrl('test-rock', HERO_FAR), heroUrl('test-rock', HERO_LEVEL.mid)].sort());
    expect(hero.far.geometry).not.toBe(hero.geometry);
    const belt = createBelt({ count: 200 });
    const shapes = belt.group.children;
    const closeMat = new THREE.MeshStandardMaterial();
    belt.wear(hero.geometry, closeMat, hero.far);
    for (const mesh of shapes) {
      expect(mesh.geometry).toBe(hero.far.geometry);
      expect(mesh.material.normalMap).toBe(hero.far.normalMap);
      expect(mesh.material.vertexColors).toBe(false);
      const close = mesh.children.find((c) => c.name.startsWith('close belt rock'));
      expect(close.geometry).toBe(hero.geometry);
      expect(close.material).toBe(closeMat);
    }
    belt.dispose();
  });
});
