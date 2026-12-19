import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { meshOf, signWithHints } from '../light/roomSignature';
import { UV_WIDTH, bakeRoom, built } from './roomLightLoad';

// a small made room: a deck, a row of two ribs drawn as instances, a pipe for the probes, a person the bake left out;
// the deck and the pipe share one material, and the ribs' box is the deck's box (the tour shares geometries too)
function room() {
  const root = new T.Group();
  const steel = new T.MeshStandardMaterial();
  const box = new T.BoxGeometry(1, 1, 1);
  const deck = new T.Mesh(box, steel);
  deck.name = 'deck';
  deck.scale.set(10, 0.2, 10);
  const ribs = new T.InstancedMesh(box, steel, 2);
  ribs.name = 'rib';
  ribs.setMatrixAt(0, new T.Matrix4().makeTranslation(-4, 1.5, 0));
  ribs.setMatrixAt(1, new T.Matrix4().makeTranslation(4, 1.5, 0));
  const person = new T.Mesh(new T.CapsuleGeometry(0.3, 1.2), new T.MeshStandardMaterial());
  person.name = 'crewman';
  const pipe = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 6, 16), steel);
  pipe.name = 'pipe';
  root.add(deck, person, ribs, pipe);
  return { root, box, deck, ribs, person, pipe, steel };
}
// the sheet the bake would write for this room as built (signed as the export signs), the person left out
function sheetOf(root, over = {}) {
  root.updateMatrixWorld(true);
  let first = 0;
  const rows = built(root)
    .filter((m) => m.name !== 'crewman')
    .map(({ mesh, name, vertices, indices, copies }) => {
      const takes = name === 'pipe' ? 'probes' : 'lightmap';
      const row = { name, vertices, indices, copies, ...signWithHints(meshOf(mesh)), takes };
      if (takes === 'lightmap') ((row.first = first), (first += copies * vertices));
      return row;
    });
  return { room: 'hangar', range: 3, sizes: [4096, 2048, 1024], metresPerTexel: 0.02, corners: first, meshes: rows, ...over };
}
// each corner's u is its own number, so a mesh's uv1 can be told from another's
const uvOf = (corners) => Uint16Array.from({ length: 2 * corners }, (_, i) => (i % 2 ? 7 : i / 2)).buffer;
const shaderOf = (m) => {
  const shader = { vertexShader: T.ShaderLib.physical.vertexShader, fragmentShader: T.ShaderLib.physical.fragmentShader, uniforms: {} };
  m.onBeforeCompile(shader);
  return shader;
};

