import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { reuseCompleteUpload } from './bf2web-upload-reuse.mjs';

const sha = (body) => createHash('sha256').update(body).digest('hex');
function upload() {
  const body = Buffer.from('menu');
  const manifest = { entries: [{ path: 'index.html', bytes: 3, sha256: sha('app') }] };
  const manifestBytes = Buffer.from(JSON.stringify(manifest));
  return { manifest, manifestBytes, publishedManifest: manifestBytes.toString(), id: 'x',
    listed: [{ key: 'sites/x/index.html', size: 3, sha256: sha('app') }, { key: 'sites/x/ui-data/screens.json', size: body.length }],
    uiEntries: [{ path: 'screens.json', bytes: body.length, sha256: sha(body) }],
    get: async () => ({ body }) };
}

describe('single-pass completed upload reuse', () => {
  it('reads UI bytes only after the manifest and existing digest results agree', async () => {
    const args = upload(), reads = [];
    const get = async (key) => { reads.push(key); return args.get(key); };
    expect(await reuseCompleteUpload({ ...args, get })).toBe(true);
    expect(reads).toEqual(['sites/x/ui-data/screens.json']);
  });

  it('falls through to the existing upload plan for absent markers, files or digests', async () => {
    const args = upload();
    const unread = async () => { throw new Error('should not read UI before export proof'); };
    for (const publishedManifest of [null, '{}']) {
      expect(await reuseCompleteUpload({ ...args, publishedManifest, get: unread })).toBe(false);
    }
    for (const listed of [[], args.listed.slice(1), args.listed.slice(0, 1),
      [{ ...args.listed[0], sha256: null }, args.listed[1]],
      [{ ...args.listed[0], sha256: sha('bad') }, args.listed[1]]]) {
      expect(await reuseCompleteUpload({ ...args, listed, get: unread })).toBe(false);
    }
  });

  it('refuses changed, missing or unreadable UI bytes even at the correct size', async () => {
    const args = upload();
    await expect(reuseCompleteUpload({ ...args, get: async () => ({ body: Buffer.from('xxxx') }) })).rejects.toThrow(/bytes differ/);
    await expect(reuseCompleteUpload({ ...args, get: async () => null })).rejects.toThrow(/bytes differ/);
    await expect(reuseCompleteUpload({ ...args, get: async () => { throw new Error('offline'); } })).rejects.toThrow('offline');
  });
});
