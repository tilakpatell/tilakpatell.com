import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createBelt } from './belt';
import { HERO_DEAL, HERO_FAR, HERO_LEVEL, heroFrom, heroMaterial, heroSteps, heroUrl, loadBody, loadHero } from './heroRocks';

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
    expect(HERO_LEVEL.ultra).toBeGreaterThan(HERO_LEVEL.high);
    expect(HERO_LEVEL.high).toBeGreaterThan(HERO_LEVEL.mid);
    expect(HERO_LEVEL.mid).toBeGreaterThan(HERO_LEVEL.low);
    expect(HERO_LEVEL.low).toBeGreaterThan(HERO_FAR);
    for (const id of new Set(HERO_DEAL)) {
      const record = JSON.parse(readFileSync(new URL(`../../../public/models/universe/rocks/${id}.json`, import.meta.url), 'utf8'));
      for (const rung of [...Object.values(HERO_LEVEL), HERO_FAR]) {
        expect(existsSync(new URL(`../../../public${heroUrl(id, rung)}`, import.meta.url)), `${id} ${rung}`).toBe(true);
        expect(record.levels.some((l) => l.file === `${id}-${rung}.glb`), `${id} ${rung}`).toBe(true);
      }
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

  it('loads the level’s rung for the close rocks and the last rung for the far, and the belt deals its rocks by shape', async () => {
    const asked = [];
    const loader = { loadAsync: async (url) => (asked.push(url), level(url)) };
    const hero = await loadHero('test-rock', { detail: 'mid', loader });
    expect(asked.sort()).toEqual([heroUrl('test-rock', HERO_FAR), heroUrl('test-rock', HERO_LEVEL.mid)].sort());
    expect(hero.far.geometry).not.toBe(hero.geometry);
    asked.length = 0;
    await loadHero('test-rock', { detail: 'ultra', loader });
    expect(asked).toContain(heroUrl('test-rock', HERO_LEVEL.ultra));
    const other = await loadHero('other-rock', { detail: 'mid', loader });
    const belt = createBelt({ count: 200 });
    const shapes = belt.group.children;
    const a = { ...hero, material: new THREE.MeshStandardMaterial() };
    const b = { ...other, material: new THREE.MeshStandardMaterial() };
    const farMaterials = [];
    belt.wear([a, b], () => (farMaterials.push(new THREE.MeshStandardMaterial({ vertexColors: true })), farMaterials.at(-1)));
    // one far material a rock, not a shape
    expect(farMaterials).toHaveLength(2);
    shapes.forEach((mesh, shape) => {
      const worn = shape % 2 ? b : a;
      expect(mesh.geometry).toBe(worn.far.geometry);
      expect(mesh.material.normalMap).toBe(worn.far.normalMap);
      expect(mesh.material.vertexColors).toBe(false);
      const close = mesh.children.find((c) => c.name.startsWith('close belt rock'));
      expect(close.geometry).toBe(worn.geometry);
      expect(close.material).toBe(worn.material);
    });
    // the near rocks are as many bodies as the belt has shapes, and each one credited
    expect(new Set(HERO_DEAL).size).toBe(HERO_DEAL.length);
    const credits = JSON.parse(readFileSync(new URL('../../../public/models/universe/rocks/credits.json', import.meta.url), 'utf8'));
    for (const id of HERO_DEAL) expect(credits[id]?.license, id).toBeTruthy();
    belt.dispose();
  });
});

