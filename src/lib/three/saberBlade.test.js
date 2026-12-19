import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { BLADE, COLORS, HILT_STYLES, createSaberBlade, flickerAt, igniteShare, trailRows } from './saberBlade';
import { HILT_RIM, seatHilt } from './saberHilt';

// a hilt file as saberHilt seats one: 0.29 m along +y, `emitter` at its top
const hiltFile = () => {
  const scene = new T.Group();
  scene.add(new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.29), new T.MeshStandardMaterial()));
  const e = new T.Object3D();
  e.name = 'emitter';
  e.position.y = 0.145;
  scene.add(e);
  return seatHilt(scene);
};

describe('the saber blade', () => {
  it('comes out fast and goes back slow, from nothing to all of it', () => {
    expect(igniteShare(0, true)).toBe(0);
    expect(igniteShare(1, true)).toBe(1);
    expect(igniteShare(0.5, true)).toBeGreaterThan(0.5);
    expect(igniteShare(0.5, false)).toBeLessThan(0.5);
  });

  it('flickers a little, the same every run', () => {
    let lo = 9;
    let hi = 0;
    for (let t = 0; t < 3; t += 1 / 240) {
      const f = flickerAt(t, 3);
      lo = Math.min(lo, f);
      hi = Math.max(hi, f);
      expect(flickerAt(t, 3)).toBe(f);
    }
    expect(lo).toBeGreaterThan(1 - 1.16 * BLADE.flicker);
    expect(hi).toBeLessThan(1 + 1.16 * BLADE.flicker);
    expect(hi - lo).toBeGreaterThan(BLADE.flicker);
  });

  it('lays its trail on the arc the blade swept, not across the chord', () => {
    // a blade turned a quarter turn about its base between two frames
    const history = [
      { a: [0, 0, 0], b: [1, 0, 0], t: 0.02, on: true },
      { a: [0, 0, 0], b: [0, 1, 0], t: 0, on: true },
    ];
    const out = new Float32Array(20 * 6);
    out.ages = new Float32Array(20);
    const n = trailRows(history, 0.02, 20, out);
    expect(n).toBe(20);
    for (let i = 0; i < n; i++) {
      const tip = [out[i * 6 + 3], out[i * 6 + 4], out[i * 6 + 5]];
      expect(Math.hypot(...tip)).toBeCloseTo(1, 5); // every row the blade's full length
    }
    expect(out.ages[0]).toBeCloseTo(0, 5);
    expect(out.ages[n - 1]).toBeCloseTo(0.02 / BLADE.trailSeconds, 5);
    for (let i = 1; i < n; i++) expect(out.ages[i]).toBeGreaterThanOrEqual(out.ages[i - 1]);
  });

  it('leaves no trail across a blade that was off', () => {
    const out = new Float32Array(10 * 6);
    out.ages = new Float32Array(10);
    const n = trailRows([{ a: [0, 0, 0], b: [1, 0, 0], t: 1, on: true }, { a: [0, 0, 0], b: [0, 1, 0], t: 0.99, on: false }], 1, 10, out);
    expect(n).toBe(0);
  });

  it('stands its blade out of the grip the way it is pointed, its lights along it', () => {
    const scene = new T.Scene();
    const blade = createSaberBlade(scene, { color: 'crimson' });
    blade.pose(new T.Vector3(1, 1, 0), new T.Vector3(0, 0, 1));
    blade.update(1 / 60, 0);
    expect(blade.seg.a.z).toBeCloseTo(BLADE.gripOffset + 0.002, 4);
    expect(blade.seg.b.distanceTo(blade.seg.a)).toBeCloseTo(BLADE.length, 4);
    expect(blade.lights).toHaveLength(2);
    expect(blade.lights[0].position.z).toBeCloseTo(blade.seg.a.z + BLADE.length * BLADE.lightAt[0], 4);
    expect(blade.lights[0].color.r).toBeGreaterThan(blade.lights[0].color.g * 5);
    expect(COLORS.crimson[0]).toBe(1);
    // swung: the tip's speed is how far it went over the frame
    blade.pose(new T.Vector3(1, 1, 0), new T.Vector3(1, 0, 0));
    blade.update(1 / 60, 1 / 60);
    expect(blade.tipSpeed).toBeGreaterThan(60);
    blade.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('ignites and retracts cleanly from the emitter mouth over ~180 ms', () => {
    const scene = new T.Scene();
    const blade = createSaberBlade(scene, { color: 'azure' });
    blade.pose(new T.Vector3(0, 1, 0), new T.Vector3(0, 1, 0));
    blade.retract();
    for (let i = 0; i < 30; i++) blade.update(1 / 60, i / 60);
    expect(blade.on).toBe(false);
    expect(blade.length).toBe(0);
    expect(BLADE.igniteTime).toBeCloseTo(0.18, 2);
    blade.ignite();
    blade.update(BLADE.igniteTime * 0.5, 0.6);
    expect(blade.on).toBe(true);
    expect(blade.length).toBeGreaterThan(BLADE.length * 0.5);
    expect(blade.length).toBeLessThan(BLADE.length);
    blade.update(BLADE.igniteTime * 0.6, 0.72);
    expect(blade.length).toBeCloseTo(BLADE.length, 4);
    blade.dispose();
  });

  it('sub-steps multi-frame slashes along a smooth Catmull-Rom arc preserving exact blade length', () => {
    const history = [
      { a: [0.2, 0, 0], b: [0.2, 0, 1], t: 0.04, on: true },
      { a: [0.1, 0, 0], b: [0.1 + Math.SQRT1_2, 0, Math.SQRT1_2], t: 0.02, on: true },
      { a: [0, 0, 0], b: [1, 0, 0], t: 0, on: true },
    ];
    const out = new Float32Array(36 * 6);
    out.ages = new Float32Array(36);
    const n = trailRows(history, 0.04, 36, out);
    expect(n).toBeGreaterThanOrEqual(30);
    for (let i = 0; i < n; i++) {
      const a = [out[i * 6], out[i * 6 + 1], out[i * 6 + 2]];
      const b = [out[i * 6 + 3], out[i * 6 + 4], out[i * 6 + 5]];
      expect(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])).toBeCloseTo(1, 4);
    }
  });

  it('supports single, double, dual and crossguard emitter shrouds with exact bore origins', () => {
    const scene = new T.Scene();
    const grip = new T.Vector3(0, 1, 0);
    const dir = new T.Vector3(0, 1, 0);
    const palm = new T.Vector3(0, 0, 1);

    const dbl = createSaberBlade(scene, { color: 'crimson', style: 'double' });
    dbl.pose(grip, dir, palm);
    dbl.update(1 / 60, 0);
    expect(dbl.emitters).toHaveLength(2);
    expect(dbl.emitters[0].dir.dot(dbl.emitters[1].dir)).toBeCloseTo(-1, 5);
    expect(dbl.emitters[0].mouth.y - dbl.emitters[1].mouth.y).toBeCloseTo(Math.abs(HILT_STYLES.double.rear.y) + 2 * BLADE.emitterOrigin, 4);
    dbl.dispose();

    const dual = createSaberBlade(scene, { color: 'emerald', style: 'dual' });
    dual.pose(grip, dir, palm);
    dual.update(1 / 60, 0);
    expect(dual.full).toBe(HILT_STYLES.dual.length);
    expect(dual.seg.a.y).toBeCloseTo(grip.y + HILT_STYLES.dual.gripOffset + BLADE.emitterOrigin, 4);
    dual.dispose();

    const cg = createSaberBlade(scene, { color: 'crimson', style: 'crossguard' });
    cg.pose(grip, dir, palm);
    cg.update(1 / 60, 0);
    expect(cg.emitters).toHaveLength(3);
    const [main, qL, qR] = cg.emitters;
    expect(Math.abs(qL.dir.dot(main.dir))).toBeLessThan(1e-5);
    expect(Math.abs(qR.dir.dot(main.dir))).toBeLessThan(1e-5);
    expect(qL.dir.dot(qR.dir)).toBeCloseTo(-1, 5);
    expect(qL.mouth.distanceTo(qR.mouth)).toBeCloseTo(2 * (HILT_STYLES.crossguard.quillons.x + BLADE.emitterOrigin), 4);
    // staggered quillon ignition: still hidden during the first 25% of main ignition
    cg.retract();
    for (let i = 0; i < 30; i++) cg.update(1 / 60, i / 60);
    cg.ignite();
    cg.update(BLADE.igniteTime * 0.2, 1);
    expect(cg.emitters[0].length).toBeGreaterThan(0.1);
    expect(cg.emitters[1].length).toBe(0);
    cg.update(BLADE.igniteTime * 0.9, 1.2);
    expect(cg.emitters[1].length).toBeCloseTo(HILT_STYLES.crossguard.quillons.length, 3);
    cg.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('takes a hilt file once it comes, its emitter at the blade’s mouth, the machined hilt hidden under it', async () => {
    const scene = new T.Scene();
    const blade = createSaberBlade(scene, { color: 'crimson', hiltUrl: '/models/seven-forms/hilt-vader.glb', hiltLoader: async () => hiltFile() });
    expect(blade.hilt.visible).toBe(true);
    expect(await blade.hiltReady).toBe(true);
    expect(blade.hilt.visible).toBe(false);
    expect(blade.hiltFile.parent).toBe(blade.root);
    blade.pose(new T.Vector3(0, 1, 0), new T.Vector3(0, 1, 0));
    blade.update(1 / 60, 0);
    const mouth = new T.Vector3().setFromMatrixPosition(blade.hiltFile.getObjectByName('emitter').matrixWorld);
    // (the blade leaves from inside the file's emitter well: its mouth a few millimetres above where the blade starts)
    expect(mouth.y - blade.seg.a.y).toBeCloseTo(HILT_RIM - BLADE.emitterOrigin, 5);
    expect(Math.hypot(mouth.x - blade.seg.a.x, mouth.z - blade.seg.a.z)).toBeLessThan(1e-6);
    blade.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('keeps its machined hilt where the file does not come, for the other styles, and once dropped', async () => {
    const scene = new T.Scene();
    const failed = createSaberBlade(scene, { hiltUrl: '/x.glb', hiltLoader: async () => null });
    expect(await failed.hiltReady).toBe(false);
    expect(failed.hilt.visible).toBe(true);
    let asked = 0;
    const staff = createSaberBlade(scene, { style: 'double', hiltUrl: '/x.glb', hiltLoader: async () => (asked++, hiltFile()) });
    expect(await staff.hiltReady).toBe(false);
    expect(asked).toBe(0);
    let resolve;
    const late = createSaberBlade(scene, { hiltUrl: '/x.glb', hiltLoader: () => new Promise((r) => (resolve = r)) });
    late.dispose();
    const seated = hiltFile();
    resolve(seated);
    expect(await late.hiltReady).toBe(false);
    expect(seated.parent).toBeNull();
    failed.dispose();
    staff.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('lights brighter on a clash, and its ribbon wakes at a lower tip speed', () => {
    const scene = new T.Scene();
    const blade = createSaberBlade(scene, { color: 'azure' });
    blade.pose(new T.Vector3(0, 1, 0), new T.Vector3(0, 1, 0));
    blade.update(1 / 60, 0);
    const calm = blade.lights[0].intensity;
    blade.clash(1);
    blade.update(1 / 60, 0);
    expect(blade.lights[0].intensity).toBeGreaterThan(calm * 2);
    expect(BLADE.lightIntensity).toBeCloseTo(3.1, 5);
    expect(BLADE.lightDecay).toBeCloseTo(1.45, 5);
    expect(BLADE.trailOnset).toBeLessThan(1);
    blade.dispose();
  });
});
