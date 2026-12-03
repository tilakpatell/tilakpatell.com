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
