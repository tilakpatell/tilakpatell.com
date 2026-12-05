import { describe, expect, it } from 'vitest';
import { followed } from './worldsFollow.fixture';
import { MOVERS } from './systems';

// Every module in the folder but the scene (which needs a canvas) and the workers, loaded and
// scanned: ten seconds, so it is a scenario, one of `npm run test:ai`'s (vitest.ai.config.js), or by
// name: npx vitest run --config vitest.ai.config.js src/components/universe/worldsFollow.scenario.test.js
// worldsFollow.test.js holds the map's own tables on every run.
const mods = import.meta.glob(['./**/*.js', '!./**/*.test.js', '!./scene.js', '!./**/*.worker.js', '!./**/*.fixture.js']);
// What stands still by design, by its path, each with its why: where a world was laid; and a number that
// is no place on the map but lies near a station only by its value (a station is 140 from the middle, so a
// ship-local offset of a hundred or so can fall within a station's four reaches: worldsFollow.fixture.js's nearOf)
const STILL = [
  /layout\.js\.LAID\./,
  /sectorFleet\.js\.FEDERATION\.ships\.\d+\.off$/, // (a formation slot, off its lead ship, out in the Rick and Morty sector)
];

describe('nothing in the universe’s modules is left pointing at where a world was', () => {
  it('takes every exported place near a world round with it', async () => {
    const loaded = {};
    for (const [path, load] of Object.entries(mods)) loaded[path] = await load();
    expect(Object.keys(loaded).length).toBeGreaterThan(400);
    const rows = followed(loaded, MOVERS);
    const still = rows.filter((r) => r.how === 'still' && !STILL.some((re) => re.test(r.path)));
    expect(still.map((r) => `${r.id}: ${r.path}`)).toEqual([]);
    expect(rows.filter((r) => r.how !== 'still').length).toBeGreaterThan(60);
  }, 120000);
});
