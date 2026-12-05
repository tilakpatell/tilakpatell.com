import { describe, expect, it } from 'vitest';
import { followed, leftBehind, modName, stale } from './worldsFollow.fixture';
import { BODIES } from './layout';
import { MOVERS, ringAt, systemOf } from './systems';

// Every module in the folder but the scene (which needs a canvas) and the workers, loaded and
// scanned: ten seconds, so it is a scenario, one of `npm run test:ai`'s (vitest.ai.config.js), or by
// name: npx vitest run --config vitest.ai.config.js src/components/universe/worldsFollow.scenario.test.js
// worldsFollow.test.js holds the map's own tables on every run.
const mods = import.meta.glob(['./**/*.js', '!./**/*.test.js', '!./scene.js', '!./**/*.worker.js', '!./**/*.fixture.js']);
const STATIONS = BODIES.filter((id) => systemOf(id).kind === 'station');

describe('nothing in the universe’s modules is left pointing at where a world was', () => {
  it('takes every exported place near a world round with it, the stations’ ring among them, or names why it stays', async () => {
    const loaded = {};
    for (const [path, load] of Object.entries(mods)) loaded[modName(path)] = await load();
    expect(Object.keys(loaded).length).toBeGreaterThan(400);
    // (the stations on their ring whether they are flown or held: ringAt goes round for both)
    const ids = [...new Set([...MOVERS, ...STATIONS])];
    const rows = followed(loaded, ids, { at: ringAt });
    expect(leftBehind(rows)).toEqual([]);
    expect(rows.filter((r) => r.how !== 'still').length).toBeGreaterThan(60);
    // every entry of the two lists is used: one that covers nothing is taken out
    expect(stale(rows)).toEqual([]);
  }, 120000);
});
