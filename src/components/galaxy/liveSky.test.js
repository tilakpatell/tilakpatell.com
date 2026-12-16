import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_SKY, liveSkyTier, sunsOf } from './liveSky';

const pmrem = vi.hoisted(() => ({ calls: [] }));
vi.mock('three', async (orig) => {
  const three = await orig();
  class PMREMGenerator {
    fromCubemap(tex, into) {
      pmrem.calls.push(into ?? null);
      return into ?? { texture: { id: 'env' }, dispose: vi.fn() };
    }
    dispose() {}
  }
  return { ...three, PMREMGenerator };
});
const probe = vi.hoisted(() => ({ steps: [] }));
vi.mock('../universe/shared/rig', () => ({
  createSkyReflect: () => ({
    texture: { id: 'cube' },
    step: (dt, o) => (probe.steps.push(o), probe.steps.length % 6 === 0),
    soon: vi.fn(),
    dispose: vi.fn(),
  }),
}));

describe('what a ship mirrors in the galaxy', () => {
  it('takes a sharper cube, more often, the higher the level; Low once a system', () => {
    const sizes = ['low', 'mid', 'high', 'ultra'].map((l) => liveSkyTier({ level: l }).size);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(LIVE_SKY.ultra.every).toBeLessThan(LIVE_SKY.high.every);
    expect(LIVE_SKY.low.every).toBe(Infinity);
  });

  it('holds a touch screen to Mid’s cube', () => {
    expect(liveSkyTier({ level: 'ultra', coarse: true })).toBe(LIVE_SKY.mid);
    expect(liveSkyTier({ level: 'low', coarse: true })).toBe(LIVE_SKY.low);
  });

  it('finds the sky’s sun sprites and nothing else in it', () => {
    const group = new THREE.Group();
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color() } }, blending: THREE.AdditiveBlending }));
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.ShaderMaterial({ uniforms: { uColor: { value: null } } }));
    const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ blending: THREE.AdditiveBlending }));
    group.add(sun, sphere, stars);
    expect(sunsOf(group)).toEqual([sun]);
  });

  it('leaves the suns out of each face, and prefilters into the same target every time', async () => {
    const { createLiveSky } = await import('./liveSky');
    const group = new THREE.Group();
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color() } }, blending: THREE.AdditiveBlending }));
    group.add(sun);
    const ship = new THREE.Group();
    const live = createLiveSky({ renderer: {}, sky: group, root: new THREE.Scene(), level: 'high' });
    expect(live.size).toBe(LIVE_SKY.high.size);
    const got = [];
    for (let i = 0; i < 12; i++) got.push(live.step(0.016, { hide: [ship] }));
    expect(probe.steps[0].hide).toEqual([sun, ship]);
    expect(probe.steps[0].drawn).toBe(true);
    const made = got.filter(Boolean);
    expect(made).toHaveLength(2);
    expect(made[0]).toBe(made[1]);
    expect(pmrem.calls[0]).toBeNull();
    expect(pmrem.calls[1]).not.toBeNull();
    live.dispose();
    expect(live.step(0.016)).toBeNull();
  });
});
