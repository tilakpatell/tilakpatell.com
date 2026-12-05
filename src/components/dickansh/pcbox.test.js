import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { NONE, extrasOf } from './pcbox';
import { seal, unseal } from './seal';
import BOX from './sealedPc.json';

describe('the sealed part of the computer', () => {
  it('holds what was unsealed to its shape', () => {
    expect(extrasOf({ notes: [{ title: ' A ', lines: ['one', '', 3, ' two '] }, { title: 'no lines', lines: [] }, { lines: ['x'] }, null], searches: ['a', '', 4] })).toEqual({ notes: [{ title: 'A', lines: ['one', 'two'] }], searches: ['a'] });
    expect(extrasOf(null)).toEqual({ notes: [], searches: [] });
    expect(extrasOf('nope')).toEqual(NONE);
  });

  it('opens only with its password', async () => {
    if (!globalThis.crypto) globalThis.crypto = webcrypto;
    const box = await seal({ notes: [{ title: 'T', lines: ['l'] }] }, 'a password');
    expect(JSON.stringify(box)).not.toContain('"T"');
    expect(await unseal(box, 'another')).toBe(null);
    expect(extrasOf(await unseal(box, 'A  Password')).notes[0].title).toBe('T');
  });

  it('is kept in the repo as a sealed box, or as none', () => {
    expect(Object.keys(BOX).every((k) => ['v', 'iter', 'salt', 'iv', 'data'].includes(k))).toBe(true);
  });
});
