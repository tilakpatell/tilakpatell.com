import { describe, expect, it } from 'vitest';
import { boardAt, place, spotOf } from './spots';
import { STATIONS } from './plan';

const top = () => 0.012;

describe('where a step’s work is on the worktop', () => {
  it('ladles a side into its own katori, wherever the base sets it', () => {
    const view = { base: 'plate', sides: { coconut_chutney: 1, sambar: 0 } };
    const s = spotOf('plating', view, 'side:sambar', { top });
    const [x, y, z] = place('plate', 1, 2, top);
    expect(s).toMatchObject({ x, z, r: 0.07 });
    expect(s.y).toBeGreaterThan(y);
    expect(spotOf('plating', view, 'side:coconut_chutney', { top }).x).not.toBe(s.x);
  });

  it('lays the base, and pours anywhere else, at the work’s middle', () => {
    expect(spotOf('plating', { base: null, sides: {} }, 'base')).toMatchObject({ x: 0, z: 0 });
    for (const kind of ['tawa', 'steamer', 'fryer', 'coffee']) expect(spotOf(kind, {}, 'pour')).toMatchObject({ x: 0, z: 0 });
  });

  it('does the stove’s prep on the board, toward the cook, and the rest in the pot', () => {
    const b = boardAt();
    const S = STATIONS.stove;
    const toCook = [S.stand[0] - (S.box[0] + S.box[1]) / 2, S.stand[1] - (S.box[2] + S.box[3]) / 2];
    expect(b.x * toCook[0] + b.z * toCook[1]).toBeGreaterThan(0);
    expect(spotOf('stove', {}, 'stuff')).toMatchObject({ x: b.x, z: b.z });
    expect(spotOf('stove', {}, 'add')).toMatchObject({ x: 0, z: 0 });
  });
});
