#!/usr/bin/env node
// The worlds visitors have asked to be baked in full (cloudflare/bakeAsk.js
// writes one object a world under astra/bake-asks/ in the private bucket),
// for the desktop's bake job: list them, and clear one once its world is
// baked and on the public bucket.
//
//   node --env-file=.env.local scripts/bake-asks.mjs            the addresses asked for, oldest first
//   node --env-file=.env.local scripts/bake-asks.mjs --done <address>
//
// R2's keys come from the environment (scripts/lib/bucket.mjs's keysOf),
// never printed. Nothing walks the bucket on a schedule: the job runs it
// when it is about to bake.
import { pathToFileURL } from 'node:url';
import { bucketEnv, list, remove, NO_KEYS } from './lib/bucket.mjs';
import { ASKS, isAddress } from '../cloudflare/bakeAsk.js';

export const BUCKET = 'bf2017-assets';

// The addresses in a listing of the asks' prefix, each once, in key order.
export function addressesOf(files) {
  return [...new Set(files.map((f) => f.key.slice(ASKS.length)).filter(isAddress))].sort();
}

export async function asked(fetchImpl) {
  const { files } = await list(fetchImpl, BUCKET, ASKS);
  return addressesOf(files);
}

export async function done(fetchImpl, address) {
  if (!isAddress(address)) throw new Error(`Not a world's address: ${address}`);
  await remove(fetchImpl, BUCKET, ASKS + address);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bucket = bucketEnv();
  if (!bucket) { console.error(NO_KEYS); process.exit(1); }
  const at = process.argv.indexOf('--done');
  if (at > 0) { await done(bucket.fetch, process.argv[at + 1]); console.log('cleared', process.argv[at + 1]); }
  else for (const a of await asked(bucket.fetch)) console.log(a);
}
