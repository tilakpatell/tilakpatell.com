// Publishes the hull kit's large files and pictures to the public bucket
// (tilak-assets, read at https://assets.tilakpatell.com), under new paths
// only: a key that is already there is never written again, whatever it
// holds (nothing on the bucket is overwritten or deleted, the owner's rule).
// Each file is read back from its public address and matched by size and
// sha256 before it is reported.
//
//   node --env-file=<the main checkout>/.env.local scripts/station-kit/publish.mjs <prefix> <file> … [--dry]
//
//   <prefix>  station-kit/hull/v1/<…> for the kit, audit/2026-12-17-space-stations/kit/ for pictures
//
// Prints a line a file (its public URL, bytes and sha256), and with --md a
// table for the coordination issue. The keys come from the environment
// (scripts/lib/bucket.mjs) and are never printed.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { bucketEnv, objectUrl, put, PUBLIC, NO_KEYS } from '../lib/bucket.mjs';

const BUCKET = 'tilak-assets';
const TYPES = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ktx2': 'image/ktx2' };
const CACHE = 'public, max-age=31536000, immutable';

const args = process.argv.slice(2);
const dry = args.includes('--dry'); const md = args.includes('--md');
const [prefix, ...files] = args.filter((a) => !a.startsWith('--'));
if (!prefix || !files.length || !/^(station-kit\/hull\/v1\/|audit\/2026-12-17-space-stations\/kit\/)/.test(prefix)) {
  throw new Error('usage: publish.mjs <station-kit/hull/v1/… | audit/2026-12-17-space-stations/kit/…> <file> …');
}
const env = bucketEnv();
if (!env && !dry) throw new Error(NO_KEYS);

const rows = [];
for (const file of files) {
  const body = await readFile(file);
  const sha = createHash('sha256').update(body).digest('hex');
  const key = `${prefix.replace(/\/?$/, '/')}${basename(file)}`;
  const url = `${PUBLIC}/${key}`;
  if (!dry) {
    const head = await env.fetch(objectUrl(BUCKET, key), { method: 'HEAD' });
    if (head.ok) {
      // (already there: never written again; say whether it is the same file)
      const back = Buffer.from(await (await fetch(url)).arrayBuffer());
      const same = createHash('sha256').update(back).digest('hex') === sha;
      console.log(`${same ? 'already there, the same' : 'ALREADY THERE, DIFFERENT: not written; give this file a new name'}  ${url}`);
      rows.push({ url, bytes: body.length, sha, note: same ? 'already there' : 'different file at this path: not written' });
      continue;
    }
    await put(env.fetch, BUCKET, key, body, { type: TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', cache: CACHE });
    const back = Buffer.from(await (await fetch(url, { cache: 'no-store' })).arrayBuffer());
    const ok = back.length === body.length && createHash('sha256').update(back).digest('hex') === sha;
    if (!ok) throw new Error(`${url}: read back ${back.length} bytes, not the file sent`);
  }
  rows.push({ url, bytes: body.length, sha, note: dry ? 'dry run' : 'published, read back and matched' });
  console.log(`${dry ? '(dry) ' : ''}${url}  ${body.length} bytes  sha256 ${sha}`);
}
if (md) {
  console.log('\n| file | bytes | sha256 |\n| --- | --- | --- |');
  for (const r of rows) console.log(`| [${basename(r.url)}](${r.url}) | ${r.bytes.toLocaleString('en-GB')} | \`${r.sha.slice(0, 16)}…\` |`);
}
