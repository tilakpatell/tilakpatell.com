// The wonders Meshy made (scripts/meshy-wonders.mjs: a stone arch, the bones
// of a giant, a ring of standing stones, fallen columns, a floating isle) in
// place of the shapes built in code that stood for them (./wonderScene.js),
// the house style's “models first” (docs/decisions/2026-12-06-the-house-style.md).
// A model comes in its own size and place; it is fitted to the shape it
// replaces (as wide as it at its widest, its foot on the shape's, centred
// over it), so the wonders' solids (lib/land/flight/wonders.js's solidsOf)
// still stand where its legs and walls are. Its maps are pale and plain, and
// tinted toward the planet's colour, as the shape was coloured.
//
//   MODELLED → the kinds with a model
//   wonderUrl(kind) → its file
//   modelGeometry(scene) → { geometry, material } | null: the model's first
//     mesh, its geometry in the scene's own space with float positions and
//     normals (a meshopt file's are quantized, and baked here)
//   fitTo(geometry, box) → a copy of the geometry the box's width at its
//     widest (x or z), its lowest point on the box's floor, centred over it
//   tintOf(colour) → the colour a model's maps are multiplied by: the planet's,
//     halfway to white, so the stone keeps its own light and dark

import * as THREE from 'three';

export const MODELLED = ['arch', 'bones', 'henge', 'colonnade', 'isle'];
export const wonderUrl = (kind) => `/models/flight/wonders/${kind}.glb`;

// an attribute as plain floats, whatever it was stored as
function floats(attr) {
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let c = 0; c < attr.itemSize; c++) out[i * attr.itemSize + c] = attr.getComponent(i, c);
  return new THREE.BufferAttribute(out, attr.itemSize);
}

export function modelGeometry(scene) {
  if (!scene) return null;
  scene.updateMatrixWorld(true);
  let mesh = null;
  scene.traverse((o) => {
    if (o.isMesh && !mesh) mesh = o;
  });
  if (!mesh) return null;
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(mesh.geometry.attributes)) g.setAttribute(name, name === 'position' || name === 'normal' ? floats(attr) : attr);
  if (mesh.geometry.index) g.setIndex(mesh.geometry.index);
  g.applyMatrix4(mesh.matrixWorld);
  return { geometry: g, material: [mesh.material].flat()[0] };
}

const mid = new THREE.Vector3();
const size = new THREE.Vector3();
const want = new THREE.Vector3();
const at = new THREE.Vector3();

export function fitTo(geometry, box) {
  const g = geometry.clone();
  g.computeBoundingBox();
  g.boundingBox.getCenter(mid);
  g.boundingBox.getSize(size);
  box.getSize(want);
  box.getCenter(at);
  const k = Math.max(want.x, want.z) / Math.max(size.x, size.z, 1e-6);
  g.translate(-mid.x, -g.boundingBox.min.y, -mid.z);
  g.scale(k, k, k);
  g.translate(at.x, box.min.y, at.z);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const WHITE = new THREE.Color('#ffffff');
export const tintOf = (colour) => new THREE.Color(colour).lerp(WHITE, 0.5);
