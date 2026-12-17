// The ship PBR lane's desktop proof (scripts/desktop/proof.mjs script): every
// baked ship (the X-wing, the freighter, the Acclamator, the Death Star) shot
// by scripts/ship-shot.mjs at Ultra, 3,840 × 2,160: its stern and flank on the
// sunlit side, and its flank from the shade, each a JPEG under $OUT, drawn on
// the graphics chip (SHIP_SHOT_GPU). Run on a
// branch before the bakes and one after, the pairs are old beside new.
//
//   OUT=<dir> CHROME=<browser> BASE=<server> node scripts/ship-pbr-shots.mjs [kind …]

import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.OUT ?? join(here, '..', 'ship-pbr-shots');
mkdirSync(out, { recursive: true });
const kinds = process.argv.slice(2).length ? process.argv.slice(2) : ['xwing', 'freighter', 'acclamator', 'deathstar'];
let failed = 0;
for (const kind of kinds) {
  for (const side of ['lit', 'unlit']) {
    try {
      execFileSync(process.execPath, [join(here, 'ship-shot.mjs'), out, '--kind', kind, '--quality', 'ultra', '--name', `${kind}-${side}`, '--side', side, '--w', '3840', '--h', '2160', '--format', 'jpg'], { stdio: 'inherit', timeout: 9 * 60_000, env: { ...process.env, SHIP_SHOT_GPU: '1' } });
    } catch (e) {
      failed++;
      console.error(`${kind} ${side}: ${e.message.split('\n')[0]}`);
    }
  }
}
if (failed === kinds.length * 2) process.exit(1);
