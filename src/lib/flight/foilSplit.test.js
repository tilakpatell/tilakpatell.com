import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { FOIL_INSIDE, INNER, facesOf, piecesOf, splitByFoil } from './foilSplit';

// one small triangle a place, flat in z
const tri = ([x, y, z], s = 0.01) => [x - s, y - s, z, x + s, y - s, z, x, y + s, z];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

describe('today’s X-wing split by its wings, a whole piece at a time', () => {
  it('joins faces that share a corner into one piece, by the corner’s place: a seam’s doubled corners too', () => {
    // two triangles sharing the corner (1, 0, 0) by place only (no index in common), and one on its own
    const positions = new Float32Array([0.9, 0, 0, 1, 0, 0, 0.95, 0.1, 0, 1, 0, 0, 1.1, 0, 0, 1.05, 0.1, 0, ...tri([3, 0.2, 0])]);
    const { piece, count } = piecesOf(positions, null);
    expect(count).toBe(2);
    expect(piece[0]).toBe(piece[1]);
    expect(piece[2]).not.toBe(piece[0]);
  });

  it('moves a piece whole by its middle: past |x| 0.96 with its wing, upper or lower by its middle’s height', () => {
    expect(FOIL_INSIDE).toBeCloseTo(0.96, 6);
    // a piece across the line at 0.97 (its middle at 1.0): both its faces go with the upper port wing
    const across = [0.9, 0.1, 0, 1, 0.1, 0, 0.95, 0.2, 0, 1, 0.1, 0, 1.1, 0.1, 0, 1.05, 0.2, 0];
    // a piece across y 0 (its middle a little below): both its faces go with the lower starboard wing
    const low = [-2, -0.2, 4.7, -1.9, -0.2, 4.7, -1.95, 0.05, 4.7, -1.9, -0.2, 4.7, -1.8, -0.2, 4.7, -1.85, 0.02, 4.7];
    const positions = new Float32Array([...tri([0, 0.5, 1]), ...across, ...low, ...tri([3, -0.1, 3]), ...tri([-3, 0.1, 3])]);
    expect([...splitByFoil(positions, null, { matrix: I })]).toEqual([-1, 0, 0, 3, 3, 1, 2]);
  });

  it('marks the wings’ inner halves, inside the hull, apart: they go with their wing only where the hinge is inboard', () => {
    const positions = new Float32Array([...tri([0.5, 0.2, 3]), ...tri([-0.5, -0.2, 3]), ...tri([0, 0.2, 3])]);
    expect([...splitByFoil(positions, null)]).toEqual([-1, -1, -1]);
    // (a mesh in the wings' own material: its pieces inside the hull are a wing's inner half, k + INNER; one on the middle is the hull's)
    expect([...splitByFoil(positions, null, { inner: true })]).toEqual([INNER + 0, INNER + 3, -1]);
  });

  it('places the mesh in the file by its own matrix first, and gives back each part’s faces, every face once', () => {
    const positions = new Float32Array([...tri([0, 0, 0]), ...tri([3, 0.1, 0]), ...tri([-3, -0.1, 0]), ...tri([3, 0.2, 1])]);
    const index = new Uint32Array([9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const moved = [...I];
    moved[12] = 6; // (all of it 6 to port: every piece the port wings')
    expect([...splitByFoil(positions, index, { matrix: moved })]).toEqual([0, 0, 0, 1]);
    const owner = splitByFoil(positions, index);
    const all = [-1, 0, 1, 2, 3].flatMap((k) => [...facesOf(owner, index, k)]);
    expect(all.sort((a, b) => a - b)).toEqual([...index].sort((a, b) => a - b));
  });
});

async function read(file) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(fileURLToPath(new URL(`../../../public${file}`, import.meta.url)));
  const prims = [];
  for (const node of doc.getRoot().listNodes()) {
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      const P = prim.getAttribute('POSITION');
      const positions = new Float32Array(P.getCount() * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < P.getCount(); i++) positions.set(P.getElement(i, v), i * 3);
      prims.push({ material: prim.getMaterial()?.getName() ?? '', positions, index: prim.getIndices()?.getArray() ?? null, matrix: node.getWorldMatrix() });
    }
  }
  return prims;
}

describe.each(['/models/galaxy/hero/xwing.glb', '/models/galaxy/hero/xwing.lo.glb'])('%s split by its wings', (file) => {
  it('cuts no piece in two: every corner’s faces in one part', async () => {
    const counts = new Map();
    let crossers = 0;
    for (const { material, positions, index, matrix } of await read(file)) {
      const owner = splitByFoil(positions, index, { matrix, inner: material === 'xwing_wings' });
      // (independently of the split: every face that touches a corner, by its place, in the same part)
      const at = new Map();
      for (let f = 0; f < owner.length; f++) {
        let lo = Infinity;
        let hi = -Infinity;
        for (let c = 0; c < 3; c++) {
          const v = (index ? index[f * 3 + c] : f * 3 + c) * 3;
          const key = `${Math.round(positions[v] * 1e4)},${Math.round(positions[v + 1] * 1e4)},${Math.round(positions[v + 2] * 1e4)}`;
          const was = at.get(key);
          if (was !== undefined) expect(was).toBe(owner[f]);
          else at.set(key, owner[f]);
          const x = matrix[0] * positions[v] + matrix[4] * positions[v + 1] + matrix[8] * positions[v + 2] + matrix[12];
          lo = Math.min(lo, Math.abs(x));
          hi = Math.max(hi, Math.abs(x));
        }
        if (owner[f] >= 0 && owner[f] < INNER && lo < 0.97 && hi > 0.97) crossers++;
        counts.set(owner[f], (counts.get(owner[f]) ?? 0) + 1);
      }
    }
    // the four wings and their four inner halves all found
    for (let k = 0; k < 4; k++) expect(counts.get(k)).toBeGreaterThan(1000);
    for (let k = INNER; k < INNER + 4; k++) expect(counts.get(k)).toBeGreaterThan(50);
    // (the faces across the line at 0.97 went whole with their wings)
    expect(crossers).toBeGreaterThan(0);
  }, 60000);
});
