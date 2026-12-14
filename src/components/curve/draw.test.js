import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSky } from './sky';
import { createWall } from './wall';
import { SUN_COLOUR, createSun } from './sun';
import { createPortalDraw } from './portalDraw';
import { bubbles } from './bubbles';
import { EXPOSURE, KEY, LOOK } from './look';
import { KEY as MAP_KEY } from '../universe/lighting';
import { ASTRA, exposureOf } from '../../lib/three/filmTone';
import { RICK_PORTAL_KEY } from '../../lib/three/rickPortal';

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
    expect(LOOK.why.art).toMatch(/photographed/);
    // (the lens maps the tone and owns the bloom: the look says why it keeps neither)
    expect(LOOK.tone).toBe('none');
    expect(LOOK.why.tone).toMatch(/lens/);
    expect(LOOK.bloom).toBe(false);
    expect(LOOK.why.bloom).toMatch(/lens/);
  });
  it('is lit at the universe map’s key and held at Astra’s exposure on it', () => {
    expect(KEY).toBe(MAP_KEY);
    // (a white face square to the sun sends back KEY / π, and lands on Astra’s exposure: the film’s own rule)
    expect((EXPOSURE * KEY) / Math.PI).toBeCloseTo(ASTRA.exposure, 12);
    expect(EXPOSURE).toBe(exposureOf(MAP_KEY));
    expect(LOOK.why.tone).toMatch(/film/);
  });
  it('shares its key with the portal’s light on a raw canvas, as the universe map does', () => {
    // (the crossing’s overlay shows Rick’s portal as these two maps expose it: lib/three/rickPortal.js)
    expect(RICK_PORTAL_KEY).toBe(KEY);
    expect(RICK_PORTAL_KEY).toBe(MAP_KEY);
  });
  it('gives its sun a colour that is a light’s: its brightest channel whole', () => {
    expect(Math.max(...SUN_COLOUR)).toBe(1);
    expect(Math.min(...SUN_COLOUR)).toBeGreaterThan(0);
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
