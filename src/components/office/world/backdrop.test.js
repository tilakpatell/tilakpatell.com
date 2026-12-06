import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { loadTexture } from '../../../lib/three/textures';
import { loadParkSkyline } from './backdrop';

vi.mock('../../../lib/three/textures', async (original) => ({ ...await original(), loadTexture: vi.fn() }));

describe('Scranton business park skyline', () => {
  it.each([['high', ''], ['mid', '-sm'], ['low', '-sm']])('loads the %s skyline with independent GPU ownership', async (tier, suffix) => {
    const source = new THREE.Texture();
    vi.mocked(loadTexture).mockResolvedValueOnce(source);
    const map = await loadParkSkyline(tier);
    expect(loadTexture).toHaveBeenLastCalledWith(`/textures/office/business-park${suffix}.webp`, { color: true });
    expect(map.source).toBe(source.source);
    expect(map).not.toBe(source);
    expect(map.wrapS).toBe(THREE.RepeatWrapping);
    const onDispose = vi.fn();
    source.addEventListener('dispose', onDispose);
    map.dispose();
    expect(onDispose).not.toHaveBeenCalled();
    source.dispose();
  });

  it('draws an opaque ridge below transparent sky if the panorama fails to load', async () => {
    vi.mocked(loadTexture).mockRejectedValueOnce(new Error('offline'));
    const map = await loadParkSkyline('low');
    const { data, width, height } = map.image;
    for (let x = 0; x < width; x++) {
      expect(data[4 * x + 3]).toBe(255);
      expect(data[4 * ((height - 1) * width + x) + 3]).toBe(0);
    }
    map.dispose();
  });
});
