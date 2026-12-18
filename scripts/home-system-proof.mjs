// The home system's proof on one run of the desktop's GPU (scripts/desktop/proof.mjs script --script
// home-system-proof): flying through the home system and the Home station from the map, with each phase's
// frame times and counts and what each stall over 50 ms was (scripts/home-system-perf.mjs --why), and the whole
// Home station from outside with its hangar under it and the ship beside it (its `outside`), then the Falcon landed in the Home hangar and the bay
// across to its mouth (scripts/home-stations-shots.mjs --views bay --third), at Ultra and Low, at 3840 × 2160.
// Every picture goes under OUT, as the desktop's runner collects them.
//
//   node scripts/home-system-proof.mjs [--size 3840x2160] [--quality ultra,low]
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const size = opt('size', '3840x2160');
const quality = opt('quality', 'ultra,low');
const out = process.env.OUT ?? 'lab/home-system-proof';
const here = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url));
const run = (script, more) => {
  // (with the parent's own node flags: on the desktop that is the proof's hook, `--import proof-hook.mjs`, which moves
  // each browser onto the chip and records its renderer; a child without it draws in software and the run fails)
  const r = spawnSync(process.execPath, [...process.execArgv, here(script), ...more], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) throw new Error(`${script} ended ${r.status}`);
};
run('home-system-perf.mjs', ['--quality', quality, '--size', size, '--shots', '--drawn', '--why', '--out', join(out, 'system')]);
run('home-stations-shots.mjs', ['--tag', 'after', '--station', 'home', '--quality', quality, '--views', 'bay', '--third', '--ship', 'falcon', '--size', size, '--out', join(out, 'hangar')]);
