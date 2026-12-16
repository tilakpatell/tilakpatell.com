// The light bench's heavier set, for the owner's desktop (scripts/desktop/proof.mjs script --script light-bench):
// the spheres, the shadow plate and the four ships at 1,280 × 720, 256 samples, every map at up to 4,096, the
// real-time paths on the real GPU. Pictures and report.json under process.env.OUT; the dev server is the
// proof's (BASE), the browser its (CHROME).
//
//   node scripts/light-bench.mjs [--only xwing,spheres] [--paths universe,galaxy]

import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.argv.push('--desktop');
const bench = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), 'light', 'bench.mjs')).href);
await bench.main();
