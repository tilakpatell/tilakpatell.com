import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { device } from '../../../lib/device';
import { loadTexture } from '../../../lib/three/textures';
import { PLANETS } from './dimensions/destinations';
import { makeSky } from './sky';

vi.mock('../../../lib/device', () => ({ device: vi.fn() }));
vi.mock('../../../lib/three/textures', async (original) => ({ ...await original(), loadTexture: vi.fn() }));
beforeEach(() => {
  device.mockReturnValue({ detail: 'high' });
  loadTexture.mockReset().mockResolvedValue(new THREE.Texture());
});

describe('the on-foot dimension horizon', () => {
  it.each(PLANETS.filter((place) => place !== 'gazorpazorp'))('ships both terrain resolutions for %s', async (place) => {
    for (const [detail, suffix] of [['high', ''], ['low', '-sm']]) {
      device.mockReturnValue({ detail });
      const { dome } = makeSky(560, undefined, place);
      const url = '/art/curve/horizon-' + place + suffix + '.webp';
      expect(loadTexture).toHaveBeenLastCalledWith(url, { color: true, aniso: 1 });
      expect(existsSync(new URL('../../../../public' + url, import.meta.url)), url).toBe(true);
      expect(dome.material.uniforms.hasLand.value).toBe(false);
      await Promise.resolve();
      expect(dome.material.uniforms.hasLand.value).toBe(true);
      dome.material.dispose();
      dome.geometry.dispose();
    }
  });
  it.each(['street', 'annex', 'gazorpazorp', undefined])('preserves the existing sky for %s without a request', (place) => {
    const { dome } = makeSky(520, undefined, place);
    expect(loadTexture).not.toHaveBeenCalled();
    expect(dome.material.defines.FAR_LAND).toBeUndefined();
    dome.material.dispose();
    dome.geometry.dispose();
  });
  it('frees only the scene’s texture and handles both area eviction and full teardown', async () => {
    const texture = new THREE.Texture();
    const freeShared = vi.spyOn(texture, 'dispose');
    loadTexture.mockResolvedValue(texture);
    for (const freeUniforms of [false, true]) {
      const { dome } = makeSky(560, undefined, 'pluto');
      const u = dome.material.uniforms;
      await Promise.resolve();
      expect(u.land.value).not.toBe(texture);
      const freeSceneTexture = vi.spyOn(u.land.value, 'dispose');
      if (freeUniforms) u.land.value.dispose();
      dome.material.dispose();
      expect(freeSceneTexture).toHaveBeenCalledTimes(1);
      expect(u.land.value).toBeNull();
      dome.geometry.dispose();
    }
    expect(freeShared).not.toHaveBeenCalled();
  });
  it('leaves the dome alone if the visitor leaves before the image arrives', async () => {
    const texture = new THREE.Texture();
    const clone = vi.spyOn(texture, 'clone');
    loadTexture.mockResolvedValue(texture);
    const { dome } = makeSky(560, undefined, 'squanch');
    dome.material.dispose();
    await Promise.resolve();
    expect(clone).not.toHaveBeenCalled();
    dome.geometry.dispose();
  });
});
