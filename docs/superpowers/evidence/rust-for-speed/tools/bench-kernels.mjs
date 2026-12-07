// The site's heaviest worker jobs, timed on one thread: the planet flight's
// leaves for a landing (lib/land/flight/leafMesh.js, at the mid and high
// tiers' grids), a generated planet's orbit map (orbitMap.js, 512 × 256),
// and Minecraft's chunks (rules/jobs.js: made, lit, meshed). Run with
// node --cpu-prof to see where the time goes (prof.mjs reads the profile).
//
//   node docs/superpowers/evidence/rust-for-speed/tools/bench-kernels.mjs
import { siteModules } from './vite.mjs';

const [leafMesh, field, quadtree, planetSpec, generated, groundCore, orbitMap, worldTables, blocks, jobs] = await siteModules([
  '/src/lib/land/flight/leafMesh.js',
  '/src/lib/land/flight/field.js',
  '/src/lib/land/flight/quadtree.js',
  '/src/lib/land/flight/planetSpec.js',
  '/src/lib/land/flight/fixtures/generated.js',
  '/src/components/expanse/flight/groundCore.js',
  '/src/lib/land/flight/orbitMap.js',
  '/src/lib/space/worldTables.js',
  '/src/components/minecraft/rules/blocks.js',
  '/src/components/minecraft/rules/jobs.js',
]);
const now = () => performance.now();

const specs = planetSpec.planetsOf().slice(0, 3).map((r) => [r.id, planetSpec.planetSpecOf(r.id)]);
specs.push(['generated rock', generated.roundSpec({})]);
specs.push(['generated forest', generated.roundSpec({ type: 'forest', kind: Object.keys(worldTables.TERRAIN)[1], seed: 11 })]);
const leaves = [...quadtree.leavesFor(0, 0).values()];
console.log(`planet flight: the ${leaves.length} leaves round a landing, one thread`);
for (const [id, spec] of specs) {
  const f = field.planetField(spec);
  const row = [id.padEnd(17)];
  for (const tier of ['mid', 'high']) {
    const n = groundCore.gridFor(tier);
    for (const leaf of leaves.slice(0, 3)) leafMesh.makeLeaf(spec, leaf, { n, field: f, tier });
    const t0 = now();
    for (const leaf of leaves) leafMesh.makeLeaf(spec, leaf, { n, field: f, tier });
    const ms = now() - t0;
    row.push(`${tier} (n ${n}) ${ms.toFixed(0)} ms, ${(ms / leaves.length).toFixed(1)} a leaf`);
  }
  if (spec.round) {
    const t0 = now();
    orbitMap.bakeOrbitMap(spec, { width: 512, height: 256 });
    row.push(`orbit map ${(now() - t0).toFixed(0)} ms`);
  }
  console.log('  ' + row.join(' · '));
}

const core = jobs.makeCore({ textures: new Map(blocks.TEXTURES.map((t, i) => [t, i])) });
const R = 6;
for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) core.handle({ type: 'chunk', key: `${cx},${cz}`, seed: 1234, cx, cz, priority: 0 });
const t0 = now();
let made = 0;
while (core.step()) made++;
const ms = now() - t0;
console.log(`minecraft: ${made} chunks made, lit and meshed in ${ms.toFixed(0)} ms, ${(ms / made).toFixed(1)} a chunk`);
