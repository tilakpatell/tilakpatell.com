// The sea's old-and-new pair from the judge's own cameras: Astra as the
// visitor draws it (every elevation off), then with `sea-optics` on, from the
// same world, cameras and clock (scripts/astra-judge.mjs both times).
// Made for the desktop's proof job (scripts/desktop/proof.mjs script
// --script sea-proof): it copies each picture into OUT as
// <world>.<quality>-<view>-<time>.<old|new>.<ext>, so a sheet's groups are
// one name apart. Off the desktop OUT defaults to lab/sea-proof.
//   node scripts/sea-proof.mjs [WORLD=pelara-ocean] [SIZE=3840x2160] [SHOTS=ultra-foot-noon,…]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = process.env.OUT || join(ROOT, 'lab/sea-proof');
const WORLD = process.env.WORLD || 'pelara-ocean';
const SIZE = process.env.SIZE || '3840x2160';
// orbit, 60 km, flight at 2 km, a person on the shore; noon and dusk; Low once from the shore and the air
const SHOTS = process.env.SHOTS || 'ultra-orbit-noon,ultra-high-noon,ultra-low-noon,ultra-foot-noon,ultra-low-dusk,ultra-foot-dusk,low-low-noon,low-foot-noon';
const JUDGE = join(ROOT, 'scripts/astra-judge.mjs');

mkdirSync(OUT, { recursive: true });
const runs = [
  { tag: 'old', out: 'lab/sea-proof-runs/old', elevate: [] },
  { tag: 'new', out: 'lab/sea-proof-runs/new', elevate: ['--elevate', 'sea-optics'] },
];
let failed = 0;
for (const r of runs) {
  const args = [JUDGE, '--only', WORLD, '--size', SIZE, '--shots', SHOTS, '--jobs', '1', '--out', r.out, ...r.elevate];
  console.log('sea-proof', r.tag, args.slice(1).join(' '));
  const run = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: process.env });
  if (run.status !== 0) failed++;
  const dir = join(ROOT, r.out, WORLD);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    const m = f.match(/^(.+)\.(jpg|png)$/);
    if (m) copyFileSync(join(dir, f), join(OUT, `${WORLD}.${m[1]}.${r.tag}.${m[2]}`));
  }
  copyFileSync(join(dir, 'shots.json'), join(OUT, `${WORLD}.shots.${r.tag}.json`));
}
process.exit(failed ? 1 : 0);
