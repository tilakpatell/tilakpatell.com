import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { fit, forgetModelThings, glowing, loadModelThing } from './portalSpillModelLoad';
import { MODEL_THINGS } from './portalSpillModels';

const scene = () => {
  const s = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1), new THREE.MeshStandardMaterial());
  m.position.set(10, 0, 0);
  s.add(m);
  return s;
};

afterEach(forgetModelThings);

describe("a rift model, loaded", () => {
  it('is centred and a unit along its longest side', () => {
    const got = fit(scene(), null);
    got.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(got).getSize(new THREE.Vector3());
    const mid = new THREE.Box3().setFromObject(got).getCenter(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1, 5);
    expect(size.y).toBeCloseTo(0.5, 5);
    expect(mid.length()).toBeLessThan(1e-6);
  });

  it('keeps its PBR material, and where it glows takes a copy with an emissive map of the glowing parts', () => {
    const s = scene();
    const was = s.children[0].material;
    was.map = new THREE.Texture({ width: 2, height: 1 });
    // a 2 × 1 base colour: one pixel the crystal's magenta, one grey
    const px = { data: new Uint8ClampedArray([230, 20, 220, 255, 128, 128, 128, 255]) };
    const ctx = { drawImage() {}, getImageData: () => px, putImageData() {} };
    const canvas = (w, h) => ({ width: w, height: h, getContext: () => ctx });
    const got = fit(s, MODEL_THINGS.crystal.glow, { canvas });
    let mat = null;
    got.traverse((o) => o.isMesh && (mat = o.material));
    expect(mat).not.toBe(was);
    expect(mat.isMeshStandardMaterial).toBe(true);
    expect(mat.emissiveIntensity).toBe(MODEL_THINGS.crystal.glow.gain);
    expect(mat.emissiveIntensity).toBeGreaterThan(1); // (over the bloom's threshold)
    expect(mat.emissiveMap).toBeTruthy();
    expect([...px.data.slice(0, 3)].some((x) => x > 200)).toBe(true); // the magenta shines
    expect([...px.data.slice(4, 7)]).toEqual([0, 0, 0]); // the grey does not
    // (no canvas, as in Node: the material as it was)
    expect(glowing(was, MODEL_THINGS.battery.glow, { canvas: () => null })).toBe(was);
  });

  it('loads once a kind, and a failed load is asked again', async () => {
    let asks = 0;
    const bad = () => (asks++, Promise.resolve(null));
    expect(await loadModelThing('seeds', { load: bad })).toBeNull();
    const good = (url) => (asks++, expect(url).toContain('rift-mega-seeds'), Promise.resolve({ scene: scene() }));
    const a = await loadModelThing('seeds', { load: good });
    const b = await loadModelThing('seeds', { load: good });
    expect(a).toBe(b);
    expect(a.root.isGroup).toBe(true);
    expect(asks).toBe(2);
    expect(await loadModelThing('nothing')).toBeNull();
  });
});
