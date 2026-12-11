// Shared upload verification for publish and the uploader's single-pass reuse.
// A manifest marker alone never proves the current contents of its objects.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { rulebookProblems } from './bf2web-site.mjs';
import { uiDataBrotli, uiDataFiles } from './bf2web-ui-files.mjs';

const need = (ok, reason) => { if (!ok) throw new Error(`bf2web-publish: ${reason}`); };
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function readRulebooks(directory) {
  const entries = uiDataFiles(directory).map((path) => {
    const bytes = readFileSync(join(directory, path));
    if (path.endsWith('.json')) JSON.parse(bytes.toString('utf8'));
    return { path, bytes: bytes.length, sha256: digest(bytes) };
  });
  const problems = rulebookProblems(entries.map((entry) => ({ key: entry.path })));
  need(problems.length === 0, problems.join('; '));
  return { entries, sha256: digest(JSON.stringify(entries)) };
}

// The local rulebook a published ui-data object stands for: the one at its own path, or, for <path>.br, the rulebook whose brotli
// copy the uploader keeps beside it (scripts/lib/bf2web-ui-files.mjs uiDataBrotli + brotliCopy: the backdrop's *.tone.bin). r1076's
// publish (run 44671253799, 19 Nov) was the first with .bin rulebooks, and its 18 *.tone.bin.br copies matched no local path.
export function publishedRulebook(entries, prefix, key) {
  if (typeof key !== 'string' || !key.startsWith(prefix)) return null;
  const path = key.slice(prefix.length), own = entries.find((row) => row.path === path);
  if (own) return { entry: own, brotli: false };
  const base = path.endsWith('.br') ? path.slice(0, -3) : null;
  const of = base && uiDataBrotli(base) ? entries.find((row) => row.path === base) : null;
  return of ? { entry: of, brotli: true } : null;
}

// What a build's bucket prefix already holds of its ui-data must be this folder's: every object is a local rulebook at its size and
// bytes, or the brotli copy of one whose decoded bytes are that rulebook's. objects: [{ key, size }]; get(key) -> { body } or null.
export async function verifyPublishedRulebooks(entries, prefix, objects, get) {
  for (const previous of objects) {
    const found = publishedRulebook(entries, prefix, previous.key);
    need(found && (found.brotli || found.entry.bytes === previous.size), 'the published rulebook selection differs');
    const object = await get(previous.key);
    let bytes = object?.body ?? null;
    if (bytes && found.brotli) { try { bytes = brotliDecompressSync(bytes); } catch { bytes = null; } }
    need(bytes && digest(bytes) === found.entry.sha256, 'published rulebook bytes differ');
  }
}

// Reuse a completed upload after the same digest HEAD checks as the uploader.
// The manifest alone is not a receipt: an interrupted overwrite can leave the
// old manifest beside different files of the same size. A missing digest runs
// the repair uploader; a complete upload avoids resending/compressing its UI.
export function uploadAlreadyComplete({ manifest, id, listed, uiEntries = [] }) {
  const objects = new Map(listed.map((f) => [f.key, f]));
  const short = manifest.entries.filter((e) => {
    const remote = objects.get(`sites/${id}/${e.path}`);
    return !remote || remote.size !== e.bytes || !/^[0-9a-f]{64}$/.test(e.sha256 ?? '') || remote.sha256 !== e.sha256;
  }).map((e) => e.path);
  // UI files sit outside the export manifest. This checks their completeness;
  // reuseCompleteUpload separately verifies each existing UI object's bytes.
  for (const e of uiEntries) {
    const path = `ui-data/${e.path}`;
    if (objects.get(`sites/${id}/${path}`)?.size !== e.bytes) short.push(path);
    // Brotli copies are optional: the uploader omits them below 10% savings.
    // Any copy that exists is decoded and verified along with its raw file.
  }
  return { complete: short.length === 0, short };
}

// Consume the uploader's existing HEAD results; never issue a second pass.
// Rulebooks are outside the export manifest and require their own byte proof.
export async function reuseCompleteUpload({ manifest, manifestBytes, publishedManifest, id, listed, uiEntries, get }) {
  if (!publishedManifest || digest(Buffer.from(publishedManifest)) !== digest(manifestBytes)) return false;
  if (!uploadAlreadyComplete({ manifest, id, listed, uiEntries }).complete) return false;
  const prefix = `sites/${id}/ui-data/`;
  await verifyPublishedRulebooks(uiEntries, prefix, listed.filter((entry) => entry.key.startsWith(prefix)), get);
  return true;
}
