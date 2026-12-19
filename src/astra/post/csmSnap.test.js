import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { snapCascadeCamera, snapOrthoBounds, texelSize } from './csmSnap.js';

const SIZE = 2048;
const camera = (x, y, z) => {
  const c = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.1, 500);
  c.position.set(x, y, z);
  // the light's direction fixed: the camera and what it looks at move together
  c.lookAt(x - 3, y - 5, z - 2);
  return c;
};
// where a world point falls inside its texel, 0 to 1 each way
function phase(c, point) {
  c.updateMatrixWorld();
  const p = point.clone().applyMatrix4(c.matrixWorldInverse);
  const t = [(p.x - c.left) / texelSize(c.right - c.left, SIZE), (p.y - c.bottom) / texelSize(c.top - c.bottom, SIZE)];
  return t.map((v) => v - Math.floor(v));
}
const drift = (a, b) => Math.max(...a.map((v, i) => { const d = Math.abs(v - b[i]); return Math.min(d, 1 - d); }));

describe('the shadow camera held to its texels', () => {
  const point = new THREE.Vector3(3.217, 0.4, -7.913);

  it('a point stays where it was inside its texel as the camera slides by any fraction of one', () => {
    const texel = texelSize(80, SIZE);
    const first = camera(10, 60, 20);
    snapCascadeCamera(first, SIZE);
    const was = phase(first, point);
    let unsnapped = 0;
    for (let i = 1; i <= 40; i++) {
      const by = i * texel * 0.137;
      const c = camera(10 + by, 60 + by * 0.3, 20 - by * 0.7);
      unsnapped = Math.max(unsnapped, drift(phase(c, point), was));
      snapCascadeCamera(c, SIZE);
      expect(drift(phase(c, point), was)).toBeLessThan(1e-6);
    }
    // (without it the edge crawls: that is what this takes away)
    expect(unsnapped).toBeGreaterThan(0.2);
  });

  it('keeps the box’s size and moves it by less than a texel; a second snap changes nothing', () => {
    const c = camera(1234.567, 300, -987.654);
    const out = snapCascadeCamera(c, SIZE);
    expect(c.right - c.left).toBeCloseTo(80, 9);
    expect(c.top - c.bottom).toBeCloseTo(80, 9);
    expect(Math.abs(c.left + 40)).toBeLessThanOrEqual(out.texelX);
    expect(Math.abs(c.bottom + 40)).toBeLessThanOrEqual(out.texelY);
    const again = snapCascadeCamera(c, SIZE);
    expect(again.left).toBeCloseTo(out.left, 9);
    expect(again.bottom).toBeCloseTo(out.bottom, 9);
  });

  it('reads only the light’s turn from the matrix, and a map’s width and height apart', () => {
    const m = new THREE.Matrix4();
    const at = { left: -10, right: 10, top: 5, bottom: -5, position: { x: 0.013, y: 0.013, z: 0 }, mapSize: { width: 1000, height: 500 } };
    const a = snapOrthoBounds({ ...at, lightMatrixWorldInverse: m });
    const b = snapOrthoBounds({ ...at, lightMatrixWorldInverse: new THREE.Matrix4().makeTranslation(5, 6, 7) });
    expect(a).toEqual(b);
    expect([a.texelX, a.texelY]).toEqual([0.02, 0.02]);
    expect(a.left + 0.013).toBeCloseTo(-10, 9);
  });
});
