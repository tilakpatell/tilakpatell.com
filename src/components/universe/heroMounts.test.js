import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { facesIn } from '../../lib/three/nozzleFaces';
import { HERO_NOZZLES } from './shipModelsCore';

// The X-wing you fly, as its own file has it: each of its four nozzles must hold the file's engine layer (the
// inside of each can), all of it, and the glow card the file lays across each mouth must lie in that same opening,
// which stays as his file made it, drawn at its authored strength.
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
});

describe('the RV’s jets on its own file', () => {
  for (const file of ['/models/universe/rv-wings.glb', '/models/universe/rv-wings.hq.glb', '/models/universe/rv-wings.lo.glb'])
    it(`finds the inside of both pods of ${file} in its two nozzles, and next to none of its body`, async () => {
      const nozzles = HERO_NOZZLES.rv;
      expect(nozzles).toHaveLength(2);
      const prims = await read(file);
      const count = [0, 0];
      for (const p of prims.filter((q) => q.material === 'RV_Wings')) facesIn(p.positions, p.index, nozzles, { matrix: p.matrix }).count.forEach((n, i) => (count[i] += n));
      for (const n of count) expect(n).toBeGreaterThan(100);
      for (const p of prims.filter((q) => q.material === 'RV_Body')) expect(facesIn(p.positions, p.index, nozzles, { matrix: p.matrix }).faces.length).toBe(0);
    }, 60000);
});

describe('the Falcon’s grille on its own file', () => {
  for (const file of ['/models/universe/arrivals/falcon.glb', '/models/universe/arrivals/falcon-sm.glb'])
    it(`holds the whole 'Drive' strip of ${file} in its thirteen slots, each with its share`, async () => {
      const nozzles = HERO_NOZZLES.falcon;
      expect(nozzles).toHaveLength(13);
      const prims = await read(file);
      const drive = prims.filter((p) => p.material === 'Drive');
      expect(drive.length).toBeGreaterThan(0);
      const count = new Array(13).fill(0);
      for (const p of drive) {
        const f = facesIn(p.positions, p.index, nozzles, { matrix: p.matrix });
        expect(f.faces.length, 'the whole strip is inside the slots').toBe((p.index ? p.index.length : p.positions.length / 3) / 3);
        f.count.forEach((n, i) => (count[i] += n));
      }
      for (const n of count) expect(n).toBeGreaterThan(0);
      // and next to none of the hull is: the slots are the grille's, no wider
      for (const p of prims.filter((q) => /^Main_Shader1$/.test(q.material))) {
        const f = facesIn(p.positions, p.index, nozzles, { matrix: p.matrix });
        expect(f.faces.length / ((p.index ? p.index.length : p.positions.length / 3) / 3)).toBeLessThan(0.02);
      }
    }, 60000);
});
