import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { segmentHit } from '../combat/hulls';
import { drawnHull, drawnPose, drawnTriangles, solid } from './drawnHull';

const I = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const pose = (at = [0, 0, 0], scale = 1) => ({ at0: at, at1: at, basis: I, scale });
const metal = () => new THREE.MeshStandardMaterial();
const box = (w, h, d, at = [0, 0, 0], material = metal()) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(...at);
  return m;
};

describe('what of a drawn model is hull', () => {
  it('a mesh in a plain material is, a glow is not', () => {
    expect(solid(box(1, 1, 1))).toBe(true);
    expect(solid(box(1, 1, 1, [0, 0, 0], new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending })))).toBe(false);
    expect(solid(box(1, 1, 1, [0, 0, 0], new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2 })))).toBe(false);
    expect(solid(box(1, 1, 1, [0, 0, 0], new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })))).toBe(false);
    expect(solid(new THREE.Sprite())).toBe(false);
    expect(solid(new THREE.Points(new THREE.BufferGeometry()))).toBe(false);
  });

  it('a mesh marked noHull is left out', () => {
    const m = box(1, 1, 1);
    m.userData.noHull = true;
    expect(solid(m)).toBe(false);
  });

  it('a mesh with one solid material among glows counts', () => {
    const m = box(1, 1, 1);
    m.material = [metal(), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending })];
    expect(solid(m)).toBe(true);
  });
});

describe('a drawn model’s triangles', () => {
  it('are carried into the frame the model sits in, its own scale and turn with them', () => {
    const root = new THREE.Group();
    root.scale.setScalar(2);
    root.rotation.y = Math.PI / 2;
    root.add(box(1, 1, 1, [0, 0, 3]));
    const { positions, indices } = drawnTriangles(root);
    expect(indices.length).toBe(36);
    const b = new THREE.Box3();
    for (let i = 0; i < positions.length; i += 3) b.expandByPoint(new THREE.Vector3(positions[i], positions[i + 1], positions[i + 2]));
    // (0, 0, 3) doubled is 6 along z, and a quarter turn about y carries +z to +x
    expect(b.min.x).toBeCloseTo(5, 4);
    expect(b.max.x).toBeCloseTo(7, 4);
    expect(b.min.z).toBeCloseTo(-1, 4);
    expect(b.max.y).toBeCloseTo(1, 4);
  });

  it('do not depend on where the model’s parent is', () => {
    const root = new THREE.Group();
    root.add(box(1, 1, 1));
    const far = new THREE.Group();
    far.position.set(500, 20, -90);
    far.rotation.set(0.4, 1.1, 0);
    far.add(root);
    const { positions } = drawnTriangles(root);
    for (const v of positions) expect(Math.abs(v)).toBeCloseTo(0.5, 4);
  });

  it('are in the model’s own frame with `own` off, wherever it has flown to', () => {
    const root = new THREE.Group();
    root.add(box(1, 1, 1));
    root.position.set(40, -7, 12);
    root.rotation.set(0.5, 2, -1);
    root.scale.setScalar(3);
    const { positions } = drawnTriangles(root, { own: false });
    for (const v of positions) expect(Math.abs(v)).toBeCloseTo(0.5, 4);
    // and a hull made so, posed where the group is, is met where the model is drawn
    const hull = drawnHull(root, { own: false });
    const edge = new THREE.Vector3(0.45, 0, 0).applyMatrix4(root.matrix);
    const out = new THREE.Vector3(0.45, 4, 0).applyMatrix4(root.matrix);
    const past = new THREE.Vector3(0.6, 0, 0).applyMatrix4(root.matrix);
    const pastOut = new THREE.Vector3(0.6, 4, 0).applyMatrix4(root.matrix);
    expect(segmentHit(hull, drawnPose(root, 3), out, edge)).not.toBeNull();
    expect(segmentHit(hull, drawnPose(root, 3), pastOut, past)).toBeNull();
  });

  it('take `scale`, a hidden mesh not at all, and a glow not at all', () => {
    const root = new THREE.Group();
    root.add(box(1, 1, 1));
    const hidden = box(9, 9, 9);
    hidden.visible = false;
    root.add(hidden, box(9, 9, 9, [0, 0, 0], new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending })), new THREE.Sprite());
    const { positions } = drawnTriangles(root, { scale: 4 });
    for (const v of positions) expect(Math.abs(v)).toBeCloseTo(2, 4);
  });

  it('take every copy of an instanced mesh', () => {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal(), 2);
    inst.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-4, 0, 0));
    inst.setMatrixAt(1, new THREE.Matrix4().makeTranslation(4, 0, 0));
    const root = new THREE.Group();
    root.add(inst);
    const { positions, indices } = drawnTriangles(root);
    expect(indices.length).toBe(72);
    const xs = [];
    for (let i = 0; i < positions.length; i += 3) xs.push(positions[i]);
    expect(Math.min(...xs)).toBeCloseTo(-4.5, 4);
    expect(Math.max(...xs)).toBeCloseTo(4.5, 4);
  });

  it('take a LOD’s nearest level only', () => {
    const lod = new THREE.LOD();
    lod.addLevel(box(1, 1, 1), 0);
    lod.addLevel(box(7, 7, 7), 50);
    const root = new THREE.Group();
    root.add(lod);
    expect(drawnTriangles(root).indices.length).toBe(36);
  });

  it('are null where nothing is solid', () => {
    const root = new THREE.Group();
    root.add(new THREE.Sprite());
    expect(drawnTriangles(root)).toBeNull();
    expect(drawnHull(root)).toBeNull();
  });
});