describe('the hero rocks, in two steps', () => {
  it('wears the lowest rung first, then the level’s own: the stand-ins go on a megabyte, not on Ultra’s 25', () => {
    expect(heroSteps('low')).toEqual(['low', null]);
    expect(heroSteps('mid')).toEqual(['low', 'mid']);
    expect(heroSteps('high')).toEqual(['low', 'high']);
    expect(heroSteps('ultra')).toEqual(['low', 'ultra']);
    expect(heroSteps('nonsense')).toEqual(['low', 'high']);
    // (the first step's files, the four bodies' lowest and far rungs, are small)
    const bytes = (rung) => [...new Set(HERO_DEAL)].reduce((n, id) => n + statSync(new URL(`../../../public${heroUrl(id, rung)}`, import.meta.url)).size, 0);
    expect(bytes(HERO_LEVEL.low) + bytes(HERO_FAR)).toBeLessThan(1.5e6);
  });

  it('wears the level’s rung over the first, close batches only, the far ones kept', async () => {
    const loader = { loadAsync: async (url) => level(url) };
    const low = await loadHero('step-rock', { detail: 'low', loader });
    const high = await loadHero('step-rock', { detail: 'high', far: false, loader });
    const belt = createBelt({ count: 200 });
    const far = () => new THREE.MeshStandardMaterial({ vertexColors: true });
    belt.wear([{ ...low, material: new THREE.MeshStandardMaterial() }], far);
    const farGeometry = belt.group.children[0].geometry;
    belt.wear([{ ...high, material: new THREE.MeshStandardMaterial() }], null);
    for (const mesh of belt.group.children) {
      expect(mesh.geometry).toBe(farGeometry);
      expect(mesh.children.find((c) => c.name.startsWith('close belt rock')).geometry).toBe(high.geometry);
    }
    belt.dispose();
  });
});

describe('a big body’s model', () => {
  it('takes the level’s rung, or the next one down where its ladder stops short', async () => {
    const asked = [];
    // (a body baked from 45,056 triangles: no 150,000 rung)
    const loader = { loadAsync: async (url) => (asked.push(url), url.endsWith(`-${HERO_LEVEL.ultra}.glb`) ? Promise.reject(new Error('404')) : level(url)) };
    const ultra = await loadBody('short-body', { detail: 'ultra', loader });
    expect(ultra.rung).toBe(HERO_LEVEL.high);
    expect(asked.slice(0, 2)).toEqual([heroUrl('short-body', HERO_LEVEL.ultra), heroUrl('short-body', HERO_LEVEL.high)]);
    // (a big body never takes the far rocks' coarse rungs: 30,000 on Low)
    const low = await loadBody('short-body', { detail: 'low', loader });
    expect(low.rung).toBe(HERO_LEVEL.high);
    const none = await loadBody('no-body', { detail: 'mid', loader: { loadAsync: async () => Promise.reject(new Error('404')) } });
    expect(none).toBe(null);
  });

  it('has the bodies the belt draws from models baked and credited', async () => {
    const { BODY_MODELS } = await import('./mainBeltDraw');
    const credits = JSON.parse(readFileSync(new URL('../../../public/models/universe/rocks/credits.json', import.meta.url), 'utf8'));
    for (const id of BODY_MODELS) {
      const record = JSON.parse(readFileSync(new URL(`../../../public/models/universe/rocks/${id}.json`, import.meta.url), 'utf8'));
      // (Ceres and Vesta from Dawn, NASA science data; Pallas a CC BY mesh)
      expect(record.source.licence, id).toMatch(/^(CC0-1\.0|CC-BY-4\.0)/);
      expect(credits[id]?.authors?.length, id).toBeGreaterThan(0);
      for (const l of record.levels) expect(existsSync(new URL(`../../../public/models/universe/rocks/${l.file}`, import.meta.url)), l.file).toBe(true);
      // (the rung a big body takes on Low there: 30,000)
      expect(record.levels.some((l) => l.target === HERO_LEVEL.high), id).toBe(true);
    }
  });
});

describe('a hero rock’s light', () => {
  it('takes no environment fill, the belt’s or a storm’s: an airless rock lit by its sun alone', () => {
    const hero = { normalMap: new THREE.Texture(), aoMap: new THREE.Texture() };
    expect(heroMaterial(hero).envMapIntensity).toBe(0);
    const storm = heroMaterial(hero, { color: '#6f6a62', still: true });
    expect(storm.envMapIntensity).toBe(0);
    expect(storm.normalMap).toBe(hero.normalMap);
  });
});
