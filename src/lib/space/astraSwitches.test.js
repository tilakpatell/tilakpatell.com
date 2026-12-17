import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
// an import of one of Astra's modules, static or dynamic, from outside src/astra
const ASTRA = /(?:from\s+|import\s*\(\s*)'(?:\.\.?\/)+astra\/[\w-]+\.js'/;
const FIRST = /^import\s[^;]*?;/m;

describe('Astra’s switches reach Astra', () => {
  it('are set before Astra’s first module is evaluated, whichever site file reaches it first', async () => {
    // (the flight's own order: a file that reads Astra's height is imported long before a renderer is made)
    const { ELEVATE } = await import('./astraSwitches.js');
    await import('./world.js');
    const { elevations } = await import('../../astra/elevate.js');
    expect(elevations().sort()).toEqual([...ELEVATE].sort());
  });

  it('are imported first by every site file that imports one of Astra’s modules', () => {
    const files = walk('src').filter((f) => /\.(js|jsx)$/.test(f) && !/\.test\.jsx?$/.test(f) && !f.split(/[\\/]/).includes('astra'));
    const reaching = files.filter((f) => ASTRA.test(readFileSync(f, 'utf8')));
    // (the six known on 2026-12-16; a new one is welcome and must follow the rule)
    expect(reaching.length).toBeGreaterThanOrEqual(6);
    for (const f of reaching) {
      const first = readFileSync(f, 'utf8').match(FIRST)?.[0] ?? '';
      expect(first, `${f} imports Astra: its first import must be astraSwitches.js`).toMatch(/^import '(?:\.\.?\/)+(?:[\w-]+\/)*astraSwitches\.js';$/);
    }
  });

  it('names only switches Astra has, and none that moves the ground without every level', async () => {
    const { ELEVATE } = await import('./astraSwitches.js');
    const { ELEVATIONS } = await import('../../astra/elevate.js');
    for (const name of ELEVATE) expect(ELEVATIONS).toContain(name);
    expect(Object.isFrozen(ELEVATE)).toBe(true);
  });

  it('turns every switch on: nothing is switched off (the owner, 2026-12-16)', async () => {
    const { ELEVATE, STREAMS_AFTER } = await import('./astraSwitches.js');
    const { ELEVATIONS } = await import('../../astra/elevate.js');
    // (streams alone waits on #3157, its gate and its shader twin; its own change turns it on and empties this)
    expect(STREAMS_AFTER).toEqual(['streams']);
    expect([...ELEVATE, ...STREAMS_AFTER].sort()).toEqual([...ELEVATIONS].sort());
  });
});