describe('laying a room’s baked light on it', () => {
  it('lays the level’s map on what the bake lit, each copy on its own corners', async () => {
    const { root, box, deck, ribs, person, pipe, steel } = room();
    const sheet = sheetOf(root);
    const asked = [];
    const map = new T.Texture();
    const got = await bakeRoom({
      room: 'hangar',
      folder: 'ship-light/rooms',
      root,
      level: 'mid',
      fetchJson: async (u) => (asked.push(u), sheet),
      fetchBytes: async (u) => (asked.push(u), uvOf(sheet.corners)),
      loadMap: async (u) => (asked.push(u), map),
    });
    expect(asked).toEqual(['/ship-light/rooms/hangar-light.json', '/ship-light/rooms/hangar-uv1.bin', '/ship-light/rooms/hangar-light-2048.webp']);
    expect(got).toMatchObject({ size: 2048, meshes: 2, refused: [] });
    for (const m of [deck, ribs]) {
      expect(m.material).not.toBe(steel); // a copy: the room's own material is shared with the probes' pipe
      expect(m.material.lightMap).toBe(map);
      expect(m.material.lightMapIntensity).toBe(3);
      expect(m.material.userData.bakedLight).toBe('hangar');
      // a geometry of its own over the shared box's arrays: the box itself is not written
      expect(m.geometry).not.toBe(box);
      expect(m.geometry.attributes.position).toBe(box.attributes.position);
    }
    expect(box.attributes.uv1).toBeUndefined();
    expect(map.channel).toBe(1);
    expect(pipe.material).toBe(steel);
    expect(person.material.lightMap).toBeNull();
    // the deck drawn once takes its corners as uv1; each rib reads its own from its first corner on
    const uv1 = deck.geometry.attributes.uv1;
    expect([uv1.count, uv1.normalized, uv1.getX(0) * 65535, uv1.getX(23) * 65535].map(Math.round)).toEqual([24, 1, 0, 23]);
    expect(Array.from(ribs.geometry.attributes.lightMapFirst.array)).toEqual([24, 48]);
    // the light squared back, and the UV set read from the data texture only where a mesh is instanced
    expect(shaderOf(deck.material).fragmentShader).toContain('lightMapTexel.rgb * lightMapTexel.rgb * lightMapIntensity');
    expect(shaderOf(deck.material).vertexShader).not.toContain('lightMapFirst');
    const rib = shaderOf(ribs.material);
    expect(rib.vertexShader).toContain('int( lightMapFirst ) + gl_VertexID');
    expect(rib.uniforms.roomUv.value.image).toMatchObject({ width: UV_WIDTH, height: 1 });
    expect(rib.uniforms.roomUv.value.internalFormat).toBe('RG16UI');
    expect(deck.material.customProgramCacheKey()).not.toBe(ribs.material.customProgramCacheKey());
  });

  it('keeps a mesh changed since the bake on its live light, and lights the rest', async () => {
    const { root, deck, ribs, steel } = room();
    const sheet = sheetOf(root);
    ribs.setMatrixAt(1, new T.Matrix4().makeTranslation(5, 1.5, 0)); // a rib moved since the bake
    const got = await bakeRoom({
      room: 'hangar',
      folder: 'f',
      root,
      level: 'low',
      fetchJson: async () => sheet,
      fetchBytes: async () => uvOf(sheet.corners),
      loadMap: async () => new T.Texture(),
    });
    expect(got).toMatchObject({ meshes: 1, refused: ['rib'] });
    expect(ribs.material).toBe(steel);
    expect(deck.material.userData.bakedLight).toBe('hangar');
  });

  it('does nothing while no sheet is published, or when it or its UV set cannot be read', async () => {
    const { root, deck, steel } = room();
    const sheet = sheetOf(root);
    const bytes = async () => uvOf(sheet.corners);
    const map = async () => new T.Texture();
    const at = { room: 'hangar', folder: 'f', root, level: 'mid' };
    expect(await bakeRoom({ ...at, fetchJson: async () => null })).toBeNull();
    expect(
      await bakeRoom({
        ...at,
        fetchJson: async () => {
          throw new Error('offline');
        },
      }),
    ).toBeNull();
    expect(await bakeRoom({ ...at, fetchJson: async () => sheetOf(root, { room: 'bridge' }), fetchBytes: bytes, loadMap: map })).toBeNull();
    // every lit mesh changed since the bake: none laid, and which they were
    deck.scale.x = 11;
    expect(
      await bakeRoom({ ...at, fetchJson: async () => ({ ...sheet, meshes: sheet.meshes.filter((r) => r.name === 'deck') }), fetchBytes: bytes, loadMap: map }),
    ).toEqual({ size: null, meshes: 0, refused: ['deck'], map: null });
    deck.scale.x = 10;
    expect(await bakeRoom({ ...at, fetchJson: async () => sheet, fetchBytes: bytes, loadMap: async () => null })).toBeNull();
    expect(await bakeRoom({ ...at, fetchJson: async () => sheet, fetchBytes: async () => new ArrayBuffer(8), loadMap: map })).toBeNull();
    expect(deck.material).toBe(steel);
  });

  it('skips outside, noLightmap, shader/reflector, sliding leaf, crew, hidden, empty-instanced and sky-scale meshes', () => {
    const { root, box, steel } = room();
    const shaft = new T.Group();
    shaft.name = 'lift-shaft';
    shaft.add(new T.Mesh(box, steel));
    const holo = new T.Group();
    holo.userData.noLightmap = true;
    holo.add(new T.Mesh(box, steel));
    const leaf = new T.Group();
    leaf.name = 'corridor-hatch-leaf';
    leaf.add(new T.Mesh(box, steel));
    const doorLeaf = new T.Group();
    doorLeaf.name = 'gunnery-hatch-leaf';
    doorLeaf.add(new T.Mesh(box, steel));
    const props = new T.Group();
    props.name = 'force-props';
    props.add(new T.Mesh(box, steel));
    const crew = new T.Group();
    crew.name = 'deck-crew';
    crew.add(new T.Mesh(box, steel));
    const reflector = new T.Mesh(new T.PlaneGeometry(4, 36), new T.ShaderMaterial({ uniforms: { tDiffuse: { value: null } } }));
    const sky = new T.Mesh(new T.PlaneGeometry(40, 16), new T.ShaderMaterial());
    const hidden = new T.Mesh(box, steel);
    hidden.visible = false;
    const emptyInst = new T.InstancedMesh(box, steel, 4);
    emptyInst.count = 0;
    const huge = new T.Mesh(new T.SphereGeometry(500, 8, 8), steel);
    root.add(shaft, holo, leaf, doorLeaf, props, crew, reflector, sky, hidden, emptyInst, huge);
    expect(built(root).map((m) => m.name)).toEqual(['deck', 'crewman', 'rib', 'pipe']);
  });
});
