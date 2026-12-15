import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createReentry } from './reentry';

// (the puffs' picture is drawn on a canvas: a stand-in that takes the pixels, as models.test.js's)
const ctx = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} };
beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }));
afterAll(() => vi.unstubAllGlobals());

// where the white-out is drawn for a camera: its middle's depth in front of the lens, and its
// half-width over that (the tangent of half the widest view it fills)
const whiteFor = (show, near) => {
  const white = show.group.children.find((o) => o.renderOrder === 1000);
  const camera = new THREE.PerspectiveCamera(56, 1.6, near, 45000);
  camera.position.set(3, 4, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  white.onBeforeRender(null, null, camera);
  const at = new THREE.Vector3().setFromMatrixPosition(white.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  const half = new THREE.Vector3().setFromMatrixColumn(white.matrixWorld, 0).length() / 2;
  return { depth: -at.z, across: [at.x, at.y], fill: half / -at.z };
};

describe('the entry show', () => {
  it('keeps the white-out in front of the lens, whatever the near plane', () => {
    const show = createReentry({ small: true });
    const tan80 = Math.tan((80 * Math.PI) / 180);
    // (on foot, the lens's near plane is 0.004: where it always was, 0.02 in front)
    const foot = whiteFor(show, 0.004);
    expect(foot.depth).toBeCloseTo(0.02, 12);
    expect(foot.fill).toBeCloseTo(tan80, 9);
    // (flying, it's 0.06 behind the ship, further out the further off: never cut off by it)
    for (const near of [0.06, 0.3, 6]) {
      const w = whiteFor(show, near);
      expect(w.depth).toBeGreaterThan(near);
      expect(w.fill).toBeCloseTo(tan80, 9);
      w.across.forEach((v) => expect(Math.abs(v)).toBeLessThan(1e-9 * near * 1e3));
    }
    show.dispose();
  });
});

it('fits the bow shock to the actual hull, even on a bank and away from the map origin', async () => {
  const { shockShape } = await import('./reentry');
  const pivot = new THREE.Group();
  const group = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 10), new THREE.MeshBasicMaterial());
  pivot.add(hull);
  pivot.scale.setScalar(2);
  pivot.rotation.y = 0.3;
  group.add(pivot);
  group.rotation.x = -1.5;
  group.position.set(50000, 1200, 70000);
  const shape = shockShape({ pivot, group });
  expect(shape.x).toBeCloseTo(16);
  expect(shape.y).toBeCloseTo(6);
  expect(shape.z).toBeCloseTo(20);
  const show = createReentry();
  show.start();
  show.update(0, { ship: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0), size: 20, shape, fx: { burn: 1, cloud: 0, white: 0 }, t: 0 });
  const sheath = show.group.children[0];
  expect(sheath.scale.x / sheath.scale.y).toBeCloseTo(8 / 3);
  expect(sheath.position.z).toBeLessThan(-10);
  show.dispose();
  hull.geometry.dispose();
  hull.material.dispose();
});

