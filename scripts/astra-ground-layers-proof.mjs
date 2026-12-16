// The ground in layers lane's measure, in one desktop job: scripts/astra-cover-proof.mjs's four
// layers-<kind> subjects one after the other (temperate, dry, ice, airless), each world as the site
// draws it against every switch on, from 2 km, 200 m, 20 m and 2 m, on Ultra and Low, plus on foot.
// Each subject writes under OUT/<subject>/ (its pictures and result.json).
//
//   node scripts/astra-ground-layers-proof.mjs [KINDS=temperate,dry,ice,airless] [SIDES=old,new] [SIZE=3840x2160] [FRAMES=12]
//   on the desktop: node scripts/desktop/proof.mjs script --ref <branch> --script astra-ground-layers-proof --serve none
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const KINDS = ['temperate', 'dry', 'ice', 'airless'];
// the four heights, and standing: orbit and the second place are left to a subject run alone (the job's 40 minutes)
export const ANGLES = ['from-2km', 'from-200m', 'from-20m', 'from-2m', 'on-foot'];

/** The runs, one per kind: the subject, its folder and the settings it is given. */
export function runsOf(env = {}) {
  const kinds = (env.KINDS ?? KINDS.join(',')).split(',').filter(Boolean);
  for (const k of kinds) if (!KINDS.includes(k)) throw new Error(`no such kind: ${k} (one of ${KINDS.join(', ')})`);
  const out = env.OUT ?? join(ROOT, 'lab/astra-ground-layers-proof');
  return kinds.map((k) => ({
    subject: `layers-${k}`,
    env: { ONLY: ANGLES.join(','), FRAMES: env.FRAMES ?? '12', SIDES: env.SIDES ?? 'old,new', OUT: join(out, `layers-${k}`), ...(env.SIZE ? { SIZE: env.SIZE } : {}) },
  }));
}

/** A run's node arguments: this process's own flags first (the desktop's --import of its hook), then the script. */
export const childArgs = (execArgv, subject) => [...execArgv, join(ROOT, 'scripts/astra-cover-proof.mjs'), subject];

function main() {
  let failed = 0;
  for (const run of runsOf(process.env)) {
    mkdirSync(run.env.OUT, { recursive: true });
    console.log(`--- ${run.subject}`);
    // (the node flags this one was started with go to each run: on the desktop they carry the proof's hook,
    // which puts the browser on the graphics chip and records its renderer; without them nothing draws)
    const r = spawnSync(process.execPath, childArgs(process.execArgv, run.subject), { stdio: 'inherit', env: { ...process.env, ...run.env } });
    if (r.status !== 0) { failed += 1; console.error(`${run.subject}: exit ${r.status}`); }
  }
  // a world that failed to draw is reported, and the others' pictures are kept
  if (failed) process.exit(1);
}

if (!process.env.VITEST) main();
