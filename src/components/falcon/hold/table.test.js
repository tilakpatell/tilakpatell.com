import { describe, expect, it } from 'vitest';
import { createKit, tau } from './kit';
import { loadMaterials } from './materials';
import { buildTable } from './table';

// The table alone, in an empty hold.
async function table() {
  const k = createKit({ bake: true });
  const m = await loadMaterials(k);
  const before = new Set(k.batches.keys());
  buildTable(k, m);
  return { k, m, checker: [...k.batches.keys()].find((mat) => !before.has(mat) && !Object.values(m).includes(mat)) };
}
const CENTRE = [-1.36, -1.12];

describe('the dejarik table', () => {
  it('has a round board of two rings of twelve, every other square light, round a light middle', async () => {
    const { k, checker } = await table();
    const pieces = k.batches.get(checker);
    // the middle disc and twelve of the twenty-four squares
    expect(pieces).toHaveLength(13);
    const squares = pieces.slice(1);
    const rings = { inner: 0, outer: 0 };
    for (const g of squares) {
      g.computeBoundingSphere();
      const r = Math.hypot(g.boundingSphere.center.x - CENTRE[0], g.boundingSphere.center.z - CENTRE[1]);
      rings[r < 0.25 ? 'inner' : 'outer'] += 1;
      expect(g.boundingSphere.center.y).toBeCloseTo(0.769, 3);
    }
    expect(rings).toEqual({ inner: 6, outer: 6 });
    // each a twelfth of a turn, less a hair of dark between
    expect(squares[0].parameters.thetaLength).toBeCloseTo(tau / 12 - 0.012, 6);
  });

  it('stands at table height on one leg, the board under a metre across', async () => {
    const { k, checker } = await table();
    const disc = k.batches.get(checker)[0];
    disc.computeBoundingBox();
    expect(disc.boundingBox.max.y).toBeCloseTo(0.7715, 3);
    let widest = 0;
    for (const g of k.batches.get(checker)) {
      g.computeBoundingBox();
      widest = Math.max(widest, g.boundingBox.max.x - CENTRE[0]);
    }
    expect(widest).toBeLessThan(0.41);
    expect(widest).toBeGreaterThan(0.38);
  });

  it('is wrapped by a padded seat in eleven sections, most of the way round and open at the front', async () => {
    const { k, m } = await table();
    // the seat cushions: the soft pieces at seat height, 1.02 m out
    const cushions = [m.tan, m.putty].flatMap((mat) => k.batches.get(mat)).filter((g) => {
      g.computeBoundingSphere();
      const { x, y, z } = g.boundingSphere.center;
      return Math.abs(y - 0.437) < 0.01 && Math.abs(Math.hypot(x - CENTRE[0], z - CENTRE[1]) - 1.023) < 0.01;
    });
    expect(cushions).toHaveLength(11);
    const angles = cushions.map((g) => Math.atan2(g.boundingSphere.center.x - CENTRE[0], g.boundingSphere.center.z - CENTRE[1])).sort((a, b) => a - b);
    const gaps = angles.map((a, i) => (i ? a - angles[i - 1] : a + tau - angles[angles.length - 1]));
    // ten gaps of a section and one way in
    expect(gaps.filter((g) => Math.abs(g - 0.329) < 0.01)).toHaveLength(10);
    expect(Math.max(...gaps)).toBeCloseTo(tau - 10 * 0.329, 2);
  });
});
