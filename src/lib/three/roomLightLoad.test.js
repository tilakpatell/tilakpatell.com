import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { bakeRoom, signatureOfRoom, stillMeshes } from './roomLightLoad';

// a small made room: a deck and a wall with second UVs, a door leaf that moves, a crate with no second UVs
function room() {
  const root = new T.Group();
  const lit = (name, w, h, d, x = 0) => {
    const g = new T.BoxGeometry(w, h, d);
    g.setAttribute('uv1', g.attributes.uv.clone());
    const m = new T.Mesh(g, new T.MeshStandardMaterial());
    m.name = name;
    m.position.x = x;
    root.add(m);
    return m;
  };
  const deck = lit('deck', 10, 0.2, 10), wall = lit('wall', 0.3, 3, 10, 5);
  const leaf = lit('leaf', 1, 2.1, 0.1, -5);
  leaf.userData.moves = true;
  root.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()));
  return { root, deck, wall, leaf };
}
const sheetFor = (root, over = {}) => ({ version: 1, room: 'hangar', signature: signatureOfRoom(root), sizes: [4096, 2048, 1024], uv: 1, range: 3, ...over });

describe('laying a room’s baked light on it', () => {
  it('takes only the still meshes with a second UV set', () => {
    const { root, deck, wall } = room();
    expect(stillMeshes(root)).toEqual([deck, wall]);
  });

  it('lays the level’s map on the still surfaces when the bake is this room’s', async () => {
    const { root, deck, wall, leaf } = room();
    const asked = [];
    const map = new T.Texture();
    const got = await bakeRoom({
      room: 'hangar', folder: 'ship-light/rooms', root, level: 'ultra',
      fetchJson: async (u) => (asked.push(u), sheetFor(root)),
      loadMap: async (u) => (asked.push(u), map),
    });
    expect(asked).toEqual(['/ship-light/rooms/hangar/hangar-lightmap.json', '/ship-light/rooms/hangar/hangar-lightmap-4096.webp']);
    expect(got).toMatchObject({ size: 4096, meshes: 2 });
    for (const m of [deck, wall]) {
      expect(m.material.lightMap).toBe(map);
      expect(m.material.lightMapIntensity).toBe(3);
      expect(m.material.userData.bakedLight).toBe('hangar');
    }
    expect(leaf.material.lightMap).toBeNull();
    expect(map.channel).toBe(1);
  });

  it('refuses a bake of the room as it was, and draws on as before', async () => {
    const { root, deck } = room();
    const sheet = sheetFor(root);
    deck.scale.x = 1.2; // the deck changed since the bake
    let loaded = false;
    const got = await bakeRoom({ room: 'hangar', folder: 'ship-light/rooms', root, level: 'low', fetchJson: async () => sheet, loadMap: async () => ((loaded = true), new T.Texture()) });
    expect(got).toBeNull();
    expect(loaded).toBe(false);
    expect(deck.material.lightMap).toBeNull();
  });

  it('does nothing while no sheet is published, or when it cannot be read', async () => {
    const { root, deck } = room();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => null })).toBeNull();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => { throw new Error('offline'); } })).toBeNull();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => sheetFor(root, { room: 'bridge' }) })).toBeNull();
    expect(await bakeRoom({ room: 'hangar', folder: 'f', root, level: 'mid', fetchJson: async () => sheetFor(root), loadMap: async () => null })).toBeNull();
    expect(deck.material.lightMap).toBeNull();
  });
});
