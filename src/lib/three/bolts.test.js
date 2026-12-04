import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOLT_OPTS, boltGeometry, boltMaterials, boltShells, coreColour, tintBolt } from './bolts';

describe('a blaster bolt', () => {
  it('is a thin core inside shells of its colour, each wider and fainter than the last', () => {
    const [core, ...shells] = boltShells(0.01, 0.6);
    expect(core).toMatchObject({ core: true, length: 0.6 });
    expect(shells.every((s) => !s.core)).toBe(true);
    expect(core.radius).toBeLessThan(shells[0].radius);
    for (let i = 1; i < shells.length; i++) {
      expect(shells[i].radius).toBeGreaterThan(shells[i - 1].radius);
      expect(shells[i].light).toBeLessThan(shells[i - 1].light);
    }
    // (the radius it's asked for is its body's, and its glow goes out past twice that)
    expect(shells.some((s) => Math.abs(s.radius - 0.01) < 1e-12)).toBe(true);
    const halo = shells[shells.length - 1];
    expect(halo.radius).toBeGreaterThan(0.02);
    // (its outermost is the last of a glow, not an edge: a tenth of white at a fleet's 6.5)
    expect(halo.light * 6.5).toBeLessThanOrEqual(0.1);
    // (and through its middle the shells add up to a colour past the bloom's 1.7 at that 6.5,
    // but under half of it: the body stays its colour, and white is the core's)
    const through = shells.reduce((n, s) => n + s.light, 0);
    expect(through * 6.5).toBeGreaterThan(1.7);
    expect(through).toBeLessThan(0.5);
  });

  it('is one geometry along z in two groups, the core’s its own', () => {
    const g = boltGeometry(0.01, 0.6);
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new THREE.Vector3());
    const halo = boltShells(0.01, 0.6).at(-1);
    expect(size.z).toBeCloseTo(halo.length, 5);
    expect(size.x).toBeCloseTo(halo.radius * 2, 5);
    expect(size.z).toBeGreaterThan(size.x * 5);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
    expect(g.groups.map((x) => x.materialIndex)).toEqual([1, 0]);
    expect(g.groups[0].count + g.groups[1].count).toBe(g.index.count);
    // (the core's triangles are the thin ones: none of them out past the core's radius)
    const p = g.attributes.position;
    for (let i = 0; i < g.groups[0].count; i++) {
      const v = g.index.getX(i);
      expect(Math.hypot(p.getX(v), p.getY(v))).toBeLessThanOrEqual(boltShells(0.01, 0.6)[0].radius + 1e-9);
    }
    g.dispose();
  });

  it('wears its colour round a core that is nearly white and hot enough to bloom', () => {
    const red = new THREE.Color(4, 0.3, 0.2);
    const [glow, core] = boltMaterials(red);
    expect(glow.color.r).toBeCloseTo(4);
    expect(glow).toMatchObject(BOLT_OPTS);
    // (post.js blooms what's over 1.7: every channel of the core is)
    expect(Math.min(core.color.r, core.color.g, core.color.b)).toBeGreaterThan(1.7);
    // (and it still leans the bolt's way)
    expect(core.color.r).toBeGreaterThan(core.color.b);
    // (however hot the colour it's given, the core is the same heat)
    expect(coreColour(new THREE.Color(40, 3, 2)).r).toBeCloseTo(core.color.r);
    tintBolt([glow, core], new THREE.Color(0.2, 0.4, 4));
    expect(glow.color.b).toBeCloseTo(4);
    expect(core.color.b).toBeGreaterThan(core.color.r);
    glow.dispose();
    core.dispose();
  });
});