describe('a hull from a drawn model', () => {
  // a wedge: a long thin body with a wing far out to one side
  const wedge = () => {
    const root = new THREE.Group();
    root.add(box(0.1, 0.1, 1), box(0.2, 0.02, 0.2, [0.4, 0, 0]));
    return root;
  };

  it('is hit on its wing and missed beside it, where a ball round its middle would be neither', () => {
    const hull = drawnHull(wedge());
    // straight down onto the wing, 0.4 out from the middle
    const on = segmentHit(hull, pose(), [0.4, 1, 0], [0.4, -1, 0]);
    expect(on).not.toBeNull();
    expect(on.point[1]).toBeCloseTo(0.01, 4);
    expect(on.normal[1]).toBeCloseTo(1, 4);
    // straight down between the body and the wing: through open space
    expect(segmentHit(hull, pose(), [0.2, 1, 0], [0.2, -1, 0])).toBeNull();
    // and over the wing’s far side, inside the ball the hull’s radius draws
    expect(hull.radius).toBeGreaterThan(0.5);
    expect(segmentHit(hull, pose(), [-0.4, 1, 0], [-0.4, -1, 0])).toBeNull();
  });

  it('is met where the ship is drawn, at its size', () => {
    const hull = drawnHull(wedge());
    const r = segmentHit(hull, pose([100, 0, 0], 10), [104, 5, 0], [104, -5, 0]);
    expect(r.point[0]).toBeCloseTo(104, 4);
    expect(r.point[1]).toBeCloseTo(0.1, 4);
  });

  it('is cut down to `maxTris` and still stands where the model does', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 32), metal()));
    const hull = drawnHull(root, { maxTris: 200 });
    expect(hull.rays.count).toBeLessThanOrEqual(200);
    const r = segmentHit(hull, pose(), [0, 2, 0], [0, -2, 0]);
    expect(r.point[1]).toBeGreaterThan(0.4);
    expect(r.point[1]).toBeLessThan(0.52);
  });
});

describe('the pose a drawn group stands at', () => {
  it('is its place and its turned axes, a column each', () => {
    const g = new THREE.Group();
    g.position.set(4, 5, 6);
    g.rotation.set(0.3, 1.1, -0.4, 'YXZ');
    const pose = drawnPose(g, 7);
    expect(pose.at0).toEqual([4, 5, 6]);
    expect(pose.at1).toEqual([4, 5, 6]);
    expect(pose.scale).toBe(7);
    for (const [i, axis] of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].entries()) {
      const v = axis.applyQuaternion(g.quaternion);
      expect(pose.basis[i * 3]).toBeCloseTo(v.x, 6);
      expect(pose.basis[i * 3 + 1]).toBeCloseTo(v.y, 6);
      expect(pose.basis[i * 3 + 2]).toBeCloseTo(v.z, 6);
    }
  });

  it('puts a hull where the model is drawn: a shot at the drawn wing hits, one beside it misses', () => {
    // a wing 0.6 wide and 1 long, drawn 10 long, rolled a quarter turn (so it stands on its edge) at (50, 0, 0)
    const model = new THREE.Group();
    model.add(box(0.6, 0.02, 1));
    const hull = drawnHull(model);
    const drawn = new THREE.Group();
    drawn.position.set(50, 0, 0);
    drawn.rotation.z = Math.PI / 2;
    drawn.scale.setScalar(10);
    const pose = drawnPose(drawn, 10);
    // across it, 2 up: the wing stands 3 up and down now
    expect(segmentHit(hull, pose, [45, 2, 0], [55, 2, 0])).not.toBeNull();
    // and 4 up: over its edge
    expect(segmentHit(hull, pose, [45, 4, 0], [55, 4, 0])).toBeNull();
    // down onto where it lay flat: only its thin edge is there now, 0.1 either side
    expect(segmentHit(hull, pose, [52, 5, 0], [52, -5, 0])).toBeNull();
  });

  it('starts the step where the ship was a frame ago, when told', () => {
    const g = new THREE.Group();
    g.position.set(4, 5, 6);
    const pose = drawnPose(g, 1, undefined, { x: 1, y: 2, z: 3 });
    expect(pose.at0).toEqual([1, 2, 3]);
    expect(pose.at1).toEqual([4, 5, 6]);
    // (and not when it isn't: a pose reused forgets the last one's)
    expect(drawnPose(g, 1, pose).at0).toEqual([4, 5, 6]);
  });

  it('reuses the pose it is handed', () => {
    const g = new THREE.Group();
    const out = drawnPose(g, 1);
    expect(drawnPose(g, 2, out)).toBe(out);
    expect(out.scale).toBe(2);
  });
});
