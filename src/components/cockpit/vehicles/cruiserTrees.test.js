import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { TREE_KINDS, streetTree } from './cruiserTrees';
import { STREET_FILES } from './cruiserStreet';

const kinds = Array.from({ length: TREE_KINDS }, (_, k) => k);

describe('the street’s trees', () => {
  it('has more than one shape', () => {
    expect(TREE_KINDS).toBeGreaterThanOrEqual(2);
  });

  it.each(kinds)('kind %i stands on the ground, a unit and a bit tall, its crown full and its trunk flared at the roots', (k) => {
    const g = streetTree(k);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    expect(min.y).toBeCloseTo(0, 5);
    expect(max.y).toBeGreaterThan(1.15);
    expect(max.y).toBeLessThan(1.45);
    expect(max.x - min.x).toBeGreaterThan(0.7);
    expect(max.x - min.x).toBeLessThan(1.05);
    // the trunk’s widest at the ground, by the roots, and a good deal narrower up it
    const p = g.attributes.position;
    const across = (lo, hi) => {
      let r = 0;
      for (let i = 0; i < p.count; i++) if (p.getY(i) >= lo && p.getY(i) <= hi) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
      return r;
    };
    expect(across(0, 0.01)).toBeGreaterThan(across(0.25, 0.35) * 2);
    // a few thousand triangles, for a row of them in one draw
    expect(g.index.count / 3).toBeLessThan(3600);
  });

  it.each(kinds)('kind %i is smooth: one point a place, its normals shared, all of them out', (k) => {
    const g = streetTree(k);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const places = new Set();
    for (let i = 0; i < p.count; i++) places.add(`${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`);
    expect(places.size / p.count).toBeGreaterThan(0.99);
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    let out = 0;
    let trunk = 0;
    let trunkOut = 0;
    g.computeBoundingBox();
    const heart = new THREE.Vector3(0, g.boundingBox.max.y * 0.68, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(n, i);
      expect(v.length()).toBeCloseTo(1, 3);
      q.fromBufferAttribute(p, i);
      if (q.y < 0.3) {
        trunk++;
        if (v.x * q.x + v.z * q.z > 0) trunkOut++;
      } else if (q.y > 0.6 && v.dot(q.clone().sub(heart)) > 0) out++;
    }
    expect(trunkOut / trunk).toBeGreaterThan(0.95);
    let crown = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.6) crown++;
    expect(out / crown).toBeGreaterThan(0.8);
  });

  it.each(kinds)('kind %i is painted: bark below, two greens of leaves above', (k) => {
    const g = streetTree(k);
    const c = g.attributes.color;
    const p = g.attributes.position;
    expect(c).toBeDefined();
    let bark = 0;
    const greens = [];
    for (let i = 0; i < c.count; i++) {
      const [r, gr, b] = [c.getX(i), c.getY(i), c.getZ(i)];
      expect(Math.min(r, gr, b)).toBeGreaterThanOrEqual(0);
      expect(Math.max(r, gr, b)).toBeLessThanOrEqual(1);
      if (p.getY(i) < 0.3 && r > gr && gr > b) bark++;
      if (gr > r && gr > b) greens.push(gr);
    }
    expect(bark).toBeGreaterThan(50);
    greens.sort((a, b) => a - b);
    // (the deep green and the light, not one flat colour)
    expect(greens.length).toBeGreaterThan(c.count * 0.6);
    expect(greens[Math.floor(greens.length * 0.9)] - greens[Math.floor(greens.length * 0.1)]).toBeGreaterThan(0.12);
  });
});

describe('the street’s files', () => {
  it('loads no tree (they are drawn), and every file it does load is there', () => {
    expect(STREET_FILES.some((f) => /oak|tree/i.test(f))).toBe(false);
    for (const f of STREET_FILES) expect(existsSync(fileURLToPath(new URL(`../../../../public${f}`, import.meta.url))), f).toBe(true);
  });
});
