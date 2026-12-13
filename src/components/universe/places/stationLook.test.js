import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGLTFCache } from '../../../lib/three/gltfCache';
import { LINGER, MAX, NEAR, SPAN, createStationLook } from './stationLook';
import { mouthOf, stationUrl } from './stationKit';

const rows = (n) => Array.from({ length: n }, (_, i) => ({ at: [i * 100, 5, -i * 30], size: 20 + i, grow: i === 1 ? 0.5 : 1 }));

describe('generated stations drawn', () => {
  it('costs nothing with none, draws what it’s given up to eight, and warms each mesh once, on its first update', () => {
    const group = new THREE.Group();
    const prepare = vi.fn();
    const look = createStationLook(group, { prepare });
    expect(prepare).not.toHaveBeenCalled(); // (the scene's warm-up isn't there yet when it's made)
    look.update([]);
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(group.children.map((m) => [m.visible, m.count])).toEqual([
      [false, 0],
      [false, 0],
    ]);
    look.update(rows(3));
    expect(group.children.map((m) => [m.visible, m.count])).toEqual([
      [true, 3],
      [true, 3],
    ]);
    const m = new THREE.Matrix4();
    group.children[0].getMatrixAt(1, m);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    m.decompose(p, new THREE.Quaternion(), s);
    expect(p.toArray()).toEqual([100, 5, -30]);
    expect(s.x).toBeCloseTo(21 * 0.5, 9);
    look.update(rows(9));
    expect(group.children[0].count).toBe(MAX);
    expect(prepare).toHaveBeenCalledTimes(2);
    look.dispose();
    expect(group.children).toEqual([]);
  });

  describe('as its Meshy model, from the mid tier up', () => {
    beforeEach(() => clearGLTFCache());
    // (a model as the loader gives one: one textured mesh, off centre and two units across)
    const model = () => {
      const scene = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
      mesh.position.set(5, 0, 0);
      scene.add(mesh);
      return { scene };
    };
    const loaderOf = () => ({ loadAsync: vi.fn(async () => model()) });
    const kind = { model: 'st-own-mining', yaw: 0.5, tilt: [0.1, -0.1], tint: [0.9, 1, 0.85] };
    const row = (dist, more = {}) => ({ at: [10, 0, 0], size: 20, grow: 1, kind, dist, ...more });
    const settle = () => new Promise((r) => setTimeout(r, 0));

    it('draws the built station till its cut is in, then the cut, turned, tinted and SPAN × its size across, warmed as it comes', async () => {
      const group = new THREE.Group();
      const prepare = vi.fn();
      const loader = loaderOf();
      const look = createStationLook(group, { prepare, tier: 'mid', loader });
      look.update([row(100)]);
      expect(group.children[0].count).toBe(1); // (the built one, meanwhile)
      await settle();
      expect(loader.loadAsync).toHaveBeenCalledWith(stationUrl('st-own-mining'));
      expect(prepare).toHaveBeenCalledTimes(4); // (the built two and the mouths' light on the first update, then the cut)
      expect(look.lit).toBe(0);
      look.update([row(100)]);
      expect(group.children[0].count).toBe(0);
      expect(look.drawn).toEqual({ [stationUrl('st-own-mining')]: 1 });
      const cut = group.children[3]; // (after the built two and the mouths' light)
      const m = new THREE.Matrix4();
      cut.getMatrixAt(0, m);
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3();
      m.decompose(p, q, s);
      expect(p.toArray()).toEqual([10, 0, 0]);
      expect(s.x).toBeCloseTo(20 * SPAN, 6);
      expect(q.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.1);
      const c = new THREE.Color();
      cut.getColorAt(0, c);
      expect([c.r, c.g, c.b].map((v) => +v.toFixed(3))).toEqual([0.9, 1, 0.85]);
      // (its mouth lit, where stationKit's mouthOf says the mouth is, a hair out of it)
      expect(look.lit).toBe(1);
      const glow = group.children.find((o) => o.material?.blending === THREE.AdditiveBlending);
      glow.getMatrixAt(0, m);
      m.decompose(p, q, s);
      const mouth = mouthOf(kind, [10, 0, 0], 20);
      expect(p.distanceTo(new THREE.Vector3(...mouth.at))).toBeLessThan(0.2);
      expect(new THREE.Vector3(0, 0, 1).applyQuaternion(q).dot(new THREE.Vector3(...mouth.face))).toBeCloseTo(1, 6);
      // (drawn before a star's corona, which writes a depth in front of a station over its pole)
      expect(glow.renderOrder).toBeLessThan(0);
      expect(glow.material.depthWrite).toBe(false);
      // (the model centred and a unit across: the box's two units brought to one)
      cut.geometry.computeBoundingBox();
      expect(cut.geometry.boundingBox.max.x).toBeCloseTo(0.5, 6);
      look.dispose();
      expect(group.children).toEqual([]);
    });

    it('takes the light cut beyond NEAR sizes, keeps a cut that’s in till the other comes, and the built one for a station with no kind', async () => {
      const group = new THREE.Group();
      const loader = loaderOf();
      const look = createStationLook(group, { tier: 'high', loader });
      const far = NEAR * 20 + 1;
      look.update([row(far)]);
      await settle();
      expect(loader.loadAsync).toHaveBeenCalledWith(stationUrl('st-own-mining', { light: true }));
      expect(loader.loadAsync).toHaveBeenCalledTimes(1);
      look.update([row(far), { at: [0, 0, 0], size: 30, grow: 1 }]);
      expect(look.drawn).toEqual({ [stationUrl('st-own-mining', { light: true })]: 1 });
      expect(group.children[0].count).toBe(1);
      look.update([row(50)]); // (near: the full cut asked for, the light one drawn till it's in)
      expect(look.drawn).toEqual({ [stationUrl('st-own-mining', { light: true })]: 1 });
      await settle();
      expect(loader.loadAsync).toHaveBeenCalledTimes(2);
      look.update([row(50)]);
      expect(look.drawn).toEqual({ [stationUrl('st-own-mining')]: 1 });
      look.update([{ at: [0, 0, 0], size: 30, grow: 1 }]); // (the built one alone: no mouth lit)
      expect(look.lit).toBe(0);
      look.dispose();
    });

    it('draws a cut only once it is readied, and lets one go that is neither drawn nor asked for in LINGER seconds', async () => {
      const group = new THREE.Group();
      const loader = loaderOf();
      let ready;
      const isCut = (m) => Boolean(m.material.map) && !m.material.map.isDataTexture; // (the model's map, not the mouths' light's)
      const prepare = vi.fn((m) => (isCut(m) ? new Promise((r) => (ready = r)) : undefined));
      let t = 100;
      const look = createStationLook(group, { prepare, tier: 'high', loader, clock: () => t });
      look.update([row(50)]);
      await settle();
      look.update([row(50)]);
      expect(look.drawn).toEqual({}); // (in, its pictures and shaders on the way: the built one meanwhile)
      expect(group.children[0].count).toBe(1);
      ready();
      await settle();
      look.update([row(50)]);
      expect(look.drawn).toEqual({ [stationUrl('st-own-mining')]: 1 });
      expect(look.held).toEqual({ cuts: 1, mb: 0 }); // (the stand-in's map has no picture)
      const cut = group.children.find(isCut);
      expect(cut).toBeTruthy();
      // (drawn: kept however long; then away from it, kept LINGER seconds, then let go)
      t += LINGER * 2;
      look.update([row(50)]);
      expect(group.children).toContain(cut);
      t += LINGER;
      look.update([]);
      expect(group.children).toContain(cut);
      t += 1;
      look.update([]);
      expect(group.children).not.toContain(cut);
      expect(look.held).toEqual({ cuts: 0, mb: 0 });
      expect(loader.loadAsync).toHaveBeenCalledTimes(1);
      look.update([row(50)]); // (back by it: fetched again, the file forgotten by the cache too)
      await settle();
      expect(loader.loadAsync).toHaveBeenCalledTimes(2);
      look.dispose();
    });

    it('fetches nothing on the low tier, and keeps the built one for good when a file fails', async () => {
      const group = new THREE.Group();
      const loader = loaderOf();
      const low = createStationLook(group, { tier: 'low', loader });
      low.update([row(10)]);
      await settle();
      expect(loader.loadAsync).not.toHaveBeenCalled();
      expect(group.children[0].count).toBe(1);
      low.dispose();
      const broken = { loadAsync: vi.fn(async () => Promise.reject(new Error('gone'))) };
      const look = createStationLook(group, { tier: 'mid', loader: broken });
      look.update([row(10)]);
      await settle();
      look.update([row(10)]);
      expect(group.children[0].count).toBe(1);
      expect(look.drawn).toEqual({});
      expect(broken.loadAsync).toHaveBeenCalledTimes(1);
      look.dispose();
    });
  });
});
