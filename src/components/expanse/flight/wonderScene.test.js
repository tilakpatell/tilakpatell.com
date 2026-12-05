import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createWonders } from './wonderScene';
import { CELL, WONDER_KINDS, solidsOf, wondersIn, wondersOf } from '../../../lib/land/flight/wonders';
import { planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { lookupOf, randomSystems } from '../../../lib/land/flight/fixtures/generated';
import { planetSpecOf as rosterSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';

const rows = randomSystems(20, 3).flat();
const lookup = lookupOf(rows);
const spec = rows.map((r) => planetSpecOf(r.id, { expanse: lookup })).find((s) => !s.soft);
const FLAT = 50;
const make = (s = spec) => {
  const root = new THREE.Group();
  return { root, w: createWonders(root, { spec: s, heightAt: () => FLAT, tier: 'mid' }) };
};

describe('the wonders drawn', () => {
  it('places the planet’s kinds round the ship, one instanced draw a part', () => {
    const { root, w } = make();
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    const st = w.stats();
    expect(st.kinds).toEqual(wondersOf(spec).kinds.map((k) => k.kind));
    expect(st.placed).toBeGreaterThan(10);
    const meshes = [];
    root.traverse((o) => o.isInstancedMesh && meshes.push(o));
    expect(meshes.length).toBeGreaterThanOrEqual(st.kinds.length);
    expect(meshes.reduce((n, m) => n + m.count, 0)).toBeGreaterThan(10);
    w.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('draws nothing on one of the fifty', () => {
    const { root, w } = make(rosterSpecOf('hoth'));
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    expect(w.stats().placed).toBe(0);
    expect(w.hit({ x: 0, y: 0, z: 0 })).toBeNull();
    w.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('says when the ship flies into something solid, and names a kind once as it comes near', () => {
    const { w } = make();
    const plan = wondersOf(spec);
    let target = null;
    for (let i = 0; i < 6 && !target; i++)
      for (let j = 0; j < 6 && !target; j++) target = wondersIn(plan, i, j).find((x) => !WONDER_KINDS[x.kind].float && solidsOf(x).length);
    expect(target).not.toBeNull();
    const c = solidsOf(target)[0];
    const base = FLAT - target.size * 0.04;
    const inside = { x: c.x, y: base + (c.y0 + c.y1) / 2, z: c.z };
    w.update(inside, 0.016);
    expect(w.hit(inside)).toBe(WONDER_KINDS[target.kind].name);
    expect(w.hit({ ...inside, y: base + c.y1 + 50 })).toBeNull();
    const named = w.spotted(inside);
    expect(typeof named).toBe('string');
    expect(w.spotted(inside)).not.toBe(named);
    w.dispose();
  });

  it('moves its cells with the ship', () => {
    const { w } = make();
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    const a = w.stats().placed;
    w.update({ x: CELL * 40, y: 300, z: CELL * 40 }, 0.016);
    expect(w.stats().placed).toBeGreaterThan(0);
    expect(typeof a).toBe('number');
    w.dispose();
  });
});
