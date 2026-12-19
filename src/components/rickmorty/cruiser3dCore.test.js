import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildCruiserWith, finishCruiserExterior } from './cruiser3dCore';

// a cast that keeps a list of what it owns, as meshyCastCore's does: each
// figure made adds what's its alone (a line, a clone's shirt), and its
// release() takes that off again
const fakeCast = () => {
  const owned = [];
  const cast = {
    owned,
    skeletons: [],
    made: 0,
    load: async () => {},
    prop: () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.7, 2.7), new THREE.MeshBasicMaterial()));
      return g;
    },
    make: (kind) => {
      cast.made += 1;
      const mine = [{ kind, line: true }];
      owned.push(...mine);
      const group = new THREE.Group();
      // (skinned, as Rick and Morty are: a skeleton with a bone texture of its own)
      // (its every vertex on the one bone, as a skinned body's are: the seat's
      // fit poses him through his skeleton a moment after he's made)
      const bone = new THREE.Bone();
      const body = new THREE.BoxGeometry();
      const n = body.attributes.position.count;
      body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
      body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)), 4));
      const skin = new THREE.SkinnedMesh(body, new THREE.MeshBasicMaterial());
      skin.add(bone);
      skin.bind(new THREE.Skeleton([bone]));
      skin.skeleton.computeBoneTexture();
      group.add(skin);
      cast.skeletons.push(skin.skeleton);
      return {
        group,
        height: 1.7,
        base: null,
        update() {},
        release() {
          for (const m of mine) owned.splice(owned.indexOf(m), 1);
          mine.length = 0;
        },
      };
    },
    dispose() {},
  };
  return cast;
};

const pen = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, set fillStyle(v) {} };
let had;
beforeEach(() => {
  had = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
});
afterEach(() => {
  globalThis.document = had;
});

const paintWith = (cast) => ({
  createMeshyCast: () => cast,
  inkHull: () => ({ dispose() {} }),
  glassDome: () => 1,
  dress: () => () => {},
});
const LOOKS = { rick: { body: 'rick' }, morty: { body: 'morty' } };

it('keeps the baked hull maps and releases the cruiser’s own finish', () => {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  const body = new THREE.MeshStandardMaterial({ metalness: 0.8, map: new THREE.Texture(), normalMap: new THREE.Texture() });
  const skin = new THREE.Mesh(geometry, body);
  const glass = new THREE.Mesh(geometry, body);
  const coil = new THREE.Mesh(geometry, body);
  skin.name = 'Hull_Plate';
  glass.name = 'Bubble';
  coil.name = 'Pod_Drive_coil';
  group.add(skin, glass, coil);

  const off = finishCruiserExterior(group);
  expect(skin.material.map).toBe(body.map);
  expect(skin.material.normalMap).toBe(body.normalMap);
  expect(skin.material.roughnessMap.name).toBe('grain-metal-rough');
  expect(body.roughnessMap).toBeNull();
  expect(glass.material).toMatchObject({ isMeshPhysicalMaterial: true, transparent: true, depthWrite: false });
  expect(coil.material.emissive.getHex()).toBe(0x68ff9a);
  let disposed = 0;
  skin.material.roughnessMap.addEventListener('dispose', () => disposed++);
  body.normalMap.addEventListener('dispose', () => disposed += 100);
  off();
  expect(group.children.every((mesh) => mesh.material === body)).toBe(true);
  expect(disposed).toBe(1);
});

describe('the cruiser’s cast, kept for the page’s life', () => {
  it('is a cast of its own, freed with it, for a cruiser not made to keep (the C-137 page’s own canvas)', async () => {
    let casts = 0;
    let freed = 0;
    const make = () => {
      casts += 1;
      return { ...fakeCast(), dispose: () => (freed += 1) };
    };
    const build = buildCruiserWith({ ...paintWith(null), createMeshyCast: make });
    (await build({ looks: LOOKS })).dispose();
    (await build({ looks: LOOKS })).dispose();
    expect([casts, freed]).toEqual([2, 2]);
  });

  it('is made once for every cruiser built with one paint', async () => {
    const cast = fakeCast();
    let casts = 0;
    const paint = { ...paintWith(cast), createMeshyCast: () => (casts++, cast) };
    const build = buildCruiserWith(paint);
    (await build({ looks: LOOKS, keep: true })).dispose();
    (await build({ looks: LOOKS, keep: true })).dispose();
    expect(casts).toBe(1);
  });

  it('is left as it was found by a cruiser built and disposed: its crew’s own things freed', async () => {
    const cast = fakeCast();
    const build = buildCruiserWith(paintWith(cast));
    const c = await build({ looks: LOOKS, keep: true });
    expect(cast.made).toBe(2);
    expect(cast.owned).toHaveLength(2);
    c.dispose();
    expect(cast.owned).toHaveLength(0);
  });

  it('frees its crew’s skeletons (their bone textures) when it goes, and a crew member’s when a new look takes his place', async () => {
    const cast = fakeCast();
    const build = buildCruiserWith(paintWith(cast));
    const c = await build({ looks: LOOKS, keep: true });
    const freed = new Set();
    const watch = () => cast.skeletons.forEach((k) => k.boneTexture?.addEventListener('dispose', () => freed.add(k)));
    watch();
    await c.setLooks({ ...LOOKS, morty: { body: 'morty', hat: 'cap' } });
    expect(freed.size).toBe(1);
    watch();
    c.dispose();
    expect(freed.size).toBe(3);
  });

  it('frees the crew member a new look takes the place of', async () => {
    const cast = fakeCast();
    const build = buildCruiserWith(paintWith(cast));
    const c = await build({ looks: LOOKS, keep: true });
    await c.setLooks({ ...LOOKS, morty: { body: 'morty', hat: 'cap' } });
    expect(cast.made).toBe(3);
    expect(cast.owned).toHaveLength(2);
    c.dispose();
    expect(cast.owned).toHaveLength(0);
  });
});
