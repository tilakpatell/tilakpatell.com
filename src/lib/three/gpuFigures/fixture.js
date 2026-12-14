// A small skinned figure for gpuFigures' tests and its twin-parity case:
// a column of `segments` boxes on a chain of bones, under an armature node
// with a scale of its own (as a Meshy or Mixamo file has), each vertex
// weighted between the two bones nearest it.
//
// fixtureFigure({ segments = 4, height = 1.6, colour }) → { model, mesh, bones }
// bend(bones, t): a pose of the chain at time t (each bone turned a little
//   about z and x, the root moved), for a figure to be compared at

import * as THREE from 'three';

export function fixtureFigure({ segments = 4, height = 1.6, colour = 0xd8a070 } = {}) {
  const model = new THREE.Group();
  const armature = new THREE.Object3D();
  armature.scale.setScalar(0.5); // (bones in "centimetres" of their own, the armature scaling them down)
  armature.position.set(0.1, 0, 0);
  model.add(armature);
  const step = height / segments / 0.5;
  const bones = [];
  for (let i = 0; i <= segments; i++) {
    const b = new THREE.Bone();
    b.name = `b${i}`;
    if (i > 0) b.position.y = step;
    (bones[i - 1] ?? armature).add(b);
    bones.push(b);
  }
  const geometry = new THREE.BoxGeometry(0.3, height, 0.2, 2, segments * 4, 2).translate(0, height / 2, 0);
  const pos = geometry.attributes.position;
  const idx = [];
  const wts = [];
  for (let v = 0; v < pos.count; v++) {
    const s = Math.min(segments - 1e-6, Math.max(0, (pos.getY(v) / height) * segments));
    const lo = Math.floor(s);
    const k = s - lo;
    idx.push(lo, lo + 1, 0, 0);
    wts.push(1 - k, k, 0, 0);
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshLambertMaterial({ color: colour }));
  mesh.position.set(0.1, 0, 0); // (the mesh where the armature is, as a file has it)
  model.add(mesh);
  model.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  return { model, mesh, bones };
}

export function bend(bones, t) {
  bones[0].position.x = Math.sin(t) * 0.2;
  bones.forEach((b, i) => {
    if (i === 0) return;
    b.rotation.set(Math.sin(t * 1.3 + i) * 0.35, 0, Math.cos(t * 0.7 + i * 0.5) * 0.4);
  });
}
