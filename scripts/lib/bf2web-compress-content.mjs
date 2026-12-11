// Reuse compression only within this invocation. Existing .br objects remain resume hints,
// never representatives: their quality and decoded content have not been verified here.
import { createHash } from 'node:crypto';
import { brotliCompress, constants } from 'node:zlib';
import { promisify } from 'node:util';

const brotli = promisify(brotliCompress);
const safePath = (path) => typeof path === 'string' && path.length > 0 && !path.startsWith('/') &&
  !path.includes('\\') && ![...path].some((character) => character.charCodeAt(0) < 32) && !path.split('/').some((part) => !part || part === '.' || part === '..');

export function validateCompressionEntries(entries) {
  if (!Array.isArray(entries)) throw new Error('compression entries must be an array');
  const paths = new Set();
  for (const e of entries) {
    if (!safePath(e?.path) || !Number.isSafeInteger(e?.bytes) || e.bytes < 0 || typeof e?.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(e.sha256)) {
      throw new Error(`invalid compression entry: ${JSON.stringify(e?.path)}`);
    }
    if (paths.has(e.path)) throw new Error(`duplicate compression entry: ${e.path}`);
    paths.add(e.path);
  }
}

export async function compressByContent({
  entries, existing = new Map(), force = false, quality = 9, pool = 4,
  read, write, publish, compress = brotli, onProgress = () => {},
}) {
  validateCompressionEntries(entries);
  if (!Number.isInteger(quality) || quality < 0 || quality > 11) throw new Error('Brotli quality must be an integer from 0 to 11');
  if (!Number.isSafeInteger(pool) || pool < 1) throw new Error('compression pool must be a positive integer');
  const sizes = new Map(entries.filter((e) => existing.has(e.path)).map((e) => [e.path, existing.get(e.path)]));
  const pending = entries.filter((e) => force || !sizes.has(e.path));
  const byContent = new Map();
  for (const e of pending) {
    // Every group uses these same Brotli settings and the same ten-percent threshold.
    const key = `${e.sha256}:${e.bytes}:${quality}:24:0.9`;
    if (!byContent.has(key)) byContent.set(key, []);
    byContent.get(key).push(e);
  }
  const groups = [...byContent.values()];
  let next = 0, done = 0, kept = 0;
  await Promise.all(Array.from({ length: Math.min(pool, groups.length) }, async () => {
    for (let group = groups[next++]; group; group = groups[next++]) {
      const representative = group[0];
      const body = await read(representative);
      if (body.length !== representative.bytes) throw new Error(`raw length differs from compression entry: ${representative.path}`);
      if (createHash('sha256').update(body).digest('hex') !== representative.sha256) throw new Error(`raw sha256 differs from compression entry: ${representative.path}`);
      const br = await compress(body, { params: {
        [constants.BROTLI_PARAM_QUALITY]: quality,
        [constants.BROTLI_PARAM_LGWIN]: 24,
        [constants.BROTLI_PARAM_SIZE_HINT]: body.length,
      } });
      const keep = br.length <= body.length * 0.9;
      const md5 = keep ? createHash('md5').update(br).digest('base64') : null;
      // One group retains its buffers until its aliases finish; each worker writes only
      // one body at a time. Verified representative bytes prove the emitted aliases,
      // not the current contents of each alias's uncompressed object in the bucket.
      for (const e of group) {
        if (keep) {
          await write(e, br, md5);
          sizes.set(e.path, br.length);
          kept++;
        }
        onProgress(++done, pending.length);
      }
    }
  }));
  // A partial alias group, failed GET/compression/PUT or callback must never publish
  // an encoding list. Failed runs can still resume their completed per-path copies.
  await publish(sizes);
  return { sizes, kept, done };
}
