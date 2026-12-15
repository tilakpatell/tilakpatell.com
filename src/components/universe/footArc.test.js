import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ARC_LIFE, arcPoints, createFootArc } from './footArc';

describe('Artoo’s arc', () => {
  it('runs from his body to what it strikes, jagged between and fixed at both ends', () => {
    const p = arcPoints([0, 0, 0], [10, 0, 0], 0.08, 1);
    expect(p).toHaveLength(33);
    expect(p.slice(0, 3)).toEqual([0, 0, 0]);
    expect(p.slice(-3)).toEqual([10, 0, 0]);
    const off = Math.max(...p.filter((_, i) => i % 3 === 1).map(Math.abs));
    expect(off).toBeGreaterThan(0);
    expect(off).toBeLessThanOrEqual(0.8 + 1e-9);
  });
  it('is seen for its life and then put away, with nothing made at a strike', () => {
    const root = new THREE.Group();
    const arc = createFootArc(root);
    const line = root.getObjectByName('foot-arc');
    expect(line.visible).toBe(false);
    arc.fire(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 4));
    expect(line.visible).toBe(true);
    expect(root.children).toHaveLength(1);
    arc.step(ARC_LIFE + 0.01);
    expect(line.visible).toBe(false);
    arc.dispose();
    expect(root.children).toHaveLength(0);
  });
});
