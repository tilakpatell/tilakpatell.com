import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BLINK, BLINK_EVERY, EASE, LINGER, MAX, NEAR, createStationLook } from './stationLook';
import { lengthOf } from './stationPlans';
import { MAP_METRE } from '../../../data/hulls';

// (st-own-mining's longest side on the map: a planned station is drawn at its plan's metres)
const LONG = () => lengthOf('st-own-mining') * MAP_METRE;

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

  describe('built from the kit, where its model has a plan, on every tier', () => {
    const kind = { model: 'st-own-mining', yaw: 0.5, tilt: [0.1, -0.1], tint: [0.9, 1, 0.85] };
    const row = (dist, more = {}) => ({ at: [10, 0, 0], size: 20, grow: 1, kind, dist, ...more });
    const settle = () => new Promise((r) => setTimeout(r, 0));
    // (a cut as stationMeshes hands one over: an instanced mesh a slot, the running lights' among them)
    const cutOf = () => {
      const mesh = (name) => {
        const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
        m.count = 0;
        m.name = name;
        return m;
      };
      const meshes = [mesh('plating'), mesh('glow'), mesh('blink')];
      return { meshes, blink: meshes[2], triangles: 36, dispose: vi.fn() };
    };

    it('says where the nearest one drawn is, its sphere in the world, for the key’s shadow round it', async () => {
      const group = new THREE.Group();
      group.position.set(0, 0, 1000); // (the map moved round the camera)
      group.scale.setScalar(2);
      let t = 100;
      const look = createStationLook(group, { meshes: vi.fn(async () => cutOf()), clock: () => t });
      const out = { at: new THREE.Vector3(), r: 0 };
      expect(look.nearest(out)).toBe(null);
      look.update([row(100), { ...row(40), at: [-50, 0, 0] }]);
      await settle();
      t += EASE * 2;
      look.update([row(100), { ...row(40), at: [-50, 0, 0] }]);
      expect(look.nearest(out)).toBe(out);
      expect(out.at.toArray()).toEqual([-100, 0, 1000]);
      expect(out.r).toBeCloseTo(LONG() * (Math.sqrt(3) / 2) * 2, 6);
      look.update([]);
      expect(look.nearest(out)).toBe(null);
      look.dispose();
    });

    it('is never drawn as the stand-in: nothing till its cut is whole, then the cut, eased in, turned and tinted, on the low tier too', async () => {
      const group = new THREE.Group();
      const prepare = vi.fn();
      const meshes = vi.fn(async () => cutOf());
      let t = 100;
      const look = createStationLook(group, { prepare, tier: 'low', level: 'low', meshes, clock: () => t });
      look.update([row(100)]);
      expect(group.children.slice(0, 2).map((m) => m.count)).toEqual([0, 0]); // (no stand-in)
      await settle();
      expect(meshes).toHaveBeenCalledWith('st-own-mining', expect.objectContaining({ level: 'low', far: false, max: MAX }));
      look.update([row(100)]);
      expect(look.drawn).toEqual({ 'st-own-mining': 1 });
      expect(group.children.some((m) => m.material.blending === THREE.AdditiveBlending)).toBe(false); // (its bay is lit inside: no quad over its mouth)
      const cut = group.children.filter((m) => ['plating', 'glow', 'blink'].includes(m.name));
      expect(cut.map((m) => [m.visible, m.count])).toEqual([
        [true, 1],
        [true, 1],
        [true, 1],
      ]);
      expect(prepare).toHaveBeenCalledWith(cut[0]);
      const m = new THREE.Matrix4();
      const s = new THREE.Vector3();
      const q = new THREE.Quaternion();
      cut[0].getMatrixAt(0, m);
      expect(new THREE.Vector3().setFromMatrixColumn(m, 0).length()).toBeCloseTo(0, 9); // (the frame it came in on: nothing yet)
      t += EASE / 2;
      look.update([row(100)]);
      cut[0].getMatrixAt(0, m);
      m.decompose(new THREE.Vector3(), q, s);
      expect(s.x).toBeCloseTo(MAP_METRE * 0.5, 9);
      t += EASE;
      look.update([row(100)]);
      cut[1].getMatrixAt(0, m);
      m.decompose(new THREE.Vector3(), q, s);
      expect(s.x).toBeCloseTo(MAP_METRE, 9);
      expect(q.angleTo(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.5, -0.1)))).toBeLessThan(1e-4);
      const c = new THREE.Color();
      cut[1].getColorAt(0, c);
      expect(c.toArray().map((v) => Math.round(v * 100) / 100)).toEqual([0.9, 1, 0.85]);
      look.dispose();
      expect(group.children).toEqual([]);
    });

    it('takes the far cut beyond NEAR of its lengths, blinks its running lights together, and lets a cut go after LINGER seconds', async () => {
      const group = new THREE.Group();
      const meshes = vi.fn(async () => cutOf());
      let t = 0;
      const look = createStationLook(group, { tier: 'high', level: 'high', meshes, clock: () => t });
      look.update([row(LONG() * NEAR + 1)]);
      await settle();
      expect(meshes).toHaveBeenCalledWith('st-own-mining', expect.objectContaining({ far: true }));
      look.update([row(LONG() * NEAR + 1)]);
      expect(look.drawn).toEqual({ 'st-own-mining:far': 1 });
      const blink = group.children.find((m) => m.name === 'blink');
      t = BLINK / 2;
      look.update([row(LONG() * NEAR + 1)]);
      expect(blink.material.color.r).toBe(1);
      t = BLINK + (BLINK_EVERY - BLINK) / 2;
      look.update([row(LONG() * NEAR + 1)]);
      expect(blink.material.color.r).toBeLessThan(0.1);
      // (near: the near cut asked for, the far one drawn till it comes)
      look.update([row(10)]);
      expect(look.drawn).toEqual({ 'st-own-mining:far': 1 });
      await settle();
      expect(meshes).toHaveBeenCalledWith('st-own-mining', expect.objectContaining({ far: false }));
      look.update([row(10)]);
      expect(look.drawn).toEqual({ 'st-own-mining': 1 });
      t += LINGER + 1;
      look.update([row(10)]);
      expect(group.children.filter((m) => m.name === 'blink').length).toBe(1); // (the far cut let go, the near one kept)
      look.dispose();
    });

    it('holds its running lights steady with less motion, and draws nothing for a plan that cannot be built', async () => {
      const group = new THREE.Group();
      let t = BLINK + 0.5;
      const still = createStationLook(group, { level: 'mid', meshes: async () => cutOf(), clock: () => t, still: true });
      still.update([row(10)]);
      await settle();
      still.update([row(10)]);
      expect(group.children.find((m) => m.name === 'blink').material.color.r).toBe(1);
      still.dispose();
      const broken = createStationLook(group, { level: 'mid', meshes: async () => Promise.reject(new Error('no maps')) });
      broken.update([row(10)]);
      await settle();
      broken.update([row(10)]);
      expect(broken.drawn).toEqual({});
      expect(group.children.every((m) => m.count === 0)).toBe(true);
      broken.dispose();
    });
  });
});
