import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

const joined = [];
vi.mock('../../lib/three/picture', () => ({
  joinPicture: (opts) => {
    const handle = { opts, disposed: false, dispose: () => (handle.disposed = true) };
    joined.push(handle);
    return handle;
  },
}));
vi.mock('../../lib/device', () => ({ device: () => ({ detail: 'low' }) }));

const { heartFlicker, portalDome, ridePicture, tunnelDome } = await import('./ridePicture');
const { TUNNEL_LOOK } = await import('./tunnel');

const keyAt = (from, to = [0, 0, 0]) => {
  const key = new THREE.DirectionalLight();
  key.position.set(...from);
  key.target.position.set(...to);
  return key;
};

describe('a jump in the one picture', () => {
  it('joins in space, its key where its light comes from, the tunnel its dome', () => {
    const renderer = {};
    const scene = new THREE.Scene();
    const key = keyAt([0, 0, -10], [0, 0, 2]);
    const picture = ridePicture({ renderer, scene, sun: key, span: 2 });
    const { opts } = joined.at(-1);
    expect(opts).toMatchObject({ renderer, scene, sun: key, space: true, span: 2, tier: 'low' });
    expect(opts.sunDir.toArray().map((v) => +v.toFixed(6))).toEqual([0, 0, -1]); // (toward the light: ahead)
    expect(opts.dome.drawn).toBe('picture'); // (the tunnel's colours as they show)
    expect(opts.dome.material.uniforms.uCore.value.toArray()).toEqual(TUNNEL_LOOK.core);
    expect(opts.dome.material.toneMapped).toBe(false);
    // (no ground, no air: in space)
    expect(opts.ground).toBeUndefined();
    expect(opts.visibility).toBeUndefined();
    const material = opts.dome.material;
    const gone = vi.spyOn(material, 'dispose');
    picture.dispose();
    expect(joined.at(-1).disposed).toBe(true);
    expect(gone).toHaveBeenCalled();
  });

  it('through a portal, the dark of space with the portal’s light ahead in its colour', () => {
    ridePicture({ renderer: {}, scene: new THREE.Scene(), sun: keyAt([-0.6, 0.62, 0.48]), crossing: 'rift', rim: [0.72, 1, 0.42], tier: 'high' });
    const { opts } = joined.at(-1);
    expect(opts.tier).toBe('high');
    expect(opts.dome.material.uniforms.uRim.value.toArray()).toEqual([0.72, 1, 0.42]);
    expect(opts.sunDir.y).toBeGreaterThan(0);
  });

  it('draws its domes on the inside, as light all round', () => {
    for (const m of [tunnelDome(), portalDome([1, 0.82, 0.6])]) {
      expect(m.side).toBe(THREE.BackSide);
      expect(m.depthWrite).toBe(false);
      expect(m.fragmentShader).toContain('-d.z'); // (ahead is −z, as the camera looks)
    }
  });

  it('flickers its heart between 0.7 and 1 of its light, as the tunnel’s rim did', () => {
    let lo = 1;
    let hi = 0;
    for (let t = 0; t < 20; t += 0.01) {
      lo = Math.min(lo, heartFlicker(t));
      hi = Math.max(hi, heartFlicker(t));
    }
    expect(lo).toBeGreaterThanOrEqual(0.7);
    expect(hi).toBeLessThanOrEqual(1);
    expect(hi - lo).toBeGreaterThan(0.1);
  });
});
