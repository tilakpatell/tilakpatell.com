import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { atmosphere, chain, starField } from './nodes';

// The Death Star's twins (lane FL3): what the GLSL in DeathStar3D.js made,
// its uniforms under the same names and values, as node materials; and the
// chain the two pictures draw through, as data for the runtime's rt.gfx.post.

const stars = (n) => ({
  pos: new Float32Array(n * 3).map((_, i) => i),
  col: new Float32Array(n * 3).fill(0.5),
  size: new Float32Array(n).fill(1.2),
  seed: new Float32Array(n).map((_, i) => i * 3.7),
});

describe('atmosphere, the twin of the hero’s rim-lit shell', () => {
  it('is a sphere of the radius asked, additive and not writing depth, its glow and sun uniform nodes', () => {
    const sun = new THREE.Vector3(-0.75, 0.62, 0.9);
    const m = atmosphere(46 * 1.07, '#6aa8ff', sun);
    expect(m.isMesh).toBe(true);
    expect(m.geometry.parameters).toMatchObject({ radius: 46 * 1.07, widthSegments: 64, heightSegments: 32 });
    const mat = m.material;
    expect(mat.isNodeMaterial).toBe(true);
    expect([mat.transparent, mat.depthWrite, mat.blending]).toEqual([true, false, THREE.AdditiveBlending]);
    expect(mat.colorNode?.isNode).toBe(true);
    expect(mat.opacityNode?.isNode).toBe(true);
    expect(mat.uniforms.glow.isNode).toBe(true);
    expect(mat.uniforms.glow.value.getHexString()).toBe(new THREE.Color('#6aa8ff').getHexString());
    // (the sun normalised, and the caller's vector left as it was)
    expect(mat.uniforms.sun.value.toArray()).toEqual(sun.clone().normalize().toArray());
    expect(sun.toArray()).toEqual([-0.75, 0.62, 0.9]);
  });
});

describe('starField, the twin of the hero’s Points', () => {
  it('is a sprite drawn once a star, on three’s own quad, its attributes instanced', () => {
    const quad = new THREE.Sprite().geometry;
    const s = starField(stars(5), 1.5);
    expect(s.isSprite).toBe(true);
    expect(s.count).toBe(5);
    expect(s.frustumCulled).toBe(false);
    // (the quad kept: the stars' attributes are on a geometry of their own)
    expect(s.geometry).toBe(quad);
    const g = s.userData.attributes;
    expect(Object.keys(g.attributes).sort()).toEqual(['aColor', 'aPos', 'aSeed', 'aSize']);
    for (const [k, size] of [['aPos', 3], ['aColor', 3], ['aSize', 1], ['aSeed', 1]]) {
      expect(g.getAttribute(k).isInstancedBufferAttribute, k).toBe(true);
      expect(g.getAttribute(k).itemSize, k).toBe(size);
    }
  });

  it('is additive points, their size and colour nodes, with the GLSL’s time and dpr', () => {
    const s = starField(stars(3), 1.25);
    const m = s.material;
    expect(m.isPointsNodeMaterial).toBe(true);
    expect([m.transparent, m.depthWrite, m.blending, m.sizeAttenuation]).toEqual([true, false, THREE.AdditiveBlending, false]);
    for (const k of ['positionNode', 'sizeNode', 'colorNode', 'opacityNode']) expect(m[k]?.isNode, k).toBe(true);
    expect(Object.keys(m.uniforms).sort()).toEqual(['dpr', 'time']);
    expect([m.uniforms.time.value, m.uniforms.dpr.value]).toEqual([0, 1.25]);
    // (written by the frame code as the GLSL's were)
    m.uniforms.time.value = 3;
    expect(m.uniforms.time.value).toBe(3);
  });
});

describe('chain, the composer’s passes on the runtime’s node chain', () => {
  const fakeGfx = () => {
    const made = [];
    const gfx = {
      post: vi.fn((passes) => {
        let resolve;
        const p = { passes, ready: new Promise((r) => (resolve = r)), render: vi.fn(), dispose: vi.fn(), compile: vi.fn() };
        p.resolve = resolve;
        made.push(p);
        return p;
      }),
    };
    return { gfx, made };
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const BLOOM = { strength: 0.9, radius: 0.4, threshold: 0.7 };

  it('is the scene into a plain buffer, the composer’s bloom, then the output', () => {
    const { gfx, made } = fakeGfx();
    const c = chain(gfx, scene, camera, BLOOM);
    expect(made[0].passes).toEqual([
      { kind: 'render', scene, camera, samples: 0 },
      { kind: 'bloom', ...BLOOM, composer: true },
      { kind: 'output' },
    ]);
    c.render();
    expect(made[0].render).toHaveBeenCalledTimes(1);
    expect(c.post).toBe(made[0]);
  });

  it('builds a chain without bloom when asked, drawing the old one till the new is ready', async () => {
    const { gfx, made } = fakeGfx();
    const c = chain(gfx, scene, camera, BLOOM);
    c.setBloom(true); // (as it is: nothing built)
    expect(made).toHaveLength(1);
    c.setBloom(false);
    expect(made).toHaveLength(2);
    expect(made[1].passes.map((p) => p.kind)).toEqual(['render', 'output']);
    c.render();
    expect(made[0].render).toHaveBeenCalledTimes(1);
    made[1].resolve();
    await made[1].ready;
    await Promise.resolve();
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    c.render();
    expect(made[1].render).toHaveBeenCalledTimes(1);
    expect(c.post).toBe(made[1]);
  });

  it('lets a chain go that was asked for and taken back before it was ready', async () => {
    const { gfx, made } = fakeGfx();
    const c = chain(gfx, scene, camera, BLOOM);
    c.setBloom(false);
    c.setBloom(true);
    expect(made).toHaveLength(3);
    expect(made[1].dispose).toHaveBeenCalledTimes(1);
    made[1].resolve();
    made[2].resolve();
    await Promise.all([made[1].ready, made[2].ready]);
    await Promise.resolve();
    expect(c.post).toBe(made[2]);
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    c.dispose();
    expect(made[2].dispose).toHaveBeenCalledTimes(1);
  });
});
