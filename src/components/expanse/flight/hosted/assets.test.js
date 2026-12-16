import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { COVER, assetsOf, coverAssets } from './assets';
import '../../../../lib/space/astraSwitches.js';
import { COVER_KINDS, COVER_LAYERS } from '../../../../astra/cover.js';

const DIR = 'public/astra/explorer';
const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const src = readdirSync('src/astra').filter((f) => f.endsWith('.js')).map((f) => readFileSync(join('src/astra', f), 'utf8')).join('\n');

describe('Astra’s pictures by name, on the site’s files', () => {
  const map = assetsOf(manifest, '/astra/explorer/');

  it('is the pinned list, one name a file, each one the site ships', () => {
    // (the pictures are Astra's at a9405ee, the baseline its own code is held to with every switch off)
    expect(manifest.rev).toBe('a9405eea79a0c5eb35ab15815c33041b133496f2');
    expect(Object.keys(map).length).toBe(manifest.assets.length);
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

  it('names the cover switch’s six layers on the site’s files, and ships every scan a kind’s own ground reads', () => {
    expect([...COVER]).toEqual([...COVER_LAYERS]);
    const cover = coverAssets('/astra/cover/');
    expect(Object.keys(cover).length).toBe(12);
    for (const url of Object.values(cover)) expect(existsSync(normalize(join('public', url))), url).toBe(true);
    // (a kind's layers are asked by path: <maps>.webp and <maps>_n.webp, from the site's root)
    for (const kind of Object.values(COVER_KINDS))
      for (const layer of kind.layers) for (const end of ['.webp', '_n.webp']) expect(existsSync(normalize(join('public', layer.maps + end))), layer.maps + end).toBe(true);
  });
});
