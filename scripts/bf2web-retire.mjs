// After a deploy, the files of the builds it stopped serving, deleted from the private bucket
// (docs/decisions/2026-12-26-the-site-keeps-two-battlefront-builds.md). Adoption keeps the live build and the one it
// replaced, and names the others in src/data/bf2web/play.json's retiredBuilds (scripts/lib/bf2web-site.mjs); this empties
// those builds' folders, sites/<build>/, and nothing else: a build play.json does not name (one going up, one not adopted
// yet) is only ever left alone, and so is a retired one written to in the last day (it may be going up again).
//
//   node --env-file=.env.local scripts/bf2web-retire.mjs            says what it would delete
//   node --env-file=.env.local scripts/bf2web-retire.mjs --delete   deletes it (deploy.yml, once the new Worker answers)
//
// R2 has no undo. Exit 0 when done or nothing is to do, 1 when the bucket would not delete something (the next deploy asks again).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from './lib/bf2web-r2.mjs';
import { removable } from './lib/bf2web-site.mjs';

export const DAY = 24 * 60 * 60 * 1000;

export async function retire(play, r2, { remove = false, log = console.log, now = Date.now } = {}) {
  const done = { removed: 0, bytes: 0, waiting: [], failed: [] };
  for (const id of removable(play)) {
    const prefix = `sites/${id}/`;
    const files = await r2.files(prefix);
    if (!files.length) continue;
    const stray = files.find((f) => !f.key.startsWith(prefix));
    if (stray) throw new Error(`${stray.key} is outside ${prefix}: nothing deleted`);
    const bytes = files.reduce((n, f) => n + f.size, 0), said = `${id}: ${files.length} files, ${(bytes / 1e9).toFixed(1)} GB`;
    // (a file with no date reads as new: nothing is deleted on a guess)
    if (!files.every((f) => now() - Date.parse(f.modified) >= DAY)) { done.waiting.push(id); log(`${said}, written to in the last day: left for a later deploy`); continue; }
    if (!remove) { log(`${said}, would be deleted (--delete)`); continue; }
    const kept = new Set(await r2.removeAll(files.map((f) => f.key)));
    if (kept.size) done.failed.push(id);
    done.removed += files.length - kept.size;
    done.bytes += files.reduce((n, f) => n + (kept.has(f.key) ? 0 : f.size), 0);
    log(kept.size ? `${said}: ${kept.size} would not delete` : `${said}, deleted`);
  }
  return done;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const play = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src/data/bf2web/play.json'), 'utf8'));
  const done = await retire(play, open(), { remove: process.argv.includes('--delete') });
  console.log(`${done.removed} files deleted, ${(done.bytes / 1e9).toFixed(1)} GB; the site keeps ${[play.build, ...Object.keys(play.retainedBuilds ?? {}), ...Object.keys(play.stagedBuilds ?? {})].join(', ')}`);
  if (done.failed.length) { console.error(`not whole: ${done.failed.join(', ')}`); process.exit(1); }
}
