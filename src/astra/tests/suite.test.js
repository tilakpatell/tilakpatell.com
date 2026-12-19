// Astra's own suite, run as it always ran (node's test runner, one process):
// what it held in Astra's repository it holds here, now that its source is
// the site's (docs/stack/astra.md). Among them tests/elevate-baseline.mjs,
// the gate that with every elevation off Astra is its commit a9405ee, in its
// shader text and its CPU ground; and tests/air-tables.mjs, the air tables
// checked against a path-traced sky (tests/air-reference.mjs).
// (run by hand, and in CI's Chromium job: tests/height-gpu.mjs, the shader's height against the CPU's on a
// GPU that filters exactly and on one that cuts its weights to 8 bits; run by hand: tests/relief-gpu.mjs, tests/drainage-gpu.mjs, tests/dunes-gpu.mjs, tests/drylands-gpu.mjs, tests/streams-gpu.mjs and tests/lavafields-gpu.mjs, the shader's relief, valleys, dunes, dry forms, streams and lava fields
// against their CPU twins, which need Chromium;
// tests/erosion.mjs, `node src/astra/tests/erosion.mjs`; and the flight
// controller against a solver in another language, `python src/astra/tests/reference.py`, which
// reads tests/reference.mjs)

import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { execPath } from 'node:process';

export const SUITE = [
  'aerosol.mjs',
  'air-tables.mjs',
  'air-volume.mjs',
  'snowlook.mjs',
  'groundstate.mjs',
  'cliffbands.mjs',
  'snowlie.mjs',
  'weathercover.mjs',
  'depthplanes.mjs',
  'lightning.mjs',
  'wetness.mjs',
  'basalt.mjs',
  'biome-edges.mjs',
  'biomes.mjs',
  'catalog-planets.mjs',
  'cells.mjs',
  'chart.mjs',
  'circulation.mjs',
  'climate.mjs',
  'cityground.mjs',
  'cloudlight.mjs',
  'clouds.mjs',
  'coldforms.mjs',
  'companions.mjs',
  'companions-tint.mjs',
  'continuity.mjs',
  'cover-world.mjs',
  'cover.mjs',
  'currents.mjs',
  'cyclone.mjs',
  'drainage.mjs',
  'drylands.mjs',
  'dustlight.mjs',
  'earth-grid.mjs',
  'dunes.mjs',
  'elevate-baseline.mjs',
  'eruption.mjs',
  'exactmath.mjs',
  'flight.mjs',
  'flowers.mjs',
  'fog.mjs',
  'squall.mjs',
  'bolt.mjs',
  'generate.mjs',
  'geology.mjs',
  'giant.mjs',
  'glacier.mjs',
  'groundfields.mjs',
  'gullies.mjs',
  'halo.mjs',
  'icebergs.mjs',
  'jungle.mjs',
  'lakes.mjs',
  'landforms.mjs',
  'lavaedge.mjs',
  'lavafields.mjs',
  'lavaflow.mjs',
  'leaves.mjs',
  'lights.mjs',
  'marsh.mjs',
  'marshplants.mjs',
  'near-ground.mjs',
  'mudslide.mjs',
  'plates.mjs',
  'precip.mjs',
  'quasar.mjs',
  'relief.mjs',
  'rocks.mjs',
  'routes.mjs',
  'shade.mjs',
  'sourced.mjs',
  'stones.mjs',
  'sky-locations.mjs',
  'splashes.mjs',
  'stand.mjs',
  'sameworld.mjs',
  'strata.mjs',
  'streams.mjs',
  'storms.mjs',
  'sward.mjs',
  'swell.mjs',
  'system-browser.mjs',
  'thermal-geology.mjs',
  'tides.mjs',
  'truecrowns.mjs',
  'truescale.mjs',
  'variants.mjs',
  'volcanism.mjs',
  'weather-ground.mjs',
  'woodforms.mjs',
  'woodlands.mjs',
  'worlds.mjs',
];

describe('Astra’s own suite', () => {
  it('names every test file but the hand-run ones and the shared reference', () => {
    const files = readdirSync('src/astra/tests').filter((f) => f.endsWith('.mjs'));
    expect([...SUITE, 'air-reference.mjs', 'exactmath-prints.mjs', 'erosion.mjs', 'reference.mjs', 'relief-gpu.mjs', 'drainage-gpu.mjs', 'dunes-gpu.mjs', 'landforms-gpu.mjs', 'drylands-gpu.mjs', 'streams-gpu.mjs', 'lavafields-gpu.mjs', 'height-gpu.mjs'].sort()).toEqual(files.sort());
  });

  // A guard against a hang, not a speed budget: the suite runs as one child process beside vitest's other
  // workers, so its time is the runner's load. On CI's fourth shard it took 105 s, then 181, 185 and 186 s on
  // 17 Dec, and the old 180 s failed changes that touched no Astra file. Seven minutes keeps it a hang guard.
  it('passes', { timeout: 420_000 }, () => {
    const out = execFileSync(execPath, ['--test', ...SUITE.map((f) => `src/astra/tests/${f}`)], { encoding: 'utf8', maxBuffer: 1 << 26 });
    expect(out).toMatch(/# fail 0\b/);
  });
});
