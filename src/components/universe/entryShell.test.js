import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createEntryShell, spanAlong } from './entryShell';

const box = (min, max) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));

describe('the hull measured along the flow', () => {
  it('is the length of the boxes seen down the flow, and their middle', () => {
    const s = spanAlong([box([-1, -0.2, -0.5], [3, 0.2, 0.5])], new THREE.Vector3(1, 0, 0));
    expect(s.size).toBeCloseTo(4);
    expect(s.mid.toArray().map((v) => +v.toFixed(6))).toEqual([1, 0, 0]);
  });

  it('takes every part, and a flow at a slant its own way', () => {
    const flow = new THREE.Vector3(1, 1, 0).normalize();
    const s = spanAlong([box([0, 0, 0], [1, 1, 1]), box([2, 2, 0], [3, 3, 1])], flow);
    // (the corners' reach down the flow: from 0 to 6 / √2)
    expect(s.size).toBeCloseTo(6 / Math.SQRT2);
    // (its middle down the flow is half way, across it the middle of the whole)
    expect(s.mid.dot(flow)).toBeCloseTo(3 / Math.SQRT2);
    expect(s.mid.z).toBeCloseTo(0.5);
  });

  it('is nothing for no parts', () => {
    expect(spanAlong([], new THREE.Vector3(0, 0, 1))).toBeNull();
  });
});

// a saucer far wider than the length it's said to be, and its middle off the point the ship is moved by
const saucer = () => {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 32), new THREE.MeshStandardMaterial());
  hull.position.set(0, 0, 0.12);
  pivot.add(hull);
  group.add(pivot);
  group.position.set(0, 10, 0);
  group.updateMatrixWorld(true);
  return { group, hull };
};

describe('the shell wraps the hull as long as it is', () => {
  it('is sized and centred by the hull it wears, not by the length it is told', () => {
    const shell = createEntryShell({});
    const m = saucer();
    shell.wear(m);
    // (told 0.26 long, at the point the ship is moved by; the saucer is 0.94 across, its middle 0.12 aft of it)
    shell.update({ ship: new THREE.Vector3(0, 10, 0), dir: new THREE.Vector3(0, 0, -1), size: 0.26, burn: 1, t: 0 });
    const mat = shell.group.children.find((o) => o.isInstancedMesh && o.geometry === m.hull.geometry).material;
    expect(mat.uniforms.uSize.value).toBeCloseTo(0.94, 2);
    expect(mat.uniforms.uMid.value.toArray().map((v) => +v.toFixed(3))).toEqual([0, 10, 0.12]);
    shell.dispose();
  });

  it('follows the hull as the ship moves, however long it is told it is', () => {
    const shell = createEntryShell({});
    const m = saucer();
    shell.wear(m);
    m.group.position.set(5, 10, 0);
    shell.update({ ship: new THREE.Vector3(5, 10, 0), dir: new THREE.Vector3(0, 0, -1), size: 2, burn: 1, t: 0 });
    const mat = shell.group.children.find((o) => o.isInstancedMesh).material;
    expect(mat.uniforms.uSize.value).toBeCloseTo(0.94, 2);
    expect(mat.uniforms.uMid.value.toArray().map((v) => +v.toFixed(3))).toEqual([5, 10, 0.12]);
    shell.dispose();
  });

  it('draws nothing with no hull worn', () => {
    const shell = createEntryShell({});
    shell.update({ ship: new THREE.Vector3(0, 10, 0), dir: new THREE.Vector3(0, 0, -1), size: 0.26, burn: 1, t: 0 });
    expect(shell.group.visible).toBe(false);
    shell.dispose();
  });
});
