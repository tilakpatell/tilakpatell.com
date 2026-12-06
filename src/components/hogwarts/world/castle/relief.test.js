import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { archAt, dressBox, pointedBay, portal, windowAt } from './relief';
import { createMesh } from './mesh';

const boundsOf = (g) => {
  g.computeBoundingBox();
  return g.boundingBox;
};

describe('the castle’s relief', () => {
  it('reads an arch’s head: its point in the middle, its springing at the jambs', () => {
    expect(archAt(2, 5, 0, true)).toBeCloseTo(5, 5);
    expect(archAt(2, 5, 1, true)).toBeCloseTo(5 - Math.sqrt(3), 5);
    expect(archAt(2, 5, 0, false)).toBeCloseTo(5, 5);
    expect(archAt(2, 5, 1, false)).toBeCloseTo(4, 5);
    expect(archAt(2, 5, 0.5, true)).toBeLessThan(5);
  });

  it('leaves a curved opening through both faces of a cloister or gallery arch', () => {
    const mesh = createMesh();
    pointedBay(mesh, { at: [0, 0, 0], turn: 0, width: 4, rise: 1.3, height: 1.8, band: 0.3, depth: 0.5 });
    const stone = new Mesh(mesh.geometries().ashlar, new MeshBasicMaterial());
    for (const side of [1, -1]) {
      const hit = (x, y) => new Raycaster(new Vector3(x, y, side * 2), new Vector3(0, 0, -side)).intersectObject(stone).length > 0;
      expect(hit(0, 0.9)).toBe(false);
      // At the shoulder this ray would strike the old straight-sided opening.
      expect(hit(1.2, 0.65)).toBe(false);
      expect(hit(1.2, 1.2)).toBe(true);
      expect(hit(0, 1.65)).toBe(true);
    }
    stone.geometry.dispose();
    stone.material.dispose();
  });

  it('sets a window out of its wall: glass at the face, stone standing proud of it, a sill under', () => {
    const mesh = createMesh();
    windowAt({ mesh, far: false }, { at: [0, 10, 0], turn: 0, w: 1.4, h: 3, lit: 0.5 });
    const g = mesh.geometries();
    // (facing +z: the glass a hair off the wall, the surround and the sill well out of it)
    expect(boundsOf(g.glass).max.z).toBeLessThan(0.05);
    expect(boundsOf(g.ashlar).max.z).toBeGreaterThan(0.3);
    expect(boundsOf(g.ashlar).min.y).toBeLessThan(10);
    expect(mesh.count('ashlar')).toBeGreaterThan(40);
  });

  it('lays only the pane for the far castle', () => {
    const mesh = createMesh();
    windowAt({ mesh, far: true }, { at: [0, 10, 0], turn: 0, w: 1.4, h: 3 });
    expect(mesh.materials).toEqual(['glass']);
  });

  it('turns with its wall', () => {
    const mesh = createMesh();
    windowAt({ mesh, far: false }, { at: [5, 0, 5], turn: Math.PI / 2, w: 1.2, h: 2.6 });
    const b = boundsOf(mesh.geometries().ashlar);
    // (facing +x: out of the wall is +x, and nothing behind it)
    expect(b.max.x).toBeGreaterThan(5.3);
    expect(b.min.x).toBeGreaterThan(4.99);
  });

  it('steps a portal’s orders out from the opening, over steps wider than the door', () => {
    const mesh = createMesh();
    portal(mesh, { at: [0, 0, 0], turn: 0, w: 5, h: 9, orders: 3, depth: 1.2, steps: 3 });
    const b = boundsOf(mesh.geometries().ashlar);
    expect(b.max.z).toBeGreaterThan(1.2);
    expect(b.max.x - b.min.x).toBeGreaterThan(7);
    expect(b.max.y).toBeGreaterThan(9);
  });

  it('dresses a block wider than itself at its foot and its cornice', () => {
    const mesh = createMesh();
    dressBox(mesh, { at: [0, 0, 0], w: 12, d: 12, h: 20, rows: [6, 12] });
    const b = boundsOf(mesh.geometries().ashlar);
    expect(b.max.x).toBeGreaterThan(6.2);
    expect(b.max.y).toBeLessThanOrEqual(20);
  });
});
