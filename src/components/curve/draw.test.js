import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSky } from './sky';
import { createWall } from './wall';
import { createSun } from './sun';
import { createPortalDraw } from './portalDraw';
import { bubbles } from './bubbles';
import { LOOK } from './look';

// what a builder made, and whether each geometry and material was let go
function watch(group) {
  const made = [];
  group.traverse((o) => {
    if (o.geometry) made.push(o.geometry);
    if (o.material) made.push(...[o.material].flat());
  });
  const gone = new Set();
  for (const m of made) m.addEventListener('dispose', () => gone.add(m));
  return { made, gone };
}

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30000);
const ship = { x: 0, y: 0, z: -5800, heading: 0 };

describe('the Curve’s look', () => {
  it('says what it is drawn as', () => {
    expect(LOOK.art).toBe('own');
    expect(LOOK.why.art).toMatch(/show/);
  });
  for (const [name, make, step] of [
    ['sky', (g) => createSky(g), (d) => d.update(camera, 1)],
    ['wall', (g) => createWall(g, bubbles()), (d) => d.update(1, ship, 0.8, [0, 0, -6000], 0.5)],
    ['sun', (g) => createSun(g), (d) => d.update(1, camera)],
    ['portal', (g) => createPortalDraw(g), (d) => (d.show({ at: [0, 0, -10], normal: [0, 0, -1], heading: 0 }, 0.7, 1), d.hide())],
  ])
    it(`builds the ${name}, draws a frame, and lets everything go`, () => {
      const g = new THREE.Group();
      const d = make(g);
      const w = watch(g);
      expect(w.made.length).toBeGreaterThan(0);
      step(d);
      d.dispose();
      expect(g.children).toHaveLength(0);
      for (const m of w.made) expect(w.gone.has(m)).toBe(true);
    });
});
