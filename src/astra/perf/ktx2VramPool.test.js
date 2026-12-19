import { CompressedCubeTexture, CompressedTexture, RGBA_BPTC_Format } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  BYTES_PER_BLOCK, KTX2_MAGIC, createKtx2VramPool, estimateTextureBytes, parseKtx2Header, selectKtx2Format,
} from './index.js';
import { ktx2Loader } from '../../lib/three/ktx2.js';

vi.mock('../../lib/three/ktx2.js', async (importOriginal) => ({
  ...await importOriginal(),
  ktx2Loader: vi.fn(),
}));

const picture = (size = 4) => ({ image: { width: size, height: size }, dispose: vi.fn() });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function header(fields = [37, 1, 256, 128, 0, 2, 1, 4, 0]) {
  const bytes = new Uint8Array(80);
  bytes.set(KTX2_MAGIC);
  const view = new DataView(bytes.buffer);
  fields.forEach((value, index) => view.setUint32(12 + 4 * index, value, true));
  return bytes;
}

describe('KTX2 metadata and footprint', () => {
  it('reads little-endian fields from buffers and offset views', () => {
    const bytes = header();
    const offset = new Uint8Array(100);
    offset.set(bytes, 9);
    const expected = {
      valid: true, vkFormat: 37, typeSize: 1, pixelWidth: 256, pixelHeight: 128,
      pixelDepth: 0, layerCount: 2, faceCount: 1, levelCount: 4, supercompressionScheme: 0,
    };
    expect(parseKtx2Header(bytes.buffer)).toEqual(expected);
    expect(parseKtx2Header(offset.subarray(9, 89))).toEqual(expected);
  });

  it('rejects malformed fixed headers and preserves legal zero fields', () => {
    const invalidMagic = header();
    invalidMagic[0] = 0;
    for (const input of [null, invalidMagic, header().subarray(0, 79), header([37, 1, 4, 4, 0, 0, 2, 1])]) {
      expect(parseKtx2Header(input)).toEqual({ valid: false, reason: expect.any(String) });
    }
    expect(parseKtx2Header(header([37, 1, 4, 4, 0, 0, 1, 4])).valid).toBe(false);
    expect(parseKtx2Header(header([37, 1, 4, 0, 0, 0, 1, 0]))).toMatchObject({ valid: true, levelCount: 0 });
  });

  it('prefers BC7, ASTC, ETC2, then RGBA8', () => {
    expect(BYTES_PER_BLOCK).toEqual({ bc7: 16, bc3: 16, bc1: 8, astc4x4: 16, etc2: 16, rgba8: 4 });
    expect(selectKtx2Format({ bc: true, astc: true, etc2: true })).toEqual({
      format: 'bc7', compressed: true, blockBytes: 16, blockWidth: 4, blockHeight: 4,
    });
    expect(selectKtx2Format({ astc: true, etc2: true }).format).toBe('astc4x4');
    expect(selectKtx2Format({ etc2: true }).format).toBe('etc2');
    expect(selectKtx2Format({})).toEqual({
      format: 'rgba8', compressed: false, blockBytes: 4, blockWidth: 1, blockHeight: 1,
    });
  });

  it('rounds each mip independently and accounts for depth, faces and layers', () => {
    const shape = { width: 9, height: 5, depth: 3, faces: 6, layers: 2, levelCount: 4 };
    const bytes = (6 * 3 + 1 + 1 + 1) * 8 * 12;
    const uncompressedBytes = (45 * 3 + 8 + 2 + 1) * 4 * 12;
    expect(estimateTextureBytes({ ...shape, format: 'bc1' })).toEqual({
      bytes, uncompressedBytes, savingsRatio: uncompressedBytes / bytes,
    });
    expect(estimateTextureBytes(shape)).toEqual({ bytes: uncompressedBytes, uncompressedBytes, savingsRatio: 1 });
    expect(estimateTextureBytes({ width: 1, height: 1, format: 'astc4x4' }).savingsRatio).toBe(0.25);
  });
});

