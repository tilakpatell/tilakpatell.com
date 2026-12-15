// Every file a cast body asks for is served (2026-12-15: the station walker
// drew a faceless figure when a body did not come): each row's body at every
// level's cut (lib/three/walrus.js's cutFor for the game's people), each
// full-fidelity row's cuts, and every clip pack it plays, either committed
// under public/ or published to the bucket (src/data/galaxyAssets.json, the
// manifest the build gives the loaders; src/data/assets-manifest.json the
// mirrored heavy files). A path neither has would 404 on the site, so the
// figure falls to its next try (universe/bodyTries.js) or to nothing.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { packUrls, cutFor } from '../three/walrus';
import { BODIES, filesOf } from './bodies';

const at = (path) => new URL(`../../../public${path}`, import.meta.url);
const read = (rel) => JSON.parse(readFileSync(new URL(`../../data/${rel}`, import.meta.url), 'utf8'));
const PUBLISHED = read('galaxyAssets.json');
const MIRRORED = read('assets-manifest.json');
export const served = (path) => existsSync(at(path)) || Boolean(PUBLISHED[path.replace(/^\//, '')]) || Boolean(MIRRORED[path.replace(/^\//, '')]);

// the files a row asks for: its bodies, at each level's cut where the game's loader cuts them, and its packs
export function asked(kind, row) {
  const out = new Set();
  for (const url of filesOf(row)) {
    out.add(url);
    if (row.rig === 'walrus') for (const level of ['low', 'mid', 'high', 'ultra']) out.add(cutFor(url, level, { full: Boolean(row.full) }));
    if (row.lod) out.add(url.replace(/\.glb$/, '.lod1.glb'));
    if (row.far) out.add(url.replace(/\.glb$/, '.far.glb'));
  }
  if (row.rig === 'walrus') for (const p of packUrls(row.pack ?? null)) out.add(p);
  return [...out];
}

describe('the cast’s files', () => {
  it('has rows to hold', () => expect(Object.keys(BODIES).length).toBeGreaterThan(20));

  it('serves every file a game body asks for, at every level, and its clips', () => {
    const missing = [];
    for (const [kind, row] of Object.entries(BODIES)) {
      if (row.source !== 'game') continue;
      for (const url of asked(kind, row)) if (!served(url)) missing.push(`${kind}: ${url}`);
    }
    expect(missing).toEqual([]);
  });

  it('serves Han’s and Chewie’s bodies, the Falcon’s crew', () => {
    for (const kind of ['han', 'chewie']) {
      expect(BODIES[kind]?.source, kind).toBe('game');
      for (const url of asked(kind, BODIES[kind])) expect(served(url), url).toBe(true);
    }
  });
});
