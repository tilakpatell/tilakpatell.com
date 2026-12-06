import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { KINDS, geometryOf, materialOf } from './pieces';

describe('a loose piece’s look', () => {
  it('shades the ore, the ice and the canister round, not in facets', () => {
    for (const kind of ['ore', 'ice', 'can']) {
      const g = geometryOf(kind);
      expect(g.index, kind).not.toBe(null); // (its corners shared, so its normals are)
      for (const m of [materialOf(kind, 'mid')].flat()) expect(m.flatShading, kind).toBeFalsy();
    }
  });

  it('gives the ore the rocks’ pits, held still on it as it drifts', () => {
    const m = materialOf('ore', 'mid');
    expect(m.customProgramCacheKey()).toBe('rock-still');
    expect(m.vertexColors).toBe(true); // (its grain)
    // (the low tier: the shape and its grain, no shader of its own)
    expect(materialOf('ore', 'low').onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
  });

  it('turns a canister with a hull and a lit band of cells, two materials', () => {
    const g = geometryOf('can');
    expect(g.groups).toHaveLength(2);
    const [hull, band] = materialOf('can', 'mid');
    expect(hull.metalness).toBeGreaterThan(0.3); // (painted metal: its colour still shows in the shade)
    expect(band.toneMapped).toBe(false);
    // (the band's cells: dark gaps between lit ones, round it)
    const c = g.attributes.color;
    const from = g.groups[1].start;
    let lo = Infinity;
    let hi = 0;
    for (let i = from; i < from + g.groups[1].count; i++) {
      const k = c.getX(g.index.getX(i));
      lo = Math.min(lo, k);
      hi = Math.max(hi, k);
    }
    expect(hi).toBeGreaterThan(0.9);
    expect(lo).toBeLessThan(0.2);
  });

  it('breaks ice along a few clean faces', () => {
    const p = geometryOf('ice').attributes.position;
    // (no corner past the plane it was split on: x·0.82 + y·0.45 + z·0.35, normalised, ≤ 0.62, before its scale)
    const n = new THREE.Vector3(0.82, 0.45, 0.35).normalize();
    const v = new THREE.Vector3();
    let most = -Infinity;
    for (let i = 0; i < p.count; i++)
      most = Math.max(
        most,
        v
          .fromBufferAttribute(p, i)
          .divide(new THREE.Vector3(0.85, 1.05, 0.85))
          .dot(n),
      );
    expect(most).toBeLessThan(0.63);
  });

  it('grows the rare into a cluster of crystals lit toward their tips', () => {
    const g = geometryOf('rare');
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThan(1);
    const m = materialOf('rare', 'mid');
    expect(m.isMeshPhysicalMaterial).toBe(true);
    expect(m.isMeshBasicMaterial).toBeFalsy(); // (lit, not a flat colour)
  });

  it('makes all four kinds at every tier', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) for (const kind of KINDS) expect([materialOf(kind, tier)].flat().length).toBeGreaterThan(0);
  });
});
