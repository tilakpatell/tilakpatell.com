import {
  RGB_S3TC_DXT1_Format, RGBA_S3TC_DXT1_Format, RGBA_S3TC_DXT5_Format,
  RGBA_BPTC_Format, RGBA_ASTC_4x4_Format, RGBA_ETC2_EAC_Format,
} from 'three';
import { ktx2Loader, textureFormats } from '../../lib/three/ktx2.js';
import { textureBytes } from '../../lib/three/gpuWork.js';

export const KTX2_MAGIC = Object.freeze([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A]);

const fullMipCount = (width, height, depth) => 1 + Math.floor(Math.log2(Math.max(1, width, height, depth)));

// Read the fixed header, including the space occupied by its section index.
export function parseKtx2Header(bytes) {
  if (!(bytes instanceof Uint8Array || bytes instanceof ArrayBuffer) || bytes.byteLength < 80) {
    return { valid: false, reason: 'Truncated or missing KTX2 header' };
  }
  if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
  if (!KTX2_MAGIC.every((value, index) => bytes[index] === value)) {
    return { valid: false, reason: 'Invalid KTX2 identifier' };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const read = (offset) => view.getUint32(offset, true);
  const vkFormat = read(12);
  const typeSize = read(16);
  const pixelWidth = read(20);
  const pixelHeight = read(24);
  const pixelDepth = read(28);
  const layerCount = read(32);
  const faceCount = read(36);
  const levelCount = read(40);
  const supercompressionScheme = read(44);

  if (!pixelWidth || (!pixelHeight && pixelDepth) || ![1, 6].includes(faceCount)
    || (faceCount === 6 && (pixelWidth !== pixelHeight || pixelDepth))) {
    return { valid: false, reason: 'Invalid KTX2 dimensions or face count' };
  }
  if (![1, 2, 4, 8].includes(typeSize) || (!vkFormat && typeSize !== 1)
    || levelCount > fullMipCount(pixelWidth, pixelHeight, pixelDepth)) {
    return { valid: false, reason: 'Invalid KTX2 type size or level count' };
  }
  return { valid: true, vkFormat, typeSize, pixelWidth, pixelHeight, pixelDepth, layerCount, faceCount, levelCount, supercompressionScheme };
}

export const BYTES_PER_BLOCK = Object.freeze({ bc7: 16, bc3: 16, bc1: 8, astc4x4: 16, etc2: 16, rgba8: 4 });

function formatInfo(format) {
  if (!Object.hasOwn(BYTES_PER_BLOCK, format)) throw new RangeError(`Unknown texture format: ${format}`);
  const compressed = format !== 'rgba8';
  const size = compressed ? 4 : 1;
  return { format, compressed, blockBytes: BYTES_PER_BLOCK[format], blockWidth: size, blockHeight: size };
}

export function selectKtx2Format({ bc, astc, etc2 } = {}) {
  if (bc) return formatInfo('bc7');
  if (astc) return formatInfo('astc4x4');
  if (etc2) return formatInfo('etc2');
  return formatInfo('rgba8');
}

export function estimateTextureBytes({
  width, height, depth = 1, faces = 1, layers = 1, levelCount = 1, format = 'rgba8',
}) {
  const { blockBytes, blockWidth, blockHeight } = formatInfo(format);
  let bytes = 0;
  let uncompressedBytes = 0;
  if (width > 0) {
    height = Math.max(1, height ?? 1);
    depth = Math.max(1, depth);
    const copies = faces * Math.max(1, layers);
    const levels = Math.min(fullMipCount(width, height, depth), Math.max(1, levelCount));
    for (let level = 0; level < levels; level++) {
      bytes += Math.ceil(width / blockWidth) * Math.ceil(height / blockHeight) * depth * copies * blockBytes;
      uncompressedBytes += width * height * depth * copies * BYTES_PER_BLOCK.rgba8;
      width = Math.max(1, Math.floor(width / 2));
      height = Math.max(1, Math.floor(height / 2));
      depth = Math.max(1, Math.floor(depth / 2));
    }
  }
  return { bytes, uncompressedBytes, savingsRatio: bytes ? uncompressedBytes / bytes : 1 };
}

const threeFormats = new Map([
  [RGB_S3TC_DXT1_Format, 'bc1'], [RGBA_S3TC_DXT1_Format, 'bc1'],
  [RGBA_S3TC_DXT5_Format, 'bc3'], [RGBA_BPTC_Format, 'bc7'],
  [RGBA_ASTC_4x4_Format, 'astc4x4'], [RGBA_ETC2_EAC_Format, 'etc2'],
]);
const mipBytes = (mip) => mip?.data?.byteLength ?? mip?.byteLength;

function measure(texture, opts, renderer) {
  const images = Array.isArray(texture.image) ? texture.image : [];
  const image = images[0] ?? texture.image;
  const mipChains = images.some((face) => face?.mipmaps?.length)
    ? images.map((face) => face?.mipmaps ?? [])
    : [texture.mipmaps ?? []];
  const firstMip = mipChains[0][0];
  const width = opts.width ?? (texture.generateMipmaps ? image?.width : firstMip?.width)
    ?? image?.width ?? image?.naturalWidth ?? image?.videoWidth;
  const height = opts.height ?? (texture.generateMipmaps ? image?.height : firstMip?.height)
    ?? image?.height ?? image?.naturalHeight ?? image?.videoHeight;
  const array = texture.isCompressedArrayTexture || texture.isDataArrayTexture;
  const depth = opts.depth ?? (array ? 1 : (image?.depth ?? 1));
  const layers = opts.layers ?? (array ? (image?.depth ?? 1) : 1);
  const faces = opts.faces ?? (images.length || 1);
  const mipCount = mipChains[0].length;
  const levelCount = opts.levelCount ?? (texture.generateMipmaps ? fullMipCount(width ?? 1, height ?? 1, depth) : (mipCount || 1));
  const compressed = texture.isCompressedTexture || texture.isCompressedArrayTexture;
  const reportedFormat = Object.hasOwn(BYTES_PER_BLOCK, texture.format) ? texture.format : threeFormats.get(texture.format);
  const format = opts.format ?? reportedFormat
    ?? (compressed && renderer ? selectKtx2Format(textureFormats(renderer)).format : 'rgba8');
  const estimate = estimateTextureBytes({ width, height, depth, faces, layers, levelCount, format });
  const complete = mipCount > 0 && mipChains.every((chain) =>
    chain.length === mipCount && chain.every((mip) => Number.isFinite(mipBytes(mip))));
  let measuredBytes = estimate.bytes;
  if (complete && levelCount <= mipCount) {
    measuredBytes = compressed && mipChains[0] === texture.mipmaps && texture.mipmaps.every((mip) => mip.data)
      ? textureBytes(texture)
      : mipChains.reduce((total, chain) => total + chain.reduce((sum, mip) => sum + mipBytes(mip), 0), 0);
  }
  const bytes = opts.byteSize ?? measuredBytes;
  if (!Number.isFinite(bytes) || bytes < 0) throw new RangeError('Invalid texture byte size');
  const uncompressedBytes = opts.uncompressedBytes ?? (estimate.uncompressedBytes || bytes);
  if (!Number.isFinite(uncompressedBytes) || uncompressedBytes < 0) throw new RangeError('Invalid uncompressed texture byte size');
  return { bytes, uncompressedBytes, savingsRatio: bytes ? uncompressedBytes / bytes : 1 };
}

export function createKtx2VramPool({ budgetBytes = 256 * 1024 * 1024, renderer = null, loader = null, onEvict = null } = {}) {
  if (Number.isNaN(budgetBytes) || budgetBytes < 0) throw new RangeError('Invalid VRAM budget');
  const entries = new Map();
  const pending = new Map();
  const holds = new Map();
  let residentBytes = 0;
  let peakBytes = 0;
  let hits = 0;
  let misses = 0;
  let evictions = 0;
  let disposed = false;

  const isPinned = (key, entry) => entry.pinned || holds.has(key);
  const touch = (key, entry) => {
    entries.delete(key);
    entries.set(key, entry);
    return entry.texture;
  };

  function remove(key, entry, eviction = false) {
    entries.delete(key);
    residentBytes -= entry.bytes;
    if (eviction) evictions++;
    entry.texture.dispose?.();
    if (eviction) onEvict?.(key, entry);
  }

  function evictTo(targetBytes = budgetBytes) {
    for (const [key, entry] of entries) {
      if (residentBytes <= targetBytes) break;
      if (!isPinned(key, entry)) remove(key, entry, true);
    }
    return residentBytes;
  }

  function store(key, texture, size) {
    const previous = entries.get(key);
    const entry = { texture, ...size, pinned: previous?.pinned ?? false };
    if (previous?.texture === texture) residentBytes -= previous.bytes;
    else if (previous) remove(key, previous);
    touch(key, entry);
    residentBytes += entry.bytes;
    peakBytes = Math.max(peakBytes, residentBytes);
    evictTo();
    return texture;
  }

  function get(key) {
    const entry = entries.get(key);
    if (!entry) {
      misses++;
      return undefined;
    }
    hits++;
    return touch(key, entry);
  }

  function load(url, opts = {}) {
    if (disposed) return Promise.reject(new Error('KTX2 VRAM pool is disposed'));
    if (entries.has(url)) return Promise.resolve(get(url));
    if (pending.has(url)) {
      hits++;
      return pending.get(url);
    }
    misses++;
    const task = Promise.resolve().then(async () => {
      const source = loader ?? await ktx2Loader({ renderer });
      const texture = typeof source.loadAsync === 'function'
        ? await source.loadAsync(url, opts.onProgress)
        : await new Promise((resolve, reject) => source.load(url, resolve, opts.onProgress, reject));
      const existing = entries.get(url);
      if (disposed || pending.get(url) !== task || existing) {
        if (existing?.texture !== texture) texture.dispose?.();
        if (existing) return touch(url, existing);
        throw new Error(`KTX2 load released: ${url}`);
      }
      let size;
      try {
        size = measure(texture, opts, renderer);
      } catch (error) {
        texture.dispose?.();
        throw error;
      }
      store(url, texture, size);
      if (!entries.has(url)) throw new Error(`KTX2 texture exceeds available VRAM: ${url}`);
      return texture;
    }).finally(() => {
      if (pending.get(url) === task) pending.delete(url);
    });
    pending.set(url, task);
    return task;
  }

  function hold(key) {
    holds.set(key, (holds.get(key) ?? 0) + 1);
    return () => {
      const count = holds.get(key);
      if (count > 1) holds.set(key, count - 1);
      else holds.delete(key);
    };
  }

  // Resolve with the preview. A failed upgrade leaves the preview in use.
  async function loadProgressive({ lowUrl, highUrl, onSwap, onLow, signal }) {
    if (signal?.aborted) return undefined;
    const freeLow = hold(lowUrl);
    const freeHigh = hold(highUrl);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      signal?.removeEventListener('abort', finish);
      freeHigh();
      freeLow();
      evictTo();
    };
    signal?.addEventListener('abort', finish, { once: true });
    try {
      const low = await load(lowUrl);
      if (signal?.aborted) return undefined;
      onLow?.(low);
      if (signal?.aborted) return low;
      void load(highUrl).then((high) => {
        if (signal?.aborted || disposed || entries.get(lowUrl)?.texture !== low) return;
        const highEntry = entries.get(highUrl);
        if (highEntry?.texture !== high) return;
        let requiredBytes = highEntry.bytes;
        for (const [key, entry] of entries) {
          if (key !== highUrl && (entry.pinned || (holds.get(key) ?? 0) > Number(key === lowUrl))) requiredBytes += entry.bytes;
        }
        if (requiredBytes <= budgetBytes || highEntry.pinned) {
          try {
            onSwap?.(high, low);
          } finally {
            if (entries.get(highUrl) === highEntry) touch(highUrl, highEntry);
          }
        } else touch(lowUrl, entries.get(lowUrl));
      }).catch(() => {}).finally(finish);
      return low;
    } catch (error) {
      finish();
      if (signal?.aborted) return undefined;
      throw error;
    }
  }

  return {
    load,
    register(key, texture, byteSize) {
      if (disposed) throw new Error('KTX2 VRAM pool is disposed');
      return store(key, texture, measure(texture, { byteSize }, renderer));
    },
    get,
    pin(key) {
      const entry = entries.get(key);
      if (!entry) return false;
      entry.pinned = true;
      return true;
    },
    unpin(key) {
      const entry = entries.get(key);
      if (!entry) return false;
      entry.pinned = false;
      evictTo();
      return true;
    },
    evictTo,
    release(key) {
      const canceled = pending.delete(key);
      const entry = entries.get(key);
      if (entry) remove(key, entry);
      return Boolean(entry) || canceled;
    },
    loadProgressive,
    stats() {
      let pinnedEntries = 0;
      let savedBytes = 0;
      let savingsRatios = 0;
      for (const [key, entry] of entries) {
        if (isPinned(key, entry)) pinnedEntries++;
        savedBytes += Math.max(0, entry.uncompressedBytes - entry.bytes);
        savingsRatios += entry.savingsRatio;
      }
      return {
        entries: entries.size, pinnedEntries, residentBytes, budgetBytes,
        utilization: budgetBytes ? residentBytes / budgetBytes : 0,
        peakBytes, hits, misses, evictions, savedBytes,
        avgSavingsRatio: entries.size ? savingsRatios / entries.size : 0,
      };
    },
    dispose() {
      disposed = true;
      pending.clear();
      holds.clear();
      for (const [key, entry] of entries) remove(key, entry);
    },
  };
}
