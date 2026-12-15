import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { all, catalogs, milky } from '../../../astra/catalog.js';
import { ensureSystem, lookup, system } from '../../../astra/expedition.js';
import { ADDRESSES, plain } from './plain';
import fixture from './rows.json';

// The site's own Astra (src/astra/) held to rows taken from Astra's own modules at the revision the explorer pins
// (rows.json: scripts/astra-system-rows.mjs's output, first taken for the hand copies this replaces): the generated
// worlds are Astra's (the owner, 2026-12-15), and these say they are Astra's to the last digit.
// Astra's own files as the explorer bundles them: gzip under another name
const ASSETS = Object.fromEntries(['hyg', 'exoplanets', 'galaxies', 'quasars'].map((f) => [f, `public/astra/explorer/assets/${f}.bin`]));

beforeAll(async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(readFileSync(url));
  try {
    await catalogs(ASSETS);
  } finally {
    globalThis.fetch = real;
  }
});

describe('the site’s Astra, held to Astra’s own rows', () => {
  it('is held to rows taken from Astra’s own modules at the revision the explorer pins', () => {
    expect(fixture.rev).toBe('a9405eea79a0c5eb35ab15815c33041b133496f2');
    expect(Object.keys(fixture.rows)).toEqual([...ADDRESSES]);
  });

  it('registers the whole catalogue: every HYG star, every archive planet and host', () => {
    const ids = [...all.keys()];
    expect(ids.filter((id) => /^h\d+$/.test(id)).length).toBe(109400);
    expect(ids.filter((id) => id.startsWith('e')).length).toBe(6449);
    expect(ids.filter((id) => id.startsWith('t')).length).toBeGreaterThan(4000);
  });

  it.each(ADDRESSES)('makes at %s what Astra makes, to the last digit', (id) => {
    // (through JSON, as the fixture went: -0 and 0 are one number there)
    expect(JSON.parse(JSON.stringify(plain(lookup(id))))).toEqual(fixture.rows[id]);
  });

  it('gives a numbered system three to nine planets, and the opening one its seven by name', () => {
    expect(system(milky, 0).planets.map((p) => p.name)).toEqual(['Vey', 'Ossa', 'Pelara', 'Orven', 'Cyrene', 'Elan', 'Kora']);
    for (const n of [1, 7, 42, 1000003]) {
      const count = system(milky, n).planets.length;
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(9);
    }
  });

  it('gives a catalogue star its measured planets where the archive has them, and a generated disc where it has none', () => {
    const tauCeti = ensureSystem([...all.values()].find((o) => o.name === 'Tau Ceti' || o.hip === 8102));
    expect(tauCeti.archiveHost?.name).toBe('tau Cet');
    expect(tauCeti.planets.some((p) => p.name === 'tau Cet f')).toBe(true);
    const canopus = lookup('h30365');
    expect(canopus.catalogModel).toBe(true);
    expect(canopus.planets.every((p) => p.id.startsWith('c1:h30365:'))).toBe(true);
    expect(canopus.pos.distanceTo(all.get('h30365').pos)).toBe(0);
  });

  it('names no place for an address that is not one', () => {
    for (const id of ['u1:mw:-1', 'u1:mw:1.5', 'u1:nowhere:3', 's1:mw:0:0:0:384', 's1:mw:0:0:0', 'c1:h30365:x', 'E:1,2:3', '', null, 42]) expect(lookup(id)).toBeUndefined();
  });
});
