import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FOILS } from '../flight/foils';
import { rigFoils } from './foilRig';

// one small triangle a place, flat in z
const tri = ([x, y, z], s = 0.01) => [x - s, y - s, z, x + s, y - s, z, x, y + s, z];

function ship(offset = [0, 0, 0]) {
  const model = new THREE.Group();
  const places = [
    [0, 0.5, 1], // the hull
    [3, 0.1, 3], // upper port
    [-3, -0.1, 3], // lower starboard
  ].map(([x, y, z]) => [x - offset[0], y - offset[1], z - offset[2]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places.flatMap((p) => tri(p)), 3));
  g.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const material = new THREE.MeshStandardMaterial();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'body';
  mesh.position.set(...offset);
  model.add(mesh);
  return { model, mesh, material };
}

const worldOf = (mesh, v) => new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, mesh.geometry.index.getX(v)).applyMatrix4(mesh.matrixWorld);

describe('the X-wing’s wings put on pivots of their own, from today’s file', () => {
  it('leaves the hull’s faces on its mesh and hangs each wing’s on its own pivot, sharing the vertices and the material', () => {
    const { model, mesh, material } = ship();
    const rig = rigFoils(model);
    expect(mesh.geometry.index.count).toBe(3);
    expect(rig.pivots.map((p) => p.name)).toEqual(FOILS.map((f) => f.part));
    const wings = rig.meshes;
    expect(wings).toHaveLength(2);
    expect(new Set(wings.map((w) => w.userData.foil))).toEqual(new Set(['upper-port', 'lower-starboard']));
    for (const w of wings) {
      expect(w.material).toBe(material);
      expect(w.geometry.attributes.position).toBe(mesh.geometry.attributes.position);
      expect(w.userData.moves).toBe(true);
    }
  });

  it('turns each wing about its hinge, and shut puts every face back where the file has it', () => {
    for (const offset of [
      [0, 0, 0],
      [0.4, -0.2, 1.5],
    ]) {
      const { model } = ship(offset);
      const before = new THREE.Vector3(3 - 0.01, 0.1 - 0.01, 3);
      const rig = rigFoils(model);
      const up = rig.meshes.find((w) => w.userData.foil === 'upper-port');
      const down = rig.meshes.find((w) => w.userData.foil === 'lower-starboard');
      model.updateMatrixWorld(true);
      expect(worldOf(up, 0).distanceTo(before)).toBeLessThan(1e-5);
      rig.pose(1);
      model.updateMatrixWorld(true);
      // (the upper port wing's tip rises, the lower starboard's falls)
      expect(worldOf(up, 0).y).toBeGreaterThan(0.5);
      expect(worldOf(down, 0).y).toBeLessThan(-0.5);
      rig.pose(0);
      model.updateMatrixWorld(true);
      expect(worldOf(up, 0).distanceTo(before)).toBeLessThan(1e-5);
    }
  });

  it('turns the wings’ inner halves with them where the hinge is inboard, and leaves them on the hull at the root', () => {
    const half = () => {
      const model = new THREE.Group();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...tri([0.5, 0.2, 3]), ...tri([3, 0.2, 3])], 3));
      g.setIndex([0, 1, 2, 3, 4, 5]);
      model.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'xwing_wings' })));
      return model;
    };
    const inner = (m) => m.name === 'xwing_wings';
    const atRoot = rigFoils(half(), { inner });
    expect(atRoot.meshes[0].geometry.index.count).toBe(3);
    const middle = rigFoils(half(), { inner, hinge: { x: 0, y: 0, z: 3.465 } });
    expect(middle.meshes[0].geometry.index.count).toBe(6);
  });

  it('names the pivot each of a ship’s nozzles rides on, by its side and above or below', () => {
    const { model } = ship();
    const rig = rigFoils(model);
    expect(rig.nodeAt([1.495, 0.7665, 5.98]).name).toBe('foil-upper-port');
    expect(rig.nodeAt([-1.495, -0.7665, 5.98]).name).toBe('foil-lower-starboard');
    expect(rig.nodeAt([0, 0.2, 5.98])).toBeNull();
  });
});
