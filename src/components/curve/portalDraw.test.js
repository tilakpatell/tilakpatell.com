import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPortalDraw } from './portalDraw';
import { PORTAL } from './travel';

// the Curve’s chase camera, looking down −z from the middle
const camera = () => {
  const c = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 30000);
  c.updateProjectionMatrix();
  return c;
};
const EDGE = 0.9 * 1.2 * PORTAL.r;
const half = (deg) => Math.tan(((deg / 2) * Math.PI) / 180);

describe('where Rick’s portal shows, for the crossing home to take it up', () => {
  it('is its middle and its own x and y out to its edge, in half-heights, mirrored seen from behind', () => {
    const g = new THREE.Group();
    const d = createPortalDraw(g);
    // shot ahead along the ship’s nose, away from the camera, 10 off
    d.show({ at: [0, 0, -10], normal: [0, 0, -1] }, 1, 0);
    const s = d.onScreen(camera());
    expect(s.at[0]).toBeCloseTo(0, 9);
    expect(s.at[1]).toBeCloseTo(0, 9);
    const r = EDGE / (10 * half(34));
    expect(Math.hypot(...s.x)).toBeCloseTo(r, 6);
    expect(Math.hypot(...s.y)).toBeCloseTo(r, 6);
    expect(s.x[0] * s.y[1] - s.y[0] * s.x[1]).toBeCloseTo(-r * r, 6); // (its back: mirrored)
    d.show({ at: [0, 1, -10], normal: [0, 0, 1] }, 0.5, 0);
    const t = d.onScreen(camera());
    expect(t.at[1]).toBeCloseTo(1 / (10 * half(34)), 6);
    expect(t.x[0] * t.y[1] - t.y[0] * t.x[1]).toBeCloseTo((r / 2) ** 2, 6); // (half open; its face: not)
    d.dispose();
  });

  it('moves the spill to the open portal and extinguishes it on close', () => {
    const g = new THREE.Group();
    const d = createPortalDraw(g);
    const spill = g.children.find((o) => o.isPointLight);
    expect(spill.intensity).toBe(0);
    d.show({ at: [4, 1, -2], normal: [0, 1, 0] }, 0.7, 2);
    expect(spill.position.toArray()).toEqual([4, 1, -2]);
    expect(spill.intensity).toBeGreaterThan(0);
    d.hide();
    expect(spill.intensity).toBe(0);
    d.dispose();
    expect(g.children).toHaveLength(0);
  });

  it('is none while it isn’t shown, or not all before the camera', () => {
    const g = new THREE.Group();
    const d = createPortalDraw(g);
    expect(d.onScreen(camera())).toBeNull();
    d.show({ at: [0, 0, 10], normal: [0, 0, 1] }, 1, 0);
    expect(d.onScreen(camera())).toBeNull();
    d.hide();
    expect(d.onScreen(camera())).toBeNull();
    d.dispose();
  });
});
