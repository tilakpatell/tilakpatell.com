// The water lane's proof: Astra's sea from orbit, from 1 km over the sea looking at the coast, from
// 20 m over the shallows looking at the shore, and on the beach at eye height looking out to sea, at
// noon on Ultra and Low and at dusk on Ultra (scripts/lib/judge-run.mjs's waterPlan, placed by
// scripts/astra-judge/host.js's `coast`). Made for the desktop's proof job:
//   node scripts/desktop/proof.mjs script --ref <branch> --script astra-water-proof --args "WORLDS=pelara-ocean"
// It copies each picture into OUT as <world>.<tag>.<quality>-<view>-<time>.<ext>, so a sheet's groups are
// one name apart, with each world's shots.json beside them. Off the desktop OUT defaults to lab/water-proof.
//   WORLDS=pelara-ocean,superearth-ocean   worlds of scripts/astra-judge/worlds.json (default pelara-ocean)
//   SIZE=3840x2160                         the canvas (default the owner's proof size)
//   ELEVATE=sea-spectrum                   Astra's switches for the run (none by default: what visitors see)
//   TAG=before                             the name's tag (default: the switches, or "main")
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = process.env.OUT || join(ROOT, 'lab/water-proof');
const WORLDS = (process.env.WORLDS || 'pelara-ocean').split(',').filter(Boolean);
const SIZE = process.env.SIZE || '3840x2160';
const ELEVATE = process.env.ELEVATE || '';
const TAG = process.env.TAG || (ELEVATE ? ELEVATE.replace(/,/g, '+') : 'main');
const RUN = join(ROOT, 'lab/water-proof-runs', TAG);

mkdirSync(OUT, { recursive: true });
const args = [join(ROOT, 'scripts/astra-judge.mjs'), '--plan', 'water', '--only', WORLDS.join(','), '--size', SIZE, '--jobs', '1', '--out', RUN, ...(ELEVATE ? ['--elevate', ELEVATE] : [])];
console.log('astra-water-proof', args.slice(1).join(' '));
const r = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: ROOT });
let copied = 0;
for (const w of WORLDS) {
  const dir = join(RUN, w);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    const to = f === 'shots.json' ? `${w}.${TAG}.shots.json` : `${w}.${TAG}.${f}`;
    copyFileSync(join(dir, f), join(OUT, to));
    if (f !== 'shots.json') copied++;
  }
}
console.log(`astra-water-proof: ${copied} pictures in ${OUT}`);
if (r.status !== 0 || copied === 0) process.exit(1);
