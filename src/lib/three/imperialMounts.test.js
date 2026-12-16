import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { imperialNozzles } from './imperial';
import { facesIn, placeIn } from './nozzleFaces';

// The Star Destroyer's own files, every cut the site serves: each nozzle of its table must hold faces of the
// model itself (a mount that does not fit its model lights empty space), and in the near cuts the file's own
// engine layer ('Engine core', 'Engine liner') must lie wholly inside the nozzles, so the bank takes it.
async function read(file) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(new URL(`../../../public/models/imperial/${file}`, import.meta.url).pathname);
  const prims = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || node.getExtension('EXT_mesh_gpu_instancing')) continue;
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION');
      const positions = new Float32Array(P.getCount() * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < P.getCount(); i++) positions.set(P.getElement(i, v), i * 3);
      prims.push({ node: node.getName(), material: prim.getMaterial()?.getName() ?? '', positions, index: prim.getIndices()?.getArray() ?? null, matrix: node.getWorldMatrix() });
    }
  }
  return prims;
}

describe('the Star Destroyer’s nozzles on its own files', () => {
  const nozzles = imperialNozzles('destroyer');
  for (const file of ['star-destroyer.glb', 'star-destroyer.lo.glb', 'star-destroyer.far.glb'])
    it(`finds real faces in each of the seven bells of ${file}`, async () => {
      const prims = await read(file);
      const count = new Array(nozzles.length).fill(0);
      for (const p of prims) {
        const f = facesIn(p.positions, p.index, nozzles, { matrix: p.matrix });
        f.count.forEach((n, i) => (count[i] += n));
        const faces = (p.index ? p.index.length : p.positions.length / 3) / 3;
        // the file's engine layer is nothing but faces inside the nozzles
        if (/^Engine (core|liner)$/.test(p.material)) expect(f.faces.length, `${file} ${p.material}`).toBe(faces);
        // and its painted hull has next to none there (the far cut's one mesh holds its bells)
        if (p.material === 'Painted alloy') expect(f.faces.length / faces).toBeLessThan(0.001);
      }
      for (const [i, n] of count.entries()) expect(n, `${file} nozzle ${i}`).toBeGreaterThan(60);
    }, 60000);

  it('has every bell’s throat down its bell, not at its lip', async () => {
    const prims = await read('star-destroyer.glb');
    const core = prims.find((p) => p.material === 'Engine core');
    const deepest = new Array(nozzles.length).fill(0);
    for (let i = 0; i < core.positions.length; i += 3) {
      const [x, y, z] = [core.positions[i], core.positions[i + 1], core.positions[i + 2]];
      const m = core.matrix;
      const at = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
      nozzles.forEach((n, k) => {
        const { rho, down } = placeIn(at, n);
        if (rho < 1.06 && down > deepest[k]) deepest[k] = down;
      });
    }
    for (const d of deepest) {
      expect(d).toBeGreaterThan(0.4);
      expect(d).toBeLessThan(2);
    }
  }, 60000);
});
