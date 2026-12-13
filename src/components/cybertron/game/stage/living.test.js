import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { collapse } from './living';

// a small rig: two bones, a skinned box on each (bound from different
// places), and a rigid box hung on the second bone
function rig() {
  const root = new THREE.Group();
  const a = new THREE.Bone();
  const b = new THREE.Bone();
  a.position.set(0, 1, 0);
  b.position.set(0, 2, 0);
  a.add(b);
  root.add(a);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([a, b]);
  const material = new THREE.MeshStandardMaterial();
  const skinnedBox = (bone, at) => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? bone : i % 4 === 1 ? 1 - bone : 0)), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? 0.75 : i % 4 === 1 ? 0.25 : 0)), 4));
    const m = new THREE.SkinnedMesh(g, material);
    m.position.set(...at);
    root.add(m);
    m.updateMatrixWorld(true);
    if (bone === 0) m.bind(skeleton);
    else {
      // a skeleton of its own over the same bones, bound from somewhere
      // else (as a file's second skin is): the same shape on screen
      const T = new THREE.Matrix4().compose(new THREE.Vector3(4, -2, 7), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 1.1, -0.4)), new THREE.Vector3(2, 2, 2));
      const other = new THREE.Skeleton(skeleton.bones, skeleton.boneInverses.map((inv) => inv.clone().multiply(T)));
      m.bind(other, new THREE.Matrix4().copy(T).invert().multiply(m.matrixWorld));
    }
    return m;
  };
  const one = skinnedBox(0, [1, 0, 0]);
  const two = skinnedBox(1, [-2, 3, 1]);
  const loose = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2, 0.5), material);
  loose.position.set(0.4, 0.2, -0.3);
  loose.rotation.z = 0.5;
  b.add(loose);
  return { root, a, b, skeleton, one, two, loose };
}

// every vertex of the model's drawn meshes, in the world
function where(root) {
  root.updateMatrixWorld(true);
  const out = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !o.layers.test(new THREE.Layers())) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, v);
      else v.fromBufferAttribute(p, i);
      v.applyMatrix4(o.matrixWorld);
      // (rounded, so two that tie in x to the last bit sort the same way twice)
      out.push([v.x, v.y, v.z].map((c) => Math.round(c * 1e4) / 1e4 + 0));
    }
  });
  return out.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
}

const pose = ({ root, a, b }, k) => {
  a.rotation.set(0.3 * k, 0.2 * k, -0.4 * k);
  b.rotation.set(-0.5 * k, 0, 0.6 * k);
  root.position.set(3 * k, 0, -2 * k);
  root.rotation.y = 0.7 * k;
};

describe('a rigged model drawn in fewer pieces', () => {
  it('becomes one skinned mesh a skeleton and a material, rigid pieces and all', () => {
    const r = rig();
    const out = collapse(r.root);
    expect(out.before).toBe(3);
    expect(out.after).toBe(1);
    const meshes = [];
    r.root.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes.length).toBe(1);
    expect(meshes[0].isSkinnedMesh).toBe(true);
    for (const bone of meshes[0].skeleton.bones) expect([r.a, r.b]).toContain(bone);
  });

  it('leaves every vertex where it was, in the pose it is merged in and in any other', () => {
    const r = rig();
    pose(r, 0);
    const rest = where(r.root);
    pose(r, 1);
    const moved = where(r.root);
    collapse(r.root);
    const close = (got, want) => {
      expect(got.length).toBe(want.length);
      got.forEach((p, i) => p.forEach((c, k) => expect(c).toBeCloseTo(want[i][k], 3)));
    };
    close(where(r.root), moved);
    pose(r, 0);
    close(where(r.root), rest);
    pose(r, -1.3);
    const r2 = rig();
    pose(r2, -1.3);
    close(where(r.root), where(r2.root));
  });

  it('leaves alone a model with no skin, and pieces of different materials apart', () => {
    const plainModel = new THREE.Group();
    plainModel.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    expect(collapse(plainModel)).toMatchObject({ before: 2, after: 2 });
    const r = rig();
    r.two.material = new THREE.MeshStandardMaterial();
    expect(collapse(r.root)).toMatchObject({ before: 3, after: 2 });
  });

  it('takes in a mesh bound its own way on every bone, where it was', () => {
    const r = rig();
    // (its two bones bound from two different places: no one matrix would carry it over)
    const odd = r.skeleton.boneInverses.map((inv, i) => inv.clone().multiply(new THREE.Matrix4().makeTranslation(i * 3, 0, 0)));
    r.two.bind(new THREE.Skeleton(r.skeleton.bones, odd), r.two.bindMatrix);
    pose(r, 0.8);
    const was = where(r.root);
    expect(collapse(r.root)).toMatchObject({ before: 3, after: 1 });
    where(r.root).forEach((p, i) => p.forEach((c, k) => expect(c).toBeCloseTo(was[i][k], 3)));
    pose(r, -0.4);
    const r2 = rig();
    r2.two.bind(new THREE.Skeleton(r2.skeleton.bones, r2.skeleton.boneInverses.map((inv, i) => inv.clone().multiply(new THREE.Matrix4().makeTranslation(i * 3, 0, 0)))), r2.two.bindMatrix);
    pose(r2, -0.4);
    const want = where(r2.root);
    where(r.root).forEach((p, i) => p.forEach((c, k) => expect(c).toBeCloseTo(want[i][k], 3)));
  });
});

describe('a collapsed model culled', () => {
  it('drawn wherever it is by default; with `cull`, each merged mesh takes a sphere that holds its posed vertices, so it is culled only once wholly out of sight', async () => {
    const { cullWide } = await import('../bots');
    const plain = rig();
    collapse(plain.root);
    plain.root.traverse((o) => o.isSkinnedMesh && o.layers.test(new THREE.Layers()) && expect(o.frustumCulled).toBe(false));
    const r = rig();
    collapse(r.root, { cull: cullWide });
    let merged = null;
    r.root.traverse((o) => o.isSkinnedMesh && o.layers.test(new THREE.Layers()) && (merged = o));
    expect(merged.frustumCulled).toBe(true);
    // (every vertex, posed, inside the sphere it is culled by)
    pose(r, 1);
    r.root.updateMatrixWorld(true);
    merged.skeleton.update();
    const s = merged.boundingSphere.clone().applyMatrix4(merged.matrixWorld);
    const v = new THREE.Vector3();
    const p = merged.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) expect(s.containsPoint(merged.getVertexPosition(i, v).applyMatrix4(merged.matrixWorld))).toBe(true);
    // (and a camera turned away from it does not draw it)
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 2, 30);
    camera.lookAt(0, 2, 60);
    camera.updateMatrixWorld(true);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    expect(frustum.intersectsObject(merged)).toBe(false);
    camera.lookAt(0, 2, 0);
    camera.updateMatrixWorld(true);
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    expect(frustum.intersectsObject(merged)).toBe(true);
  });
});