describe('KTX2 VRAM pool', () => {
  it('initializes the shared loader only on demand and passes the renderer', async () => {
    const texture = picture();
    const renderer = {};
    ktx2Loader.mockClear().mockResolvedValue({ loadAsync: vi.fn().mockResolvedValue(texture) });
    const pool = createKtx2VramPool({ renderer });
    expect(ktx2Loader).not.toHaveBeenCalled();
    await expect(pool.load('shared')).resolves.toBe(texture);
    expect(ktx2Loader).toHaveBeenCalledExactlyOnceWith({ renderer });
  });

  it('shares pending loads, reuses residents, and retries after rejection', async () => {
    const texture = picture();
    const loadAsync = vi.fn().mockRejectedValueOnce(new Error('decode')).mockResolvedValue(texture);
    const pool = createKtx2VramPool({ loader: { loadAsync } });
    const pending = pool.load('surface');
    expect(pool.load('surface')).toBe(pending);
    await expect(pending).rejects.toThrow('decode');
    await expect(pool.load('surface')).resolves.toBe(texture);
    await expect(pool.load('surface')).resolves.toBe(texture);
    expect(loadAsync).toHaveBeenCalledTimes(2);
    expect(pool.stats()).toMatchObject({ entries: 1, residentBytes: 64, hits: 2, misses: 2 });
  });

  it('prefers real mip lengths and reports savings against RGBA8', async () => {
    const mipmaps = [
      { width: 8, height: 8, data: new Uint8Array(53) },
      { width: 4, height: 4, data: new Uint8Array(17) },
    ];
    const texture = new CompressedTexture(mipmaps, 8, 8, RGBA_BPTC_Format);
    const pool = createKtx2VramPool({ loader: { loadAsync: async () => texture } });
    await pool.load('compressed');
    expect(pool.stats()).toMatchObject({ residentBytes: 70, savedBytes: 250, avgSavingsRatio: 320 / 70 });
    const faces = Array.from({ length: 6 }, () => ({ width: 8, height: 8, mipmaps }));
    pool.register('cube', new CompressedCubeTexture(faces, RGBA_BPTC_Format));
    expect(pool.stats().residentBytes).toBe(490);
  });

  it('estimates array layers when backing mip data is absent', () => {
    const pool = createKtx2VramPool();
    pool.register('array', {
      image: { width: 9, height: 5, depth: 3 }, mipmaps: [{}, {}],
      isCompressedArrayTexture: true, format: RGBA_BPTC_Format,
    });
    expect(pool.stats().residentBytes).toBe(7 * 16 * 3);
  });

  it('reads byte lengths from bare mip buffers', () => {
    const pool = createKtx2VramPool();
    pool.register('raw', { ...picture(8), mipmaps: [new Uint8Array(40), new ArrayBuffer(12)] });
    expect(pool.stats()).toMatchObject({ residentBytes: 52, savedBytes: 268 });
  });

  it('evicts in strict LRU order, skipping pins and tracking the peak', () => {
    const onEvict = vi.fn();
    const pool = createKtx2VramPool({ budgetBytes: 100, onEvict });
    const [a, b, c, d] = Array.from({ length: 4 }, () => picture());
    pool.register('a', a, 30);
    pool.register('b', b, 30);
    pool.register('c', c, 30);
    pool.pin('a');
    expect(pool.get('b')).toBe(b);
    pool.register('d', d, 30);
    expect(onEvict.mock.calls.map(([key]) => key)).toEqual(['c']);
    expect(onEvict.mock.calls[0][1]).toMatchObject({ texture: c, bytes: 30 });
    expect(c.dispose).toHaveBeenCalledOnce();
    expect(pool.stats()).toMatchObject({ pinnedEntries: 1, residentBytes: 90, utilization: 0.9, peakBytes: 120 });
    expect(pool.evictTo(0)).toBe(30);
    expect(onEvict.mock.calls.map(([key]) => key)).toEqual(['c', 'b', 'd']);
    expect(a.dispose).not.toHaveBeenCalled();
    pool.unpin('a');
    expect(pool.release('a')).toBe(true);
    expect(a.dispose).toHaveBeenCalledOnce();
    expect(pool.stats()).toMatchObject({ entries: 0, residentBytes: 0, evictions: 3 });
  });

  it('keeps replacement pins and disposes a superseded texture once', () => {
    const pool = createKtx2VramPool({ budgetBytes: 60 });
    const first = picture();
    const replacement = picture();
    pool.register('key', first, 30);
    pool.pin('key');
    pool.register('key', replacement, 90);
    expect(pool.stats()).toMatchObject({ pinnedEntries: 1, residentBytes: 90 });
    expect(first.dispose).toHaveBeenCalledOnce();
    pool.unpin('key');
    expect(pool.stats().entries).toBe(0);
    expect(replacement.dispose).toHaveBeenCalledOnce();
  });

  it('cleans up late loads after release or disposal', async () => {
    for (const stop of [(pool) => pool.release('late'), (pool) => pool.dispose()]) {
      const response = deferred();
      const texture = picture();
      const loader = { loadAsync: () => response.promise };
      const pool = createKtx2VramPool({ loader });
      const pending = pool.load('late');
      stop(pool);
      response.resolve(texture);
      await expect(pending).rejects.toThrow('released');
      expect(texture.dispose).toHaveBeenCalledOnce();
      expect(pool.stats().residentBytes).toBe(0);
    }
  });

  it('rejects an oversized load after disposing the evicted texture', async () => {
    const texture = picture();
    const pool = createKtx2VramPool({ budgetBytes: 32, loader: { loadAsync: async () => texture } });
    await expect(pool.load('oversize')).rejects.toThrow('exceeds available VRAM');
    expect(texture.dispose).toHaveBeenCalledOnce();
    expect(pool.stats()).toMatchObject({ residentBytes: 0, evictions: 1 });
  });

  it('delivers the preview before the upgrade and keeps it alive through the swap', async () => {
    const low = picture(2);
    const high = picture();
    const response = deferred();
    const loadAsync = vi.fn().mockResolvedValueOnce(low).mockReturnValueOnce(response.promise);
    const onLow = vi.fn();
    const disposalAtSwap = vi.fn();
    const onSwap = vi.fn(() => disposalAtSwap(low.dispose.mock.calls.length));
    const pool = createKtx2VramPool({ budgetBytes: 64, loader: { loadAsync } });
    await expect(pool.loadProgressive({ lowUrl: 'low', highUrl: 'high', onLow, onSwap })).resolves.toBe(low);
    expect(onLow).toHaveBeenCalledExactlyOnceWith(low);
    expect(onSwap).not.toHaveBeenCalled();
    response.resolve(high);
    await flush();
    expect(onSwap).toHaveBeenCalledExactlyOnceWith(high, low);
    expect(disposalAtSwap).toHaveBeenCalledExactlyOnceWith(0);
    expect(low.dispose).toHaveBeenCalledOnce();
    expect(pool.get('high')).toBe(high);
  });

  it('suppresses aborted upgrades and handles failed upgrades', async () => {
    for (const abort of [true, false]) {
      const low = picture();
      const response = deferred();
      const controller = new AbortController();
      const onSwap = vi.fn();
      const loadAsync = vi.fn().mockResolvedValueOnce(low).mockReturnValueOnce(response.promise);
      const pool = createKtx2VramPool({ loader: { loadAsync } });
      await pool.loadProgressive({ lowUrl: 'low', highUrl: 'high', onSwap, signal: controller.signal });
      if (abort) {
        controller.abort();
        response.resolve(picture());
      } else response.reject(new Error('decode'));
      await flush();
      expect(onSwap).not.toHaveBeenCalled();
      expect(pool.get('low')).toBe(low);
      expect(pool.stats().pinnedEntries).toBe(0);
    }
  });

  it('keeps the preview if the upgrade cannot fit alongside pinned entries', async () => {
    const low = picture(2);
    const high = picture();
    const onSwap = vi.fn();
    const loadAsync = vi.fn().mockResolvedValueOnce(low).mockResolvedValueOnce(high);
    const pool = createKtx2VramPool({ budgetBytes: 76, loader: { loadAsync } });
    pool.register('pinned', picture(), 16);
    pool.pin('pinned');
    await pool.loadProgressive({ lowUrl: 'low', highUrl: 'high', onSwap });
    await flush();
    expect(onSwap).not.toHaveBeenCalled();
    expect(high.dispose).toHaveBeenCalledOnce();
    expect(pool.get('low')).toBe(low);
    expect(pool.stats()).toMatchObject({ residentBytes: 32, pinnedEntries: 1 });
  });
});
