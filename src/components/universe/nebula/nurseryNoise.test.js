import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { NURSERY_GRID, nurseryNoise } from './nurseryNoise';
import { createNurseryTexture } from './nurseryTexture';

it('matches the original Astra nebula field in all four channels', () => {
  const volume = nurseryNoise();
  expect(volume.length).toBe(NURSERY_GRID ** 3 * 4);
  expect(createHash('sha256').update(volume).digest('hex')).toBe('ac4faf7013062e6943679389aa32d0851dde5285e99feb4788453d449bcd665a');
});

it('shares a lazy texture across cloud and background and releases it with the last user', () => {
  const workers = [];
  vi.stubGlobal('Worker', class {
    constructor() { workers.push(this); }
    postMessage() {}
    terminate = vi.fn();
  });
  const first = createNurseryTexture({}), next = createNurseryTexture({});
  try {
    expect(workers.length).toBe(0);
    first.load();
    next.load();
    expect(workers.length).toBe(1);
    workers[0].onmessage({ data: new Uint8Array(NURSERY_GRID ** 3 * 4) });
    const texture = first.uniforms.uNurseryNoise.value;
    const dispose = vi.spyOn(texture, 'dispose');
    expect(next.uniforms.uNurseryNoise.value).toBe(texture);
    expect(next.uniforms.uNurseryReady.value).toBe(1);
    first.dispose();
    expect(dispose).not.toHaveBeenCalled();
    next.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  } finally {
    first.dispose();
    next.dispose();
    vi.unstubAllGlobals();
  }
});
