import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { HILTS, HILT_RIM, dropHilt, loadHilt, seatHilt } from './saberHilt';

// a hilt as the files hold one: 0.29 m along +y, its origin at its middle, `emitter` at the top, a button at +z
function file({ emitter = true } = {}) {
  const scene = new T.Group();
  const hilt = new T.Group();
  hilt.name = 'hilt';
  const body = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.29), new T.MeshStandardMaterial());
  const button = new T.Mesh(new T.BoxGeometry(0.004, 0.004, 0.004), new T.MeshStandardMaterial());
  button.name = 'button';
  button.position.set(0, -0.009, 0.0215);
  hilt.add(body, button);
  if (emitter) {
    const e = new T.Object3D();
    e.name = 'emitter';
    e.position.set(0, 0.145, 0);
    hilt.add(e);
  }
  scene.add(hilt);
  return scene;
}

const worldOf = (o) => new T.Vector3().setFromMatrixPosition(o.matrixWorld);

describe('a hilt from a file', () => {
  it('seats its emitter at the machined shroud’s rim, the hilt down its length below it', () => {
    const root = new T.Group();
    const seated = seatHilt(file());
    root.add(seated);
    root.updateMatrixWorld(true);
    const e = worldOf(seated.getObjectByName('emitter'));
    expect(e.x).toBeCloseTo(0, 6);
    expect(e.y).toBeCloseTo(HILT_RIM, 6);
    expect(e.z).toBeCloseTo(0, 6);
    const box = new T.Box3().setFromObject(seated.getObjectByName('hilt').children[0]);
    expect(box.max.y).toBeCloseTo(HILT_RIM, 4);
    expect(box.min.y).toBeCloseTo(HILT_RIM - 0.29, 4);
  });

  it('turns the file’s controls from +z to +x, where the machined hilt has its box', () => {
    const root = new T.Group();
    root.add(seatHilt(file()));
    root.updateMatrixWorld(true);
    const b = worldOf(root.getObjectByName('button'));
    expect(b.x).toBeCloseTo(0.0215, 5);
    expect(Math.abs(b.z)).toBeLessThan(1e-6);
  });

  it('wants an emitter: a file without one is not seated', () => {
    expect(seatHilt(file({ emitter: false }))).toBeNull();
    expect(seatHilt(null)).toBeNull();
  });

  it('loads a copy a call, and comes back empty when the file does not', async () => {
    const shared = { scene: file() };
    const load = async () => shared;
    const copy = (g) => g.scene.clone(true);
    const a = await loadHilt('/h.glb', { load, copy });
    const b = await loadHilt('/h.glb', { load, copy });
    expect(a).not.toBe(b);
    expect(a.getObjectByName('emitter')).not.toBe(b.getObjectByName('emitter'));
    expect(await loadHilt('/h.glb', { load: async () => null, copy })).toBeNull();
    expect(await loadHilt('/h.glb', { load: async () => Promise.reject(new Error('404')), copy })).toBeNull();
    expect(await loadHilt('', { load, copy })).toBeNull();
  });

  it('drops a seated hilt out of its parent, freeing its own materials', () => {
    const root = new T.Group();
    const seated = seatHilt(file());
    root.add(seated);
    let freed = 0;
    seated.traverse((o) => o.material?.addEventListener('dispose', () => freed++));
    dropHilt(seated);
    expect(root.children).toHaveLength(0);
    expect(freed).toBe(2);
    expect(() => dropHilt(null)).not.toThrow();
  });

  it('names a hilt file for each fighter, beside its figure', () => {
    expect(HILTS.vader).toBe('models/seven-forms/hilt-vader.glb');
    expect(HILTS.duelist).toBe('models/seven-forms/hilt-duelist.glb');
  });
});
