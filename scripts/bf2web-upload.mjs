// Uploads an exported bf2-web play site to the private bucket as sites/<build>/ (docs/decisions/2026-10-28-bf2web-
// pipeline.md). A file the previous build has byte for byte (the manifests' sha256) is copied inside R2, not sent
// again: a new build of the engine is some 100 MB to send, not the whole 2.2 GB. A file already there with the manifest's
// size and sha256 (its x-amz-meta-sha256, written by every PUT here and read back by HEAD) is skipped, so an upload cut off
// is run again from where it stopped; one at that size with other or unrecorded bytes is sent again. The manifest goes last: its presence is what says
// the build is whole (scripts/bf2web-adopt.mjs). The site's rulebooks, when the export has them beside it, go to
// sites/<build>/ui-data/.
//
//   node --env-file=.env.local scripts/bf2web-upload.mjs <site dir> --build <id> [--previous <id>] [--ui-data <dir>] [--dry]
//     --previous: the build to copy from (default: the one src/data/bf2web/play.json names)
//     --reuse-complete: publish can reuse a matching manifest, verified export
//       digests and complete byte-checked UI without resending/compressing it.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { brotliCopy, uiDataBrotli, uiDataFiles, uiDataLeftOut, verifyUiData } from './lib/bf2web-ui-files.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePath, objectUrl } from './lib/bucket.mjs';
import { BUCKET, open } from './lib/bf2web-r2.mjs';
import { contractProblems, uploadPlan } from './lib/bf2web-site.mjs';
import { attemptUpload, completeUploadResponse, copyUploadHeaders, shaHeader, withRecordedShas } from './lib/bf2web-upload-response.mjs';
import { readRulebooks, reuseCompleteUpload } from './lib/bf2web-upload-reuse.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const dir = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const id = option('--build');
const dry = args.includes('--dry');
if (!dir || !id || !/^[A-Za-z0-9._-]+$/.test(id)) throw new Error('usage: bf2web-upload.mjs <site dir> --build <id> [--previous <id>] [--ui-data <dir>] [--dry]');

const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const problems = contractProblems(manifest);
if (problems.length) throw new Error(`the site at ${dir} breaks the contract:\n  - ${problems.join('\n  - ')}`);

const r2 = open();
// (BF2WEB_PREVIOUS: the workflow's publish input previous, for a re-publish of a build whose files are mostly up already)
const previousId = option('--previous') || process.env.BF2WEB_PREVIOUS || JSON.parse(readFileSync(join(ROOT, 'src/data/bf2web/play.json'), 'utf8')).build;
const previous = previousId && previousId !== id ? await r2.json(`sites/${previousId}/manifest.json`) : null;
const prefix = `sites/${id}/`;
const previousPrefix = previous ? `sites/${previousId}/` : null;
const [listed, previousExisting] = await Promise.all([r2.files(prefix), previousPrefix ? r2.files(previousPrefix) : []]);
// A key already there at the manifest's size: its recorded sha256 (HEAD, eight at a time), so the plan skips it only when the bytes
// are the same; a HEAD that fails leaves it unrecorded, and it is sent again.
const bytesByKey = new Map(manifest.entries.map((e) => [prefix + e.path, e.bytes]));
const existing = await withRecordedShas(listed, bytesByKey, (key) => r2.fetch(objectUrl(BUCKET, key), { method: 'HEAD' }));
if (existing.asked) console.log(`${id}: ${existing.asked} keys already there at their size, ${existing.failed} unread (sent again)`);
const plan = uploadPlan(manifest, { prefix, previous, previousPrefix, existing, previousExisting });
const uiDir = option('--ui-data');
if (args.includes('--reuse-complete') && uiDir && existsSync(uiDir)) {
  const complete = await reuseCompleteUpload({ manifest, manifestBytes: readFileSync(join(dir, 'manifest.json')),
    publishedManifest: await r2.text(`${prefix}manifest.json`), id, listed: existing,
    uiEntries: readRulebooks(uiDir).entries, get: (key) => r2.binding.get(key) });
  if (complete) {
    console.log(`${id}: manifest and export digests match; complete UI bytes verified: upload skipped`);
    process.exit(0);
  }
}
// (a ui-data file of a kind that does not go up is named, not dropped in silence: 16 Nov 2026, the backdrop tone data)
if (uiDir && existsSync(uiDir)) for (const f of uiDataLeftOut(uiDir)) console.log(`ui-data left out (not a kind that goes up): ${f}`);
if (uiDir && existsSync(uiDir)) for (const f of uiDataFiles(uiDir)) plan.splice(-1, 0, { action: 'put', key: `${prefix}ui-data/${f}`, file: join(uiDir, f) });
// (and an octet-stream file's brotli copy <path>.br, made as it is sent, for the Worker to answer a br client with: cloudflare/play.js
// buildUiData; 16 Nov, the backdrop tone data went out whole, 8.3 and 16.6 MB a view)
if (uiDir && existsSync(uiDir)) for (const f of uiDataFiles(uiDir).filter(uiDataBrotli)) plan.splice(-1, 0, { action: 'put', key: `${prefix}ui-data/${f}.br`, file: join(uiDir, f), brotli: true });

