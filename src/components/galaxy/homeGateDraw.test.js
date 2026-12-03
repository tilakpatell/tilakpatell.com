import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHomeGate, paintSky, paintUniverse } from './homeGateDraw';
import { HOME_GATE } from './homeGate';
import { LOOK } from './look';
import { UNIVERSES } from '../universe/shared/space';

// a canvas that only counts what's drawn on it (Node has none)
const fakeCanvas = (size) => {
  const calls = [];
  const ctx = new Proxy(
    { createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) },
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
    // (one more glow for each place than the empty universe's sun)
    expect(fills - empty.calls.filter(([k]) => k === 'fill').length).toBe(UNIVERSES.length);
    // (the stations' ring and the two faint ones the worlds lie between)
    expect(c.calls.filter(([k]) => k === 'stroke')).toHaveLength(3);
  });
  it('keeps every mark inside the mouth, on both its layers', () => {
    for (const paint of [paintUniverse, paintSky]) {
      const c = fakeCanvas(256);
      paint(c.getContext('2d'), 256, UNIVERSES);
      const arcs = c.calls.filter(([k]) => k === 'arc');
      expect(arcs.length).toBeGreaterThan(10);
      for (const [, x, y, r] of arcs) expect(Math.hypot(x - 128, y - 128) + (r < 128 ? r : 0)).toBeLessThanOrEqual(128 + 1e-6);
    }
  });
  it('paints the same sky every time', () => {
    const [a, b] = [fakeCanvas(256), fakeCanvas(256)];
    paintSky(a.getContext('2d'), 256);
    paintSky(b.getContext('2d'), 256);
    expect(a.calls).toEqual(b.calls);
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
  it('lights whoever comes up to it, from beside the group, and goes out when it’s hidden', () => {
    const g = make();
    const cam = new THREE.PerspectiveCamera();
    // (not in the group: a light that left the scene with it would change the count of lights, and every lit material would build again)
    expect(g.light.isPointLight).toBe(true);
    expect(g.light.parent).toBeNull();
    let lights = 0;
    g.group.traverse((o) => (lights += o.isLight ? 1 : 0));
    expect(lights).toBe(0);
    g.update(0, 0, cam);
    expect(g.light.intensity).toBe(0);
    g.place([10, 20, -30]);
    g.update(0, 1 / 60, cam);
    expect(g.light.position.toArray()).toEqual([10, 20, -30]);
    expect(g.light.intensity).toBeGreaterThan(0);
    expect(g.light.distance).toBeGreaterThan(HOME_GATE.reach * 3);
    g.update(1, 1 / 60, cam, false);
    expect(g.light.intensity).toBe(0);
    g.dispose();
  });
  it('shows its glint from far off and lets the mouth’s own sun show up close, and keeps its corona a halo there', () => {
    const g = make();
    const cam = new THREE.PerspectiveCamera();
    const part = (name) => g.group.children.find((o) => o.name === name);
    g.place([0, 0, 0]);
    cam.position.set(0, 0, 600);
    g.update(0, 1 / 60, cam);
    expect(part('glint').visible).toBe(true);
    const far = part('corona').material.color.r;
    cam.position.set(0, 0, 30);
    g.update(0, 1 / 60, cam);
    expect(part('glint').visible).toBe(false);
    expect(part('corona').material.color.r).toBeLessThan(far * 0.6);
    g.dispose();
  });
  it('has a core hot enough for the galaxy’s bloom on a ring that’s a colour, not a light', () => {
    const g = make();
    const cam = new THREE.PerspectiveCamera();
    const part = (name) => g.group.children.find((o) => o.name === name);
    const luma = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    g.place([0, 0, 0]);
    for (const t of [0, 1, 2, 3]) {
      g.update(t, 1 / 60, cam);
      // (look.js's bloom: only light over 1.4 glows; the lens rounds off what's over 0.8, so the body stays near 1)
      expect(luma(part('core').material.color)).toBeGreaterThan(LOOK.bloom.threshold + 0.3);
      expect(luma(part('ring').material.color)).toBeLessThan(LOOK.bloom.threshold - LOOK.bloom.knee);
    }
    g.dispose();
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
