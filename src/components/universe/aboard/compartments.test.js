import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { furnish } from './compartments';
import { DECK } from './destroyer';

describe('command deck fittings', () => {
  it('batches the surfaces by finish, with the name plate visible from the passage when the room is hidden', () => {
    const kit = { panels: new THREE.MeshStandardMaterial() };
    const own = [];
    for (const room of DECK.rooms.filter((r) => r.kind === 'compartment')) {
      const inside = new THREE.Group();
      const passage = new THREE.Group();
      own.push(...furnish(room, inside, kit, passage));
      expect(passage.children.length).toBe(1);
      expect(inside.children.length).toBeGreaterThanOrEqual(2);
      expect(inside.children.length).toBeLessThanOrEqual(4);
      const box = new THREE.Box3().setFromObject(inside);
      for (const a of ['x', 'z']) {
        const half = (a === 'x' ? room.w : room.d) / 2;
        expect(box.min[a], room.id).toBeGreaterThanOrEqual(room[a] - half);
        expect(box.max[a], room.id).toBeLessThanOrEqual(room[a] + half);
      }
      expect(box.min.y).toBeGreaterThanOrEqual(-0.001);
      expect(box.max.y).toBeLessThanOrEqual(room.h);
      for (const mesh of inside.children) {
        expect(own).toContain(mesh.geometry);
        expect(own).toContain(mesh.material);
        expect(mesh.geometry.getAttribute('_ao').count).toBe(mesh.geometry.getAttribute('position').count);
      }
    }
    expect(new Set(own).size).toBe(own.length);
    own.forEach((item) => item.dispose());
  });
});
