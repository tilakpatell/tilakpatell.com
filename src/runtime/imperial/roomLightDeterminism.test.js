import * as T from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { meshOf, signWithHints } from '../../lib/light/roomSignature';
import { bakeRoom, built } from '../../lib/three/roomLightLoad';
import { slide } from './deckDoor';
import { createCar } from './liftCar';

// Mock external GLB loaders so the real room builders run offline with full deterministic geometry.
vi.mock('./bow', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createBow: async () => {
      const root = new T.Group();
      root.name = 'Imperial hull outside';
      root.userData.outside = true;
      root.add(new T.Mesh(new T.BoxGeometry(10, 10, 10), new T.MeshStandardMaterial()));
      const space = new T.Group();
      space.name = 'outside-space';
      space.userData.outside = true;
      return { root, space, triangles: 12, dispose() {} };
    },
    outside() {},
  };
});

vi.mock('./deckCrew', () => ({
  createCrew: async (scene) => {
    const root = new T.Group();
    root.name = 'deck-crew';
    root.userData.noLightmap = true;
    root.add(new T.Mesh(new T.BoxGeometry(0.5, 1.8, 0.5), new T.MeshStandardMaterial()));
    scene.add(root);
    return { root, figures: [], missing: [], update() {}, dispose() {} };
  },
}));

vi.mock('./deckFittings', () => ({
  loadFittings: async () => ({
    has: () => false,
    count: () => 0,
    put() {},
    build: () => [],
    dispose() {},
  }),
}));

vi.mock('./fighters', () => ({
  fighters: async (scene) => {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(2, 2, 2), new T.MeshStandardMaterial(), 8);
    mesh.name = 'hangar-fighter';
    for (let i = 0; i < 8; i++) mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(i * 4, 2, 0));
    scene.add(mesh);
    return { berths: [], fleet: [mesh], dispose() {} };
  },
}));

// Stub minimal 2D canvas so room stencils, decals and displays paint under node/jsdom.
const stubCtx = () =>
  new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => ({ addColorStop() {} });
        if (prop === 'measureText') return () => ({ width: 20 });
        return () => {};
      },
      set() {
        return true;
      },
    },
  );

const realDocument = globalThis.document;
beforeAll(() => {
  globalThis.document = {
    createElement: (tag) =>
      tag === 'canvas'
        ? { width: 256, height: 256, getContext: stubCtx, style: {} }
        : { style: {} },
  };
});

afterAll(() => {
  globalThis.document = realDocument;
});

const tex = () => {
  const t = new T.DataTexture(new Uint8Array(16).fill(128), 2, 2);
  t.needsUpdate = true;
  return t;
};

const renderer = {
  localClippingEnabled: false,
  capabilities: { getMaxAnisotropy: () => 4 },
};

async function buildRoom(name) {
  if (name === 'bridge') return (await import('./bridge')).bridge(tex, { renderer });
  if (name === 'corridor') return (await import('./corridor')).corridor(tex);
  if (name === 'gunnery') return (await import('./gunnery')).gunnery(tex, { renderer });
  if (name === 'control') return (await import('./control')).control(tex, { renderer });
  if (name === 'lift') return (await import('./lift')).lift(tex, { car: createCar(), ride() {} });
  throw new Error(`unknown room ${name}`);
}

function exportSheet(id, room) {
  const leaves = Object.values(room.doors ?? {}).flatMap((d) => d.leaves?.map((l) => l.group) ?? []);
  const exclude = new Set([room.bow?.root, room.bow?.space, ...leaves].filter(Boolean));
  const rows = built(room.scene, { exclude });
  let first = 0;
  const meshes = rows.map(({ mesh, name, vertices, indices, copies }) => {
    const row = { name, vertices, indices, copies, ...signWithHints(meshOf(mesh)), takes: 'lightmap', first };
    first += copies * vertices;
    return row;
  });
  return { room: id, range: 1, sizes: [1024], metresPerTexel: 0.02, corners: first, meshes };
}

describe('Star Destroyer walked rooms produce deterministic, zero-refusal lightmap signatures', () => {
  it.each(['bridge', 'corridor', 'gunnery', 'control', 'lift'])(
    '%s lights 100% of exported meshes across repeated builds, animated frames and open doors',
    async (id) => {
      const first = await buildRoom(id);
      const sheet = exportSheet(id, first);
      expect(sheet.meshes.length).toBeGreaterThan(0);

      // Build a fresh copy of the room, advance frames and slide every doorway leaf.
      const second = await buildRoom(id);
      second.update?.(0.5);
      second.update?.(0.75);
      for (const door of Object.values(second.doors ?? {})) slide(door.leaves, 0.85);
      // Also mount a dynamic noLightmap subtree (as the bridge tactical hologram or Force props do).
      const dyn = new T.Group();
      dyn.userData.noLightmap = true;
      dyn.add(new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial()));
      second.scene.add(dyn);

      const got = await bakeRoom({
        room: id,
        folder: 'ship-light/rooms',
        root: second.scene,
        level: 'high',
        fetchJson: async () => sheet,
        fetchBytes: async () => new ArrayBuffer(4 * sheet.corners),
        loadMap: async () => new T.Texture(),
      });

      expect(got).not.toBeNull();
      expect(got.refused).toEqual([]);
      expect(got.meshes).toBe(sheet.meshes.length);

      first.dispose?.();
      second.dispose?.();
    },
  );
});
