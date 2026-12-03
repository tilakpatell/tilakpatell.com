import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHomeGate, paintUniverse } from './homeGateDraw';
import { HOME_GATE } from './homeGate';
import { UNIVERSES } from '../universe/shared/space';

// a canvas that only counts what's drawn on it (Node has none)
const fakeCanvas = (size) => {
  const calls = [];
  const ctx = new Proxy(
    { createRadialGradient: () => ({ addColorStop() {} }) },
    { get: (t, k) => (k in t ? t[k] : (...a) => void calls.push([k, ...a])), set: (t, k, v) => ((t[k] = v), true) },
  );
  return { width: size, height: size, calls, getContext: () => ctx };
};

describe('paintUniverse', () => {
  it('paints the sun, the stations’ ring and a light for everywhere on the map', () => {
    const c = fakeCanvas(256);
    paintUniverse(c.getContext('2d'), 256, UNIVERSES);
    const fills = c.calls.filter(([k]) => k === 'fill').length;
    const empty = fakeCanvas(256);
    paintUniverse(empty.getContext('2d'), 256, []);
    // (one more glow for each place than the empty universe's sky, stars and sun)
    expect(fills - empty.calls.filter(([k]) => k === 'fill').length).toBe(UNIVERSES.length);
    expect(c.calls.filter(([k]) => k === 'stroke')).toHaveLength(1);
  });
  it('keeps every mark inside the mouth', () => {
    const c = fakeCanvas(256);
    paintUniverse(c.getContext('2d'), 256, UNIVERSES);
    for (const [k, x, y, r] of c.calls) if (k === 'arc') expect(Math.hypot(x - 128, y - 128) + (r < 128 ? r : 0)).toBeLessThanOrEqual(128 + 1e-6);
  });
});

describe('createHomeGate', () => {
  const make = (o) => createHomeGate({ universes: UNIVERSES, canvasOf: fakeCanvas, ...o });
  it('is hidden till it’s placed, then stands where it’s put', () => {
    const g = make();
    const cam = new THREE.PerspectiveCamera();
    g.update(0, 0, cam);
    expect(g.group.visible).toBe(false);
    g.place([10, 20, -30]);
    g.update(0, 0, cam);
    expect(g.group.visible).toBe(true);
    expect(g.group.position.toArray()).toEqual([10, 20, -30]);
    g.update(1, 1 / 60, cam, false); // (in a jump's tunnel, inside a level's own area)
    expect(g.group.visible).toBe(false);
    g.dispose();
  });
  it('faces whoever’s looking', () => {
    const g = make();
    const cam = new THREE.PerspectiveCamera();
    cam.quaternion.setFromEuler(new THREE.Euler(0.3, 1.1, -0.2));
    g.place([0, 0, 0]);
    g.update(2, 1 / 60, cam);
    expect(g.group.quaternion.angleTo(cam.quaternion)).toBeCloseTo(0, 6);
    g.dispose();
  });
  it('is drawn with built-in materials alone, its ring the size the rules fly through', () => {
    const g = make();
    const kinds = new Set();
    let ring = null;
    g.group.traverse((o) => {
      if (o.material) kinds.add(o.material.type);
      if (o.geometry?.type === 'TorusGeometry' && !ring) ring = o;
    });
    expect([...kinds].sort()).toEqual(['MeshBasicMaterial', 'PointsMaterial', 'SpriteMaterial']);
    expect(ring.geometry.parameters.radius).toBe(HOME_GATE.r);
    g.dispose();
  });
  it('draws its motes in from the rim, and fewer on a small tier', () => {
    const g = make();
    const points = g.group.children.find((o) => o.isPoints);
    const pos = points.geometry.attributes.position;
    const outOf = (i) => Math.hypot(pos.getX(i), pos.getY(i));
    g.place([0, 0, 0]);
    const cam = new THREE.PerspectiveCamera();
    g.update(0, 0, cam);
    const before = outOf(0);
    g.update(0.05, 0.05, cam);
    const after = outOf(0);
    expect(after < before || after > HOME_GATE.r * 0.8).toBe(true); // (further in, or round again from the rim)
    for (let i = 0; i < pos.count; i++) expect(outOf(i)).toBeLessThanOrEqual(HOME_GATE.r);
    const small = make({ small: true });
    expect(small.group.children.find((o) => o.isPoints).geometry.attributes.position.count).toBeLessThan(pos.count);
    g.dispose();
    small.dispose();
  });
  it('flashes as you go through, and lets go of everything it made', () => {
    const g = make();
    const cam = new THREE.PerspectiveCamera();
    g.place([0, 0, 0]);
    g.update(0, 1 / 60, cam);
    const ring = g.group.children.find((o) => o.geometry?.type === 'TorusGeometry');
    const calm = ring.material.color.r;
    g.flash();
    g.update(0, 1 / 60, cam);
    expect(ring.material.color.r).toBeGreaterThan(calm * 2);
    g.dispose();
    expect(g.group.children).toHaveLength(0);
  });
});
