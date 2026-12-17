import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { charts, raster } from './lib/ship-bake.mjs';
import { SHIPS, bundle, fingerprint, gather, loadScene, unbundle, windLikeNormals } from './ship-light-bake.mjs';

// The owner's Star Destroyer as main had it on 17 December (4661aac76): its nodes, every primitive's index
// and attributes, its instances and its materials and images. The bake adds a second UV set and nothing else.
const OWNER = {
  'public/models/imperial/star-destroyer.glb': '9e4fe333d977c355cb607089259ec5ecc028a239236798f4f52ba2fd1ed3d6e5',
  'public/models/imperial/star-destroyer.lo.glb': '3129f1196d97f7aff16a223aeceb31fbe0ae51363dbc3eebb155d47ded274a15',
};

describe('the ships’ light bake', () => {
  it('passes arrays to Blender and back unchanged', () => {
    const a = new Float32Array([1.5, -2, 3]);
    const b = new Uint32Array([7, 8]);
    const { header, arrays } = unbundle(bundle({ ship: 'x' }, { a, b }));
    expect(header.ship).toBe('x');
    expect(arrays.a).toEqual(a);
    expect(arrays.b).toEqual(b);
  });

  it('winds each triangle the way its normals face', () => {
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    const down = new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1]);
    const { index, turned } = windLikeNormals({ positions, normals: down, index: new Uint32Array([0, 1, 2]) });
    expect(turned).toBe(1);
    expect([...index]).toEqual([0, 2, 1]);
  });

  describe('the Star Destroyer', () => {
    const { files, targets } = SHIPS.destroyer;

    it.each(files)('%s is the owner’s shape, first UVs and materials', async (file) => {
      expect(await fingerprint(readFileSync(file))).toBe(OWNER[file]);
    }, 60000);

    // (skipped until the models carry the UVs: the commit that writes them with `ship-light-bake.mjs uv` turns it on)
    it.skip.each(files)('%s carries the hull’s second UV set, in the square, no chart over another', async (file) => {
      await MeshoptDecoder.ready;
      const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file);
      const uv = doc.getRoot().listNodes().find((n) => n.getName() === targets[0]).getMesh().listPrimitives()[0].getAttribute('TEXCOORD_1');
      expect(uv).toBeTruthy();
      const values = uv.getArray();
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...values)).toBeLessThanOrEqual(1);
      const { target } = gather(await loadScene(file), targets);
      const { of } = charts({ positions: target.positions, index: target.index });
      const stats = { overlap: 0 };
      raster(values, target.index, 1024, (t) => of[t] + 1, stats);
      expect(stats.overlap).toBe(0);
    }, 120000);
  });
});
