import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { bakeRoom, built } from './roomLightLoad';

// a small made room: a deck, a row of two ribs drawn as instances, a pipe for the probes, a person the bake left out
function room() {
  const root = new T.Group();
  const withUv1 = (g) => (g.setAttribute('uv1', g.attributes.uv.clone()), g);
  const steel = new T.MeshStandardMaterial();
  const deck = new T.Mesh(withUv1(new T.BoxGeometry(10, 0.2, 10)), steel);
  deck.name = 'deck';
  const ribs = new T.InstancedMesh(withUv1(new T.BoxGeometry(0.3, 3, 0.3)), steel, 2);
  ribs.name = 'rib';
  ribs.setMatrixAt(0, new T.Matrix4().makeTranslation(-4, 1.5, 0));
  ribs.setMatrixAt(1, new T.Matrix4().makeTranslation(4, 1.5, 0));
  const person = new T.Mesh(new T.CapsuleGeometry(0.3, 1.2), new T.MeshStandardMaterial());
  person.name = 'crewman';
  const pipe = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 6, 16), steel);
  pipe.name = 'pipe';
  root.add(deck, person, ribs, pipe);
  return { root, deck, ribs, person, pipe, steel };
}
// the sheet the bake would write for this room as built, the person left out
function sheetOf(root, over = {}) {
  const rows = built(root).filter((m) => m.name !== 'crewman').map(({ name, vertices, signature }) => ({ name, vertices, signature, takes: name === 'pipe' ? 'probes' : 'lightmap' }));
  rows[1].st = [[0.5, 1, 0, 0], [0.5, 1, 0.5, 0]];
  return { room: 'hangar', range: 3, sizes: [4096, 2048, 1024], metresPerTexel: 0.02, meshes: rows, ...over };
}
const shaderOf = (m) => {
  const shader = { vertexShader: T.ShaderLib.physical.vertexShader, fragmentShader: T.ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(shader);
  return shader;
};

describe('laying a room’s baked light on it', () => {
  it('lays the level’s map on what the bake lit, each instanced copy in its own place', async () => {
    const { root, deck, ribs, person, pipe, steel } = room();
    const asked = [];
    const map = new T.Texture();
    const got = await bakeRoom({
      room: 'hangar', folder: 'ship-light/rooms', root, level: 'mid',
      fetchJson: async (u) => (asked.push(u), sheetOf(root)),
      loadMap: async (u) => (asked.push(u), map),
    });
    expect(asked).toEqual(['/ship-light/rooms/hangar-light.json', '/ship-light/rooms/hangar-light-2048.webp']);
    expect(got).toMatchObject({ size: 2048, meshes: 2 });
    for (const m of [deck, ribs]) {
      expect(m.material).not.toBe(steel); // a copy: the room's own material is shared with the probes' pipe
      expect(m.material.lightMap).toBe(map);
      expect(m.material.lightMapIntensity).toBe(3);
      expect(m.material.userData.bakedLight).toBe('hangar');
    }
    expect(map.channel).toBe(1);
    expect(pipe.material).toBe(steel);
    expect(person.material.lightMap).toBeNull();
    expect(Array.from(ribs.geometry.attributes.lightMapST.array)).toEqual([0.5, 1, 0, 0, 0.5, 1, 0.5, 0]);
    // the light squared back, and the copies' rectangles read only where a mesh is instanced
    expect(shaderOf(deck.material).fragmentShader).toContain('lightMapTexel.rgb * lightMapTexel.rgb * lightMapIntensity');
    expect(shaderOf(deck.material).vertexShader).not.toContain('lightMapST');
    expect(shaderOf(ribs.material).vertexShader).toContain('vLightMapUv * lightMapST.xy + lightMapST.zw');
    expect(deck.material.customProgramCacheKey()).not.toBe(ribs.material.customProgramCacheKey());
  });

  it('refuses a bake of the room as it was, and draws on as before', async () => {
    const { root, deck, ribs, steel } = room();
    const sheet = sheetOf(root);
    ribs.setMatrixAt(1, new T.Matrix4().makeTranslation(5, 1.5, 0)); // a rib moved since the bake
    let loaded = false;
    const got = await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'low', fetchJson: async () => sheet, loadMap: async () => ((loaded = true), new T.Texture()) });
    expect(got).toBeNull();
    expect(loaded).toBe(false);
    expect(deck.material).toBe(steel);
  });

  it('does nothing while no sheet is published, or when it cannot be read', async () => {
    const { root, deck, steel } = room();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => null })).toBeNull();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => { throw new Error('offline'); } })).toBeNull();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => sheetOf(root, { room: 'bridge' }) })).toBeNull();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => sheetOf(root), loadMap: async () => null })).toBeNull();
    expect(deck.material).toBe(steel);
  });
});
