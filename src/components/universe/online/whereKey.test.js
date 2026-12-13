import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as where from './where';
import * as key from './whereKey';

describe('whereKey', () => {
  it('is what where.js says of a page key, the same functions', () => {
    for (const name of ['AWAY', 'UNIVERSE', 'UNLISTED_WORLDS', 'cleanWhere', 'isFlight', 'ownCorner', 'whereOf']) expect(where[name]).toBe(key[name]);
  });

  it('keys a page without naming it', () => {
    expect(key.whereOf('/middle-earth/bree/inn')).toBe('/middle-earth/bree');
    expect(key.whereOf('/dickansh')).toBe(key.AWAY);
    expect(key.whereOf('/avengers/compound/lab')).toBe('/avengers/compound');
  });

  // the shell imports this file: Middle-earth's chapters (and its road) stay out of it
  it('imports nothing of Middle-earth or the universe map', () => {
    const src = readFileSync(new URL('./whereKey.js', import.meta.url), 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports).toEqual(['../../galaxy/names']);
  });
});