describe('the light on the hull and in the deck', () => {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const frame = {
    ship: v(0, 10, 0), dir: v(0, 0, -1), up: v(0, 1, 0), sun: v(1, 1, 0).normalize(),
    cam: { pos: v(0, 10, 2), look: v(0, 10, 0), up: v(0, 1, 0) },
    size: 1, origin: v(65000, 90, 10), t: 2,
    fx: { burn: 1, cloud: 0, white: 0 },
  };
  const slots = (n) => Array.from({ length: n }, () => new THREE.PointLight(0xffffff, 0));

  it('fits a smooth shock front at the nose and a continuous seam all the way down the wake', () => {
    const show = createReentry();
    const { position, normal } = show.group.children[0].geometry.attributes;
    for (const start of [0, position.count / 2]) {
      const nose = new THREE.Vector3().fromBufferAttribute(normal, start);
      expect(nose.z).toBeCloseTo(1, 6);
      const edge = start + position.count / 2 - 1;
      const seam = new THREE.Vector3().fromBufferAttribute(normal, edge);
      expect(seam.distanceTo(new THREE.Vector3().fromBufferAttribute(normal, edge - 80))).toBeLessThan(1e-6);
    }
    show.dispose();
  });

  it.each([1, 4])('borrows %i existing lights, scales their power and returns them on fallback, cancellation and disposal', (n) => {
    const show = createReentry({ small: n === 1 });
    const lamps = slots(n);
    show.start();
    show.update(0, { ...frame, lamps });
    const power = lamps[0].intensity;
    expect(power).toBeGreaterThan(0);
    expect(lamps[0].position.z).toBeLessThan(frame.origin.z);
    expect(lamps[0].position.x).toBeCloseTo(frame.origin.x);
    show.update(0, { ...frame, lamps, size: 30 });
    expect(lamps[0].intensity).toBeCloseTo(power * 900);
    show.update(0, frame);
    expect(lamps.every((lamp) => !lamp.intensity)).toBe(true);
    show.update(0, { ...frame, lamps });
    show.releaseLights();
    expect(lamps.every((lamp) => !lamp.intensity)).toBe(true);
    show.update(0, { ...frame, lamps });
    show.update(0, { ...frame, lamps, fx: { ...frame.fx, white: 1 } });
    expect(lamps.every((lamp) => !lamp.intensity)).toBe(true);
    show.update(0, { ...frame, lamps });
    show.stop();
    expect(lamps.every((lamp) => !lamp.intensity)).toBe(true);
    show.start();
    show.update(0, { ...frame, lamps });
    show.dispose();
    expect(lamps.every((lamp) => !lamp.intensity)).toBe(true);
  });

  it.each([true, false])('layers the shared 3D sky field at the correct optical depth with fewer slices = %s', (small) => {
    const show = createReentry({ small });
    const lamps = slots(small ? 1 : 4);
    show.start();
    const fx = { burn: 0, cloud: 0.7, white: 0.025, murk: 0.92 };
    show.update(0.016, { ...frame, lamps, fx });
    const decks = show.group.children.filter((o) => o.material.uniforms?.uDepth);
    expect(decks).toHaveLength(1);
    const [pass] = decks;
    expect(pass.isInstancedMesh && pass.visible && pass.material.depthTest && !pass.material.depthWrite).toBe(true);
    const sizes = Array.from({ length: pass.count }, (_, i) => pass.geometry.attributes.aPuff.getW(i));
    // One draw in depth order, the negative distances of the slices
    // followed by the positive widths of the foreground wisps.
    const slices = small ? 2 : 4;
    const depths = sizes.slice(0, slices);
    expect(depths.every((value) => value < 0)).toBe(true);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    expect(sizes.length).toBeGreaterThan(slices);
    expect(sizes.slice(slices).every((size) => size > 0)).toBe(true);
    const { uDepth, uSun, uEye, uFine } = pass.material.uniforms;
    expect(1 - Math.exp(-slices * uDepth.value)).toBeCloseTo(fx.murk);
    expect(uFine.value.isData3DTexture).toBe(true);
    expect(uSun.value.equals(frame.sun)).toBe(true);
    const previous = uEye.value.clone();
    show.update(0.016, { ...frame, lamps, fx, t: 2.016 });
    expect(uEye.value.distanceTo(previous)).toBeGreaterThan(0);
    expect(lamps.some((lamp) => lamp.intensity > 0)).toBe(true);
    show.update(0, { ...frame, lamps, fx: { ...fx, cloud: 0 } });
    expect(pass.count).toBe(slices);
    show.update(0, { ...frame, lamps, fx: { burn: 0, cloud: 0, white: 0 } });
    expect(lamps.every((lamp) => !lamp.intensity)).toBe(true);
    expect(pass.visible).toBe(false);
    show.dispose();
  });

  it('keeps a large hull’s cloud bounce off the planet under it', () => {
    const show = createReentry();
    const lamps = slots(4);
    const radius = 100;
    show.start();
    show.update(0, { ...frame, lamps, ship: v(0, 126, 0), size: 43.2, radius, fx: { burn: 0, cloud: 1, white: 0 } });
    const lit = lamps.filter((lamp) => lamp.intensity > 0);
    expect(lit.length).toBeGreaterThan(0);
    for (const lamp of lit) {
      expect(lamp.distance).toBeGreaterThan(0);
      expect(lamp.position.distanceTo(frame.origin) - lamp.distance).toBeGreaterThan(radius);
    }
    show.dispose();
  });
});
