import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ASTRA_SWITCHES } from './astraSwitches.js';

// every source file of the site's own, outside Astra's folder and the tests
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const at = join(dir, e.name);
    if (e.isDirectory()) return at === join('src', 'astra') ? [] : files(at);
    return /\.jsx?$/.test(e.name) && !/\.test\.jsx?$/.test(e.name) ? [at] : [];
  });
// a static import of one of Astra's modules (src/astra/<name>.js), by any relative path
const ASTRA = /^import\s[^;]*?from\s+'(?:\.\.?\/)+astra\/[A-Za-z]+\.js';/m;
const SWITCHES = /^import\s+'(?:\.\.?\/)+(?:lib\/space\/|space\/)?astraSwitches\.js';/m;

describe('the switches the site asks of Astra', () => {
  it('are names Astra has, each once', async () => {
    const { ELEVATIONS } = await import('../../astra/elevate.js');
    for (const name of ASTRA_SWITCHES) expect(ELEVATIONS).toContain(name);
    expect(new Set(ASTRA_SWITCHES).size).toBe(ASTRA_SWITCHES.length);
  });

  it('are what Astra took, when the site’s way into a world loads first', async () => {
    await import('./world.js');
    const { elevations } = await import('../../astra/elevate.js');
    expect(elevations().sort()).toEqual([...ASTRA_SWITCHES].sort());
  });

  it('are set before Astra loads in every file that imports one of its modules', () => {
    const loading = files('src').filter((f) => ASTRA.test(readFileSync(f, 'utf8')));
    // (the map's way in, the flight's ground and its worker's, the named worlds, the weather, the systems)
    expect(loading.length).toBeGreaterThanOrEqual(5);
    for (const f of loading) {
      const text = readFileSync(f, 'utf8');
      const first = text.search(ASTRA), set = text.search(SWITCHES);
      expect(set, `${f} imports Astra without lib/space/astraSwitches.js before it`).toBeGreaterThanOrEqual(0);
      expect(set, `${f} imports Astra before lib/space/astraSwitches.js`).toBeLessThan(first);
    }
  });
});
