// The path film's pictures to the public bucket, each under a new path of its
// own: nothing there is overwritten or deleted (a key already present is
// skipped and said). The keys come from the environment (scripts/lib/bucket.mjs's
// keysOf: ACCESS_KEY and SECRET_ACCESS_KEY here), never printed.
//
//   node scripts/lib/path-film/publish.mjs <dir> <prefix>     e.g. lab/pf evidence/on-foot/path-film/2026-12-17/map-low
// Prints each file's public address.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assetBase, bucketEnv, list, put } from '../bucket.mjs';

const BUCKET = 'tilak-assets';
const TYPES = { jpg: 'image/jpeg', png: 'image/png', json: 'application/json' };

export async function publish(dir, prefix, env = process.env) {
  const b = bucketEnv(env);
  if (!b) throw new Error('no bucket keys: ACCESS_KEY and SECRET_ACCESS_KEY');
  const there = new Set((await list(b.fetch, BUCKET, `${prefix}/`)).files.map((f) => f.key));
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const ext = name.split('.').pop();
    if (!TYPES[ext]) continue;
    const key = `${prefix}/${name}`;
    if (there.has(key)) {
      console.log(`kept ${key} (already there)`);
    } else {
      await put(b.fetch, BUCKET, key, readFileSync(join(dir, name)), { type: TYPES[ext], cache: 'public, max-age=31536000, immutable' });
    }
    out.push(`${assetBase(env)}/${key}`);
    console.log(`${assetBase(env)}/${key}`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, prefix] = process.argv.slice(2);
  if (!dir || !prefix) throw new Error('publish.mjs <dir> <prefix>');
  await publish(dir, prefix);
}
