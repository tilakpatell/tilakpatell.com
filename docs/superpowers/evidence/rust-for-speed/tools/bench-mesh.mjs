// Minecraft's mesher (src/components/minecraft/rules/mesher.js's
// meshSection) as it is against itself at an earlier commit, over six real
// 3 × 3s of generated chunks, lit as the worker lights them, and a chunk of
// every block at random: every byte checked the same, then timed in
// interleaved rounds. Then a chunk job as the worker runs it (made, lit and
// meshed: jobs.js's makeCore), over 9 × 9 patches, with this checkout's
// mesher: run it from each checkout for the whole job before and after.
//
//   node docs/superpowers/evidence/rust-for-speed/tools/bench-mesh.mjs [commit] [rounds]
//   (the commit defaults to 07faed9e, the mesher before 2026-12-08's)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { median, siteModules } from './vite.mjs';

const [rev = '07faed9e', roundsArg = '7'] = process.argv.slice(2);
const rounds = Number(roundsArg);
const FILE = 'src/components/minecraft/rules/mesher.js';
const old = execFileSync('git', ['show', `${rev}:${FILE}`], { encoding: 'utf8' }).replace(/from '\.\/([^']+)'/g, "from '/src/components/minecraft/rules/$1'");
const dir = mkdtempSync(join(tmpdir(), 'mesher-'));
writeFileSync(join(dir, 'mesher.js'), old);

const [now, was, chunk, worldgen, light, blocks, jobs] = await siteModules([
  `/${FILE}`,
  `/@fs${dir}/mesher.js`,
  '/src/components/minecraft/rules/chunk.js',
  '/src/components/minecraft/rules/worldgen.js',
  '/src/components/minecraft/rules/light.js',
  '/src/components/minecraft/rules/blocks.js',
  '/src/components/minecraft/rules/jobs.js',
]);
const textures = new Map(blocks.TEXTURES.map((t, i) => [t, i]));
const gen = worldgen.makeGenerator(1234);
const made = (cx, cz) => {
  const c = chunk.makeChunk(cx, cz);
  gen.generate(c);
  return c;
};
const SIDES = { nx: [-1, 0], px: [1, 0], nz: [0, -1], pz: [0, 1], nxnz: [-1, -1], pxnz: [1, -1], nxpz: [-1, 1], pxpz: [1, 1] };
const generated = [[0, 0], [3, -2], [7, 5], [-4, 9], [12, -11], [20, 20]].map(([cx, cz]) => {
  const c = made(cx, cz);
  const around = {};
  for (const [side, [dx, dz]] of Object.entries(SIDES)) around[side] = made(cx + dx, cz + dz);
  const lit = light.lightRegion(c, around);
  const nb = {};
  for (const side of Object.keys(around)) nb[side] = { ids: around[side].ids, state: around[side].state, light: lit.around[side], lit: true };
  return { centre: { cx, cz, ids: c.ids, state: c.state, light: lit.centre, lit: true }, nb };
});
let seed = 99;
const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
const random = (fill) => {
  const c = chunk.makeChunk(0, 0);
  c.state ??= new Uint8Array(c.ids.length);
  c.light = new Uint8Array(c.ids.length);
  for (let i = 0; i < c.ids.length; i++) {
    c.ids[i] = rnd() < fill ? Math.floor(rnd() * blocks.BLOCKS.length) : 0;
    c.state[i] = Math.floor(rnd() * 16);
    c.light[i] = Math.floor(rnd() * 256);
  }
  c.lit = true;
  return c;
};
const randomCase = { centre: random(0.5), nb: { nx: random(0.3), pz: random(0.7) } };

const PASSES = ['opaque', 'cutout', 'water'];
let sections = 0;
let vertices = 0;
for (const { centre, nb } of [...generated, randomCase])
  for (let s = 0; s < 16; s++) {
    const a = now.meshSection(centre, s, nb, { textures });
    const b = was.meshSection(centre, s, nb, { textures });
    for (const k of PASSES) {
      const same = !a[k] === !b[k] && (!a[k] || (a[k].count === b[k].count && a[k].data.every((v, i) => v === b[k].data[i])));
      if (!same) throw new Error(`section ${s}, ${k}: not the same`);
      vertices += b[k]?.count ?? 0;
    }
    sections++;
  }
console.log(`the same bytes: ${sections} sections, ${vertices} vertices`);

const meshAll = (m, list) => {
  const t = performance.now();
  for (const { centre, nb } of list) for (let s = 0; s < 16; s++) m.meshSection(centre, s, nb, { textures });
  return (performance.now() - t) / list.length;
};
for (const [name, list] of [['generated terrain', generated], ['every block at random', [randomCase]]]) {
  for (let w = 0; w < 3; w++) [was, now].forEach((m) => meshAll(m, list));
  const B = [];
  const A = [];
  for (let r = 0; r < rounds; r++) {
    B.push(meshAll(was, list));
    A.push(meshAll(now, list));
  }
  console.log(`${name}, a chunk's 16 sections: ${median(B).toFixed(2)} ms at ${rev}, ${median(A).toFixed(2)} ms now, ${(median(B) / median(A)).toFixed(2)}×`);
}

const patch = [];
for (let cz = -4; cz <= 4; cz++) for (let cx = -4; cx <= 4; cx++) patch.push([cx, cz]);
const J = [];
for (let r = 0; r < rounds + 2; r++) {
  const core = jobs.makeCore({ textures });
  const t = performance.now();
  for (const [cx, cz] of patch) {
    core.handle({ type: 'chunk', key: jobs.chunkKey(cx, cz), seed: 1000 + r, cx, cz, priority: 0 });
    core.run();
  }
  if (r >= 2) J.push((performance.now() - t) / patch.length);
}
console.log(`a chunk job (made, lit, meshed) with this checkout's mesher: ${median(J).toFixed(2)} ms`);
