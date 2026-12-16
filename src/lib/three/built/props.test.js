import { describe, expect, it } from 'vitest';
import { block } from './props';

describe('the props’ sums', () => {
  it('blocks a piece with circles along its width, turned with it, enough that no gap is wider than one', () => {
    const one = { blocks: [] };
    block(one, 2, 3, 0, 0.5, 0.4);
    expect(one.blocks).toEqual([[2, 0, 3, 0.4]]);
    const sofa = { blocks: [] };
    block(sofa, 0, 0, 0, 2.3, 0.57);
    expect(sofa.blocks).toHaveLength(3);
    // its ends a radius in from the piece’s, along x when it is not turned
    expect(sofa.blocks[0][0]).toBeCloseTo(-2.3 / 2 + 0.57, 9);
    expect(sofa.blocks[2][0]).toBeCloseTo(2.3 / 2 - 0.57, 9);
    for (const c of sofa.blocks) expect([c[1], c[2], c[3]]).toEqual([0, 0, 0.57]);
    // turned a quarter, along z, the far end toward −z (his sums: x + cos ry · k, z − sin ry · k)
    const turned = { blocks: [] };
    block(turned, 0, 0, Math.PI / 2, 2.3, 0.57);
    expect(turned.blocks[0][0]).toBeCloseTo(0, 9);
    expect(turned.blocks[0][2]).toBeCloseTo(2.3 / 2 - 0.57, 9);
    for (let i = 1; i < sofa.blocks.length; i++) expect(sofa.blocks[i][0] - sofa.blocks[i - 1][0]).toBeLessThanOrEqual(2 * 0.57);
  });
});
