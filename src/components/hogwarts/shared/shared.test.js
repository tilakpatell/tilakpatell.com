import { describe, expect, it } from 'vitest';
import * as castle from './castle';
import * as duel from './duel';

// Hogwarts' face: exactly these names and nothing else, so a world that
// reads Hogwarts through it knows what it may lean on
const FACE = [
  [castle, ['CASTLE_SIZE', 'castleParts']],
  [duel, ['BASE', 'CARRY', 'DUEL', 'NEUTRAL', 'artOf', 'backfires', 'castArt', 'foundById', 'lands', 'modsOf', 'reach', 'side', 'why']],
];

describe('hogwarts/shared', () => {
  it.each(FACE.map(([mod, names], i) => [i, mod, names]))('face %i lends exactly its names', (_, mod, names) => {
    expect(Object.keys(mod).sort()).toEqual([...names].sort());
    for (const n of names) expect(['function', 'object', 'number']).toContain(typeof mod[n]);
  });
});
