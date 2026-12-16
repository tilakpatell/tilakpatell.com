import { describe, expect, it } from 'vitest';
import { dirOf } from './cubeface.js';
import { maxLevel, spacing } from './lattice.js';
import { gatherBlock, plantBlocks } from './plants.js';
import { runPlants } from './jobs.js';
import { frustumPlanes } from './select.js';

const R = 6e6;
// the plant level: the lattice level nearest 8 m, as the scatter's plantLevel names it
const PL = (() => { let L = 0; while (spacing(R, L + 1) > 8) L++; return Math.abs(spacing(R, L) - 8) < Math.abs(spacing(R, L + 1) - 8) ? L : L + 1; })();

// a stand-in for climate's scatterCell: one plant at each cell's middle, on a smooth 100 m high ground
function fakeScatter(face, L, X, Y) {
  const M = 32 * 2 ** L, d = dirOf(face, (2 * X + 1 - M) / M, (2 * Y + 1 - M) / M);
  const centre = Float64Array.from(d, (v) => v * (R + 100));
  return { count: 1, centre, positions: new Float32Array([0.5, 0.25, -0.75]), species: Uint8Array.of((X + Y) % 6), scale: Float32Array.of(12), crown: Float32Array.of(3), yaw: Float32Array.of(0.3), rank: Float32Array.of(0.5), id: Uint32Array.of(X * 7 + Y) };
}

describe('the plant pass', () => {
  it('keeps the blocks inside its reach, nearest first, and none behind the view', () => {
    const level = PL, d = dirOf(4, 0.1, -0.2), eye = d.map((v) => v * (R + 101.7));
    const all = plantBlocks({ eye, R, level, reach: 2000, slack: 500 });
    expect(all.length).toBeGreaterThan(20);
    expect(all.every((b) => b.level === level && b.distance <= 2000)).toBe(true);
    for (let k = 1; k < all.length; k++) expect(all[k].distance).toBeGreaterThanOrEqual(all[k - 1].distance);
    // looking along the ground one way: fewer blocks, the nearest kept
    const ahead = [1, 0, 0].map((v, k) => v - d[0] * d[k]);
    const seen = plantBlocks({ eye, R, level, reach: 2000, slack: 500, planes: frustumPlanes(eye, ahead, d, 60, 16 / 9) });
    expect(seen.length).toBeLessThan(all.length);
    expect(seen[0].distance).toBe(0);
  });

  it('gathers a block\'s 32 × 32 plant cells about one float64 centre, every foot where its cell put it', () => {
    const level = PL, b = gatherBlock(fakeScatter, 4, level, 5 * 2 ** (level - 3), 3 * 2 ** (level - 3));
    expect(b.count).toBe(32 * 32);
    let worst = 0;
    for (let y = 0; y < 32; y += 5) for (let x = 0; x < 32; x += 3) {
      const o = y * 32 + x, c = fakeScatter(4, level, b.i * 32 + x, b.j * 32 + y);
      const want = [0, 1, 2].map((a) => c.centre[a] + c.positions[a]);
      const got = [0, 1, 2].map((a) => b.centre[a] + b.positions[o * 3 + a]);
      worst = Math.max(worst, Math.hypot(...want.map((w, a) => w - got[a])));
      expect(b.id[o]).toBe(c.id[0]);
    }
    // a block is about 290 m: its feet are float32 about its centre to well under a millimetre
    expect(worst).toBeLessThan(1e-4);
    expect(maxLevel(R)).toBeGreaterThan(PL);
  });

  it('makes a block in a worker\'s job, its arrays listed to be moved', () => {
    const { message, transfer } = runPlants(fakeScatter, { id: 9, face: 4, level: PL, i: 100, j: 200 });
    expect(message.id).toBe(9);
    expect(message.block.count).toBe(32 * 32);
    expect(transfer).toHaveLength(7);
  });

  it('gives an empty block where no cell has a plant', () => {
    const none = () => ({ count: 0 });
    expect(gatherBlock(none, 2, 4, 1, 1).count).toBe(0);
  });
});