const count = (a) => plan.filter((p) => p.action === a).length;
const bytesOf = (p) => manifest.entries.find((e) => e.path === p.path)?.bytes ?? 0;
const shaOf = (p) => manifest.entries.find((e) => e.path === p.path)?.sha256 ?? null;
console.log(`${id}: ${count('put')} to send (${Math.round(plan.filter((p) => p.action === 'put').reduce((n, p) => n + bytesOf(p), 0) / 1e6)} MB), ${count('copy')} copied from ${previousId ?? 'none'}, ${count('skip')} already there`);
if (dry) process.exit(0);

// A large file goes up as an S3 multipart upload in 16 MB parts, each part with attemptUpload's tries: one 188 MB PUT
// (r1057's cooked-programs.json) had its connection reset on every attempt, sent alone or among the pool's streams.
const PART = 5 * 1024 * 1024;
async function sendMultipart(p) {
  const url = objectUrl(BUCKET, p.key);
  const body = readFileSync(p.file ?? join(dir, p.path));
  const created = await attemptUpload(`create ${p.key}`, async () => {
    const r = await r2.fetch(`${url}?uploads`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', ...shaHeader(shaOf(p)) } });
    const text = await r.text();
    if (!r.ok) throw new Error(`HTTP ${r.status} ${text.slice(0, 200)}`);
    const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(text)?.[1];
    if (!uploadId) throw new Error('CreateMultipartUpload returned no UploadId');
    return uploadId;
  });
  const parts = [];
  for (let n = 1, at = 0; at < body.length; n++, at += PART) {
    const chunk = body.subarray(at, Math.min(at + PART, body.length));
    const etag = await attemptUpload(`part ${n} of ${p.key}`, async () => {
      const r = await r2.fetch(`${url}?partNumber=${n}&uploadId=${encodeURIComponent(created)}`, {
        method: 'PUT', body: chunk, headers: { 'content-md5': createHash('md5').update(chunk).digest('base64') },
      });
      const text = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status} ${text.slice(0, 200)}`);
      const e = r.headers.get('etag');
      if (!e) throw new Error('UploadPart returned no ETag');
      return e;
    });
    parts.push(`<Part><PartNumber>${n}</PartNumber><ETag>${etag}</ETag></Part>`);
    if (n % 8 === 0) console.log(`  ${p.key}: part ${n} of ${Math.ceil(body.length / PART)} sent`);
  }
  await attemptUpload(`complete ${p.key}`, async () => {
    const r = await r2.fetch(`${url}?uploadId=${encodeURIComponent(created)}`, {
      method: 'POST', body: `<CompleteMultipartUpload>${parts.join('')}</CompleteMultipartUpload>`, headers: { 'content-type': 'application/xml' },
    });
    const text = await r.text();
    if (!r.ok || /<Error>/.test(text)) throw new Error(`HTTP ${r.status} ${text.slice(0, 200)}`);
  });
}

async function send(p) {
  if (p.action === 'skip') return;
  const url = objectUrl(BUCKET, p.key);
  if (p.brotli) {
    // (a copy that would save less than a tenth is not put: the Worker then sends the file itself)
    const body = await brotliCopy(readFileSync(p.file));
    if (!body) return;
    await attemptUpload(`put ${p.key}`, async () => {
      const r = await r2.fetch(url, { method: 'PUT', body, headers: { 'content-md5': createHash('md5').update(body).digest('base64'), 'content-type': 'application/octet-stream' } });
      await completeUploadResponse(r, { copy: false });
    });
    return;
  }
  const init =
    p.action === 'copy'
      ? { method: 'PUT', headers: copyUploadHeaders(`/${BUCKET}/${encodePath(p.from)}`, p.replaceMetadata, shaOf(p)) }
      : (() => {
          const body = readFileSync(p.file ?? join(dir, p.path));
          return { method: 'PUT', body, headers: { 'content-md5': createHash('md5').update(body).digest('base64'), 'content-type': 'application/octet-stream', ...shaHeader(shaOf(p)) } };
        })();
  await attemptUpload(`${p.action} ${p.key}`, async () => {
    const r = await r2.fetch(url, init);
    await completeUploadResponse(r, { copy: p.action === 'copy' });
  });
}

const last = plan.pop();
let done = 0;
// Large files go first, one at a time with the rest of the link to themselves: sent among 7 other streams, a 100+ MB
// PUT has its connection reset (r1057's 188 MB cooked-programs.json, UND_ERR_SOCKET on every try), and one file that
// fails its attempts ends the run. Each gets up to three rounds of attemptUpload's tries.
const LARGE = 6e6;
const sizeOf = (p) => (p.action === 'put' ? (p.path ? bytesOf(p) : 0) : 0);
for (const p of plan.filter((q) => sizeOf(q) > LARGE)) {
  for (let round = 1; ; round++) {
    try { await sendMultipart(p); break; } catch (error) { if (round === 10) throw error; await new Promise((r) => setTimeout(r, 5000 * round)); console.log(`  ${p.key}: ${error.message}, again`); }
  }
  done++;
  console.log(`  large ${p.key} (${Math.round(sizeOf(p) / 1e6)} MB) sent`);
}
const queue = plan.filter((q) => !(sizeOf(q) > LARGE));
// Copies in a pool of their own. A copy (PUT with x-amz-copy-source) carries no body: one small request, the bytes move inside R2.
// The four-stream limit below is for bodies (connections reset with more, r1057); held to it, r1072's 29,090 copies took 78 of the
// run's 88 minutes at about 6.4 a second. BF2WEB_COPY_STREAMS (the workflow's copy_streams input, default 32) sets the copy pool;
// 4 is the old behaviour exactly (one pool of four for copies and puts alike). Same tries per object, the manifest still last.
const COPY_STREAMS = Math.max(1, Math.floor(Number(process.env.BF2WEB_COPY_STREAMS ?? 32)) || 32);
const lane = (items) => async () => {
  for (let p = items.shift(); p; p = items.shift()) {
    for (let round = 1; ; round++) {
      try { await send(p); break; } catch (error) { if (round === 6) throw error; await new Promise((r) => setTimeout(r, 3000 * round)); console.log(`  ${p.key}: ${error.message}, again`); }
    }
    if (++done % 250 === 0) console.log(`  ${done} of ${plan.length}`);
  }
};
const copies = COPY_STREAMS === 4 ? [] : queue.filter((q) => q.action === 'copy');
const copySet = new Set(copies), rest = queue.filter((q) => !copySet.has(q));
console.log(`  ${copies.length} copies on ${COPY_STREAMS} streams, ${rest.length} others on 4`);
await Promise.all([
  // Four streams for bodies, each file with up to three rounds of attemptUpload's tries: r1057's run lost a 1 MB file to
  // three resets in a row once the large ones were up.
  ...Array.from({ length: 4 }, lane(rest)),
  ...Array.from({ length: copies.length ? COPY_STREAMS : 0 }, lane(copies)),
]);
// (before the manifest: the build's ui-data is all in the bucket at its sizes, and one file of each kind answers; else no manifest is written,
// and the build is not complete. lib/bf2web-ui-files.mjs verifyUiData)
if (uiDir && existsSync(uiDir)) {
  const local = uiDataFiles(uiDir).map((path) => ({ path, size: statSync(join(uiDir, path)).size }));
  const at = `${prefix}ui-data/`;
  const remote = (await r2.files(at)).map((f) => ({ key: f.key.slice(at.length), size: f.size }));
  const check = await verifyUiData(local, remote, async (key) => (await r2.fetch(objectUrl(BUCKET, key), { method: 'HEAD' })).status, prefix);
  console.log(`${id}: ui-data in the bucket: ${check.inBucket} of ${check.local}; HEAD of one ${check.probed.join(', ')}`);
  if (check.problems.length) throw new Error(`${id}: ui-data incomplete, the manifest is not written: ${check.problems.join('; ')}`);
}
await send(last);
console.log(`${id}: uploaded, its manifest last`);
