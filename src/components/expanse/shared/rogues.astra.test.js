// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { typeOf } from '../gen/astraBodies.js';
import { rogueOfOld } from '../../../lib/space/oldIds.js';
import { worldOf } from '../../../lib/space/world.js';
import { makeSector } from '../gen/sector.js';
import { UNIVERSE } from '../gen/seed.js';
import { WONDER_DRAWN } from '../gen/tables.js';
import { rogueContext } from './rogues.js';

describe('one rogue from orbit to the ground', () => {
  // (rewritten 2026-12-15: a rogue is Astra's world, planet 0 of the numbered system its old id opens, oldIds.js's
  // rogueOfOld, the owner's “replace tilakpatells logic for astra for world generation completely”: its type is the
  // world's, its size the one it always had; its drawing, air and flight read this one
  // context, so they still agree)
  const astraOf = (id) => worldOf(rogueOfOld(id));
  it('keeps a lattice row and its size, its type Astra’s world’s', () => {
    const row = { id: 'E:3,0:w4001', kind: 'rogue', seed: 11n, size: 40 };
    const of = rogueContext({ row });
    const world = astraOf(row.id);
    expect(world).toBeTruthy();
    const astra = rogueOfOld(row.id);
    expect(of).toEqual({ id: row.id, row: { ...row, astra }, type: typeOf(world), rogue: true, astra });
    expect(rogueContext({ row })).toBe(of);
  });

  it.each([[2, 0, 0], [1, 3, 1]])('reads a middle-layer wonder at E:%i,%i:w%i as Astra’s world there', (sx, sz, k) => {
    const wonder = Object.freeze(makeSector(UNIVERSE, sx, sz).wonders[k]);
    const of = rogueContext({ wonder });
    const world = astraOf(wonder.id);
    const astra = rogueOfOld(wonder.id);
    expect(of).toEqual({ id: wonder.id, row: { ...wonder, size: wonder.size * WONDER_DRAWN.rogue, astra }, type: typeOf(world), rogue: true, astra });
    expect(rogueContext({ wonder })).toBe(of);
  });

  it('requires a seeded rogue and leaves other wonders alone', () => {
    for (const e of [null, {}, { row: { kind: 'rogue' } }, { wonder: { id: 'E:1,0:w1', kind: 'pulsar', seed: 99n } }]) {
      expect(rogueContext(e)).toBeNull();
    }
  });
});
