import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { absoluteUrl, atlasGrid, loadSliceAtlas, unpackAtlas, volumeTexture } from './sliceAtlas.js';

// An atlas whose every voxel says where it is: r = x, g = y, b = z.
function atlasOf(n) {
  const { cols, rows } = atlasGrid(n);
  const width = cols * n;
  const rgba = new Uint8ClampedArray(width * rows * n * 4);
  for (let z = 0; z < n; z++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const px = (z % cols) * n + x, py = Math.floor(z / cols) * n + y;
        rgba.set([x, y, z, 255], (py * width + px) * 4);
      }
    }
  }
  return { rgba, width };
}

describe('atlasGrid', () => {
  it('lays out the sizes the Houdini bake writes, as nebula_lib.atlas_grid does', () => {
    expect(atlasGrid(64)).toEqual({ cols: 8, rows: 8 });
    expect(atlasGrid(128)).toEqual({ cols: 16, rows: 8 });
    expect(atlasGrid(256)).toEqual({ cols: 16, rows: 16 });
  });

  it('refuses a size that is not a whole number', () => {
    expect(() => atlasGrid(0)).toThrow();
    expect(() => atlasGrid(12.5)).toThrow();
  });
});

describe('unpackAtlas', () => {
  it.each([4, 8, 16])('puts every voxel of a %i-cube where a Data3DTexture reads it', (n) => {
    const { rgba, width } = atlasOf(n);
    const cube = unpackAtlas(rgba, width, n);
    expect(cube.length).toBe(n ** 3 * 4);
    for (const [x, y, z] of [[0, 0, 0], [n - 1, 0, 0], [0, n - 1, 1], [1, 2, n - 1], [n - 1, n - 1, n - 1]]) {
      const at = ((z * n + y) * n + x) * 4;
      expect([...cube.subarray(at, at + 4)]).toEqual([x, y, z, 255]);
    }
  });

  it('refuses an image that is not that cube’s atlas', () => {
    const { rgba, width } = atlasOf(8);
    expect(() => unpackAtlas(rgba, width + 8, 8)).toThrow();
    expect(() => unpackAtlas(rgba.subarray(0, 64), width, 8)).toThrow();
  });
});

describe('absoluteUrl', () => {
  it('resolves a relative URL against the page, not the worker', () => {
    expect(absoluteUrl('./data/a.webp', 'http://h/viewer/index.html')).toBe('http://h/viewer/data/a.webp');
    expect(absoluteUrl('/a.webp', 'http://h/viewer/')).toBe('http://h/a.webp');
    expect(absoluteUrl('https://cdn/a.webp', 'http://h/')).toBe('https://cdn/a.webp');
    expect(absoluteUrl('a.webp', undefined)).toBe('a.webp');
  });
});

describe('volumeTexture', () => {
  it('is an RGBA byte cube, filtered, clamped, needing upload', () => {
    const texture = volumeTexture(new Uint8Array(2 ** 3 * 4), 2);
    expect(texture).toBeInstanceOf(THREE.Data3DTexture);
    expect(texture.image).toMatchObject({ width: 2, height: 2, depth: 2 });
    expect(texture.minFilter).toBe(THREE.LinearFilter);
    expect(texture.wrapR).toBe(THREE.ClampToEdgeWrapping);
    expect(texture.version).toBeGreaterThan(0);
    texture.dispose();
  });
});

describe('loadSliceAtlas', () => {
  function fakeWorker() {
    const job = { posted: null, terminate: vi.fn(), postMessage(message) { this.posted = message; } };
    return job;
  }

  it('asks the worker for the url and size, and makes the texture from its answer', async () => {
    const job = fakeWorker();
    const { promise } = loadSliceAtlas('/x/atlas-2.webp', 2, { makeWorker: () => job });
    expect(job.posted).toEqual({ url: absoluteUrl('/x/atlas-2.webp'), n: 2 });
    job.onmessage({ data: { buffer: new Uint8Array(32).buffer } });
    const texture = await promise;
    expect(texture.image.depth).toBe(2);
    expect(job.terminate).toHaveBeenCalled();
  });

  it('rejects on the worker’s error, with no worker, and when cancelled', async () => {
    const job = fakeWorker();
    const failed = loadSliceAtlas('/x', 2, { makeWorker: () => job });
    job.onmessage({ data: { error: 'sliceAtlas: 404 for /x' } });
    await expect(failed.promise).rejects.toThrow('404');

    await expect(loadSliceAtlas('/x', 2, { makeWorker: () => null }).promise).rejects.toThrow('no worker');

    const other = fakeWorker();
    const cancelled = loadSliceAtlas('/x', 2, { makeWorker: () => other });
    cancelled.cancel();
    await expect(cancelled.promise).rejects.toThrow('cancelled');
    expect(other.terminate).toHaveBeenCalled();
  });
});
