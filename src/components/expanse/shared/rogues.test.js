import { describe, expect, it } from 'vitest';
import { traitsOf } from '../gen/catalogue.js';
import { makeSector } from '../gen/sector.js';
import { UNIVERSE } from '../gen/seed.js';
import { WONDER_DRAWN } from '../gen/tables.js';
import { rogueContext } from './rogues.js';

describe('one rogue from orbit to the ground', () => {
  it('keeps a lattice row and its traits', () => {
    const row = { id: 'E:3,0:w4001', kind: 'rogue', seed: 11n, size: 40 };
    const of = rogueContext({ row });
    expect(of).toEqual({ id: row.id, row, type: traitsOf(row).type, rogue: true });
    expect(of.row).toBe(row);
    expect(rogueContext({ row })).toBe(of);
  });

  it.each([[2, 0, 0, 'rock'], [1, 3, 1, 'gas']])('reads a middle-layer wonder at E:%i,%i:w%i as %s', (sx, sz, k, type) => {
    const wonder = Object.freeze(makeSector(UNIVERSE, sx, sz).wonders[k]);
    const of = rogueContext({ wonder });
    expect(of).toEqual({ id: wonder.id, row: { ...wonder, size: wonder.size * WONDER_DRAWN.rogue }, type, rogue: true });
    expect(rogueContext({ wonder })).toBe(of);
  });

  it('requires a seeded rogue and leaves other wonders alone', () => {
    for (const e of [null, {}, { row: { kind: 'rogue' } }, { wonder: { id: 'E:1,0:w1', kind: 'pulsar', seed: 99n } }]) {
      expect(rogueContext(e)).toBeNull();
    }
  });
});
