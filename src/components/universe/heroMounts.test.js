import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { blackbody } from '../../lib/flight/engineKinds';
import { exhaustOf, linearOf } from '../../lib/flight/exhaustSpec';
import { facesIn } from '../../lib/three/nozzleFaces';
import { HERO_NOZZLES } from './shipModelsCore';

// The X-wing you fly, as its own file has it: each of its four nozzles must hold the file's engine layer (the
// inside of each can), all of it, and the glow card the file lays across each mouth must lie in that same opening,
// so the bank lights the one and the mount puts the other out.
async function read(file) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(new URL(`../../../public${file}`, import.meta.url).pathname);
  const prims = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION');
      const positions = new Float32Array(P.getCount() * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < P.getCount(); i++) positions.set(P.getElement(i, v), i * 3);
      prims.push({ material: prim.getMaterial()?.getName() ?? '', positions, index: prim.getIndices()?.getArray() ?? null, matrix: node.getWorldMatrix() });
    }
  }
  return prims;
}

describe('the X-wing’s nozzles on its own file', () => {
  for (const file of ['/models/galaxy/hero/xwing.glb', '/models/galaxy/hero/xwing.lo.glb'])
    it(`holds the engine layer of ${file} in its four nozzles, the mouth’s card across each`, async () => {
      const nozzles = HERO_NOZZLES.xwing;
      expect(nozzles).toHaveLength(4);
      const prims = await read(file);
      const layer = prims.filter((p) => p.material === 'xwingEngineGlow');
      const card = prims.filter((p) => p.material === 'xwingEngineGlowTrans');
      expect(layer.length).toBeGreaterThan(0);
      const count = [0, 0, 0, 0];
      for (const p of layer) {
        const f = facesIn(p.positions, p.index, nozzles, { matrix: p.matrix });
        expect(f.faces.length, 'the whole layer is inside the nozzles').toBe((p.index ? p.index.length : p.positions.length / 3) / 3);
        f.count.forEach((n, i) => (count[i] += n));
      }
      for (const n of count) expect(n).toBeGreaterThan(20);
      // each nozzle is the can's own opening, wider than the layer in it: the card lies across that opening, no wider
      for (const p of card) expect(facesIn(p.positions, p.index, nozzles, { matrix: p.matrix }).faces.length).toBe((p.index ? p.index.length : p.positions.length / 3) / 3);
      expect(card.length).toBeGreaterThan(0);
    }, 60000);

  it('burns by temperature: a blackbody near 3,200 K, orange with no pink in it', () => {
    const rim = linearOf(exhaustOf('xwing').rim);
    const hot = blackbody(3200);
    for (let c = 0; c < 3; c++) expect(rim[c]).toBeCloseTo(hot[c], 1);
    // (pink is blue over green: a blackbody this cool has less blue than green)
    expect(rim[2]).toBeLessThan(rim[1]);
    expect(rim[1]).toBeLessThan(rim[0]);
  });
});
