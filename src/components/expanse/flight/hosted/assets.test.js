import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { COVER_SCANS, assetsOf } from './assets';

const DIR = 'public/astra/explorer';
const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const src = readdirSync('src/astra').filter((f) => f.endsWith('.js')).map((f) => readFileSync(join('src/astra', f), 'utf8')).join('\n');
const COVER = JSON.parse(readFileSync('src/astra/cover.js', 'utf8').match(/COVER_LAYERS=(\[[^\]]+\])/)[1].replace(/'/g, '"'));

describe('Astra’s pictures by name, on the site’s files', () => {
  const map = assetsOf(manifest, '/astra/explorer/');

  it('names every scanned layer the cover switch fetches, each a file the site ships', () => {
    // (src/astra/cover.js's createCover asks for cover_<layer> and cover_<layer>_n by name; with no name
    // here render.js falls back to ./assets/<name>.webp under the page, which on the site is its HTML, and
    // the flight stops: "The source image could not be decoded")
    expect(COVER.length).toBeGreaterThan(0);
    expect([...COVER_SCANS]).toEqual(COVER);
    for (const layer of COVER)
      for (const k of [`cover_${layer}`, `cover_${layer}_n`]) {
        expect(map, k).toHaveProperty(k);
        expect(existsSync(normalize(join('public', map[k]))), map[k]).toBe(true);
      }
  });

  it('is the pinned list, one name a file, each one the site ships', () => {
    // (the pictures are Astra's at a9405ee, the baseline its own code is held to with every switch off)
    expect(manifest.rev).toBe('a9405eea79a0c5eb35ab15815c33041b133496f2');
    // (and the cover switch's scanned layers, which the pinned list does not name: below)
    expect(Object.keys(map).length).toBe(manifest.assets.length + 2 * COVER.length);
    for (const url of Object.values(map).flat()) {
      expect(url.startsWith('/astra/')).toBe(true);
      expect(existsSync(normalize(join('public', url))), url).toBe(true);
    }
  });

  it('has every name Astra’s renderer warms and its catalogues read', () => {
    const warm = src.match(/const warm=\[([^\]]+)\]/)[1].match(/[a-z]+/g);
    const named = [...src.matchAll(/texture\('([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]);
    for (const k of [...warm, ...named, 'hyg', 'exoplanets', 'galaxies', 'quasars', 'moon', 'earth_nightmap']) expect(map, k).toHaveProperty(k);
    // (a catalogue is read as the bytes Astra packed, never a .gz the server would inflate)
    expect(map.hyg.endsWith('.bin')).toBe(true);
  });

});
