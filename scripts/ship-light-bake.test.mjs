import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { charts, raster } from './lib/ship-bake.mjs';
import { SHIPS, bundle, fingerprint, gather, loadScene, unbundle, windLikeNormals } from './ship-light-bake.mjs';

// The owner's Star Destroyer as main had it on 17 December (4661aac76): its nodes, every primitive's index
// and attributes, its instances and its materials and images. The bake adds a second UV set and nothing else.
// (18 December, #3475: the ILM repaint changed the hull's maps (paint, relief, ORM, ion core and vanes, the
// galleries' ORM) and the two window colours, and nothing of the shape: every node, index, attribute and instance
// is the 17 December file's, so destroyerAO.bin and the bake still fit. These are its maps and materials.)
const OWNER = {
  'public/models/imperial/star-destroyer.glb': '6d696a762b6b1fb924f662ff71cbb9cbf617236955454482d0d0906cc2407df8',
  'public/models/imperial/star-destroyer.lo.glb': '5cbc86efdf8affda276333c6ce64564e2929cf4310c38f0f18121794594cb6aa',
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
