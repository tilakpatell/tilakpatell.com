import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
import { setImmediate as settle } from 'node:timers/promises';
import { compressByContent, validateCompressionEntries } from './bf2web-compress-content.mjs';

const digest = (body) => createHash('sha256').update(body).digest('hex');
const entry = (path, body) => ({ path, bytes: body.length, sha256: digest(body) });
const data = Buffer.alloc(1024, 7);
const aliases = () => [entry('scene/a.pixels', data), entry('scene-cloudy/a.pixels', data)];
const options = (over = {}) => ({
  entries: aliases(), read: vi.fn(async () => data), write: vi.fn(async () => {}), publish: vi.fn(async () => {}),
  compress: vi.fn(async () => Buffer.alloc(100)), ...over,
});

describe('Brotli copies shared by verified content within one run', () => {
  it('reads and compresses once but writes every missing alias with the same bytes and MD5', async () => {
    const o = options(), progress = [];
    const r = await compressByContent({ ...o, onProgress: (done, total) => progress.push([done, total]) });
    expect(o.read).toHaveBeenCalledTimes(1);
    expect(o.read).toHaveBeenCalledWith(o.entries[0]);
    expect(o.compress).toHaveBeenCalledTimes(1);
    expect(o.compress.mock.calls[0][1].params).toEqual({
      [constants.BROTLI_PARAM_QUALITY]: 9,
      [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    });
    expect(o.write).toHaveBeenCalledTimes(2);
    const first = o.write.mock.calls[0], second = o.write.mock.calls[1];
    expect(first[1]).toBe(second[1]);
    expect(first[2]).toBe(createHash('md5').update(first[1]).digest('base64'));
    expect(second[2]).toBe(first[2]);
    expect(first[0].path).toBe('scene/a.pixels');
    expect(second[0].path).toBe('scene-cloudy/a.pixels');
    expect(progress).toEqual([[1, 2], [2, 2]]);
    expect(r.kept).toBe(2);
    expect([...r.sizes]).toEqual(o.entries.map((e) => [e.path, 100]));
    expect(o.publish).toHaveBeenCalledTimes(1);
    expect(o.publish).toHaveBeenCalledWith(r.sizes);
    expect(o.publish.mock.invocationCallOrder[0]).toBeGreaterThan(o.write.mock.invocationCallOrder[1]);
  });

  it('does not group different hashes of the same size', async () => {
    const other = Buffer.alloc(data.length, 8), entries = [entry('a.res', data), entry('b.res', other)];
    const o = options({ entries, read: vi.fn(async (e) => e.path === 'a.res' ? data : other) });
    await compressByContent(o);
    expect(o.read).toHaveBeenCalledTimes(2);
    expect(o.compress).toHaveBeenCalledTimes(2);
  });

  it('keeps same hashes with different lengths separate and rejects the bad representative', async () => {
    const entries = aliases(); entries[1].bytes++;
    const o = options({ entries, pool: 1 });
    await expect(compressByContent(o)).rejects.toThrow(/length/);
    expect(o.read).toHaveBeenCalledTimes(2);
    expect(o.publish).not.toHaveBeenCalled();
  });

  it.each([
    ['size', Buffer.alloc(data.length - 1, 7), /length/],
    ['hash', Buffer.alloc(data.length, 8), /sha256/],
  ])('rejects a representative with the wrong %s before compression or writes', async (_name, body, error) => {
    const o = options({ read: vi.fn(async () => body) });
    await expect(compressByContent(o)).rejects.toThrow(error);
    expect(o.compress).not.toHaveBeenCalled();
    expect(o.write).not.toHaveBeenCalled();
    expect(o.publish).not.toHaveBeenCalled();
  });

  it.each([
    { path: '../a' }, { path: 'a//b' }, { path: '/a' }, { path: 'a\\b' }, { path: '' },
    { path: 'a\u0000b' }, { path: 'a\u001fb' }, { path: 'a\nb' },
    { sha256: 'not a hash' }, { sha256: 'A'.repeat(64) }, { sha256: [digest(data)] }, { bytes: -1 }, { bytes: 1.5 }, { bytes: Number.MAX_SAFE_INTEGER + 1 },
  ])('rejects malformed entries before any network operation: %j', async (change) => {
    const o = options({ entries: [{ ...aliases()[0], ...change }] });
    await expect(compressByContent(o)).rejects.toThrow(/compression entry/);
    expect(o.read).not.toHaveBeenCalled();
    expect(o.write).not.toHaveBeenCalled();
    expect(o.publish).not.toHaveBeenCalled();
  });

  it.each(['scene/a b.pixels', 'scene/a\u007fb.pixels'])('keeps previously valid space and DEL paths: %j', (path) => {
    expect(() => validateCompressionEntries([entry(path, data)])).not.toThrow();
  });

  it('rejects duplicate paths and a missing entry array', async () => {
    expect(() => validateCompressionEntries(null)).toThrow();
    const o = options({ entries: [aliases()[0], aliases()[0]] });
    await expect(compressByContent(o)).rejects.toThrow(/duplicate/);
    expect(o.read).not.toHaveBeenCalled();
  });

  it.each([{ pool: 0 }, { pool: 1.5 }, { pool: Infinity }, { quality: -1 }, { quality: 12 }, { quality: NaN }])('rejects invalid settings before writes: %j', async (settings) => {
    const o = options(settings);
    await expect(compressByContent(o)).rejects.toThrow();
    expect(o.read).not.toHaveBeenCalled();
    expect(o.publish).not.toHaveBeenCalled();
  });

  it('resumes existing paths without using their unverified Brotli bytes as a source', async () => {
    const entries = aliases(), existing = new Map([[entries[0].path, 77]]), o = options({ entries, existing });
    const r = await compressByContent(o);
    expect(o.read).toHaveBeenCalledTimes(1);
    expect(o.read).toHaveBeenCalledWith(entries[1]);
    expect(o.write.mock.calls.map(([e]) => e.path)).toEqual([entries[1].path]);
    expect([...r.sizes]).toEqual([[entries[0].path, 77], [entries[1].path, 100]]);
    expect(existing.size).toBe(1);
  });

  it('forces every alias to be recompressed at the requested quality', async () => {
    const o = options({ existing: new Map(aliases().map((e) => [e.path, 77])), force: true, quality: 11 });
    const r = await compressByContent(o);
    expect(o.compress).toHaveBeenCalledTimes(1);
    expect(o.compress.mock.calls[0][1].params[constants.BROTLI_PARAM_QUALITY]).toBe(11);
    expect(o.write).toHaveBeenCalledTimes(2);
    expect([...r.sizes.values()]).toEqual([100, 100]);
  });

  it.each([[90, 2], [91, 0]])('preserves the ten-percent boundary (%i compressed bytes)', async (length, writes) => {
    const body = Buffer.alloc(100), entries = [entry('a.res', body), entry('b.res', body)];
    const o = options({ entries, read: async () => body, compress: vi.fn(async () => Buffer.alloc(length)) });
    const r = await compressByContent(o);
    expect(o.compress).toHaveBeenCalledTimes(1);
    expect(o.write).toHaveBeenCalledTimes(writes);
    expect(r.sizes.size).toBe(writes);
    expect(r.done).toBe(2);
  });

  it('keeps prior force/resume behavior when a forced copy no longer saves enough', async () => {
    const existing = new Map(aliases().map((e) => [e.path, 77]));
    const o = options({ existing, force: true, compress: async () => Buffer.alloc(data.length) });
    const r = await compressByContent(o);
    expect(o.write).not.toHaveBeenCalled();
    expect([...r.sizes]).toEqual([...existing]);
  });

  it('withholds encodings when an alias PUT exhausts its retries', async () => {
    const o = options({ write: vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('put exhausted')) });
    await expect(compressByContent(o)).rejects.toThrow('put exhausted');
    expect(o.write).toHaveBeenCalledTimes(2);
    expect(o.publish).not.toHaveBeenCalled();
  });

  it.each([1, 4, 5])('retains at most the configured %i active groups', async (pool) => {
    const bodies = Array.from({ length: 8 }, (_, i) => Buffer.alloc(1024, i));
    const entries = bodies.map((body, i) => entry(`${i}.res`, body));
    const release = [], waits = bodies.map(() => new Promise((resolve) => release.push(resolve)));
    let active = 0, peak = 0;
    const read = vi.fn(async (e) => { const i = Number(e.path.split('.')[0]); active++; peak = Math.max(peak, active); await waits[i]; active--; return bodies[i]; });
    const o = options({ entries, read, pool });
    const pending = compressByContent(o);
    await Promise.resolve();
    expect(read).toHaveBeenCalledTimes(pool);
    release.forEach((resolve) => resolve());
    await pending;
    expect(peak).toBe(pool);
    expect(o.write).toHaveBeenCalledTimes(8);
  });

  it('never publishes late when another group finishes after a rejection', async () => {
    const other = Buffer.alloc(data.length, 8), entries = [entry('a.res', data), entry('b.res', other)];
    let rejectFirst, releaseSecond;
    const first = new Promise((_resolve, reject) => { rejectFirst = reject; });
    const second = new Promise((resolve) => { releaseSecond = resolve; });
    const o = options({ entries, read: (e) => e.path === 'a.res' ? first : second });
    const pending = compressByContent(o);
    const rejection = expect(pending).rejects.toThrow('get exhausted');
    rejectFirst(new Error('get exhausted'));
    await rejection;
    releaseSecond(other);
    await settle();
    expect(o.publish).not.toHaveBeenCalled();
  });

  it('holds its worker through alias PUT completion and publishes only after the last PUT resolves', async () => {
    const other = Buffer.alloc(data.length, 8), entries = [...aliases(), entry('other.res', other)];
    let releaseFirst, releaseLast;
    const firstPut = new Promise((resolve) => { releaseFirst = resolve; });
    const lastPut = new Promise((resolve) => { releaseLast = resolve; });
    const o = options({ entries, pool: 1, read: vi.fn(async (e) => e.path === 'other.res' ? other : data),
      write: vi.fn(async (e) => { if (e.path === entries[0].path) await firstPut; if (e.path === 'other.res') await lastPut; }),
    });
    const pending = compressByContent(o);
    await settle();
    expect(o.write).toHaveBeenCalledTimes(1);
    expect(o.read).toHaveBeenCalledTimes(1);
    expect(o.publish).not.toHaveBeenCalled();
    releaseFirst();
    await settle();
    expect(o.write).toHaveBeenCalledTimes(3);
    expect(o.read).toHaveBeenCalledTimes(2);
    expect(o.publish).not.toHaveBeenCalled();
    releaseLast();
    await pending;
    expect(o.publish).toHaveBeenCalledTimes(1);
  });

  it('validates malformed entries even when every path has an existing copy', async () => {
    const entries = aliases(); entries[0].sha256 = 'wrong';
    const o = options({ entries, existing: new Map(entries.map((e) => [e.path, 77])) });
    await expect(compressByContent(o)).rejects.toThrow(/compression entry/);
    expect(o.read).not.toHaveBeenCalled();
    expect(o.publish).not.toHaveBeenCalled();
  });

  it('round-trips real quality-nine Brotli for every alias', async () => {
    const stored = new Map(), o = options({ compress: undefined, write: async (e, br, md5) => {
      expect(createHash('md5').update(br).digest('base64')).toBe(md5);
      stored.set(e.path, Buffer.from(br));
    } });
    const r = await compressByContent(o);
    const baseline = brotliCompressSync(data, { params: {
      [constants.BROTLI_PARAM_QUALITY]: 9,
      [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    } });
    expect(stored.size).toBe(2);
    expect([...r.sizes]).toEqual(aliases().map((e) => [e.path, baseline.length]));
    for (const br of stored.values()) {
      expect(br).toEqual(baseline);
      expect(brotliDecompressSync(br)).toEqual(data);
    }
  });
});
