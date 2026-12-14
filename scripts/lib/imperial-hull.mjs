// A generated TIE hull put in the Imperial fleet's frame (its lane's
// src/lib/three/imperial.js reads it so): nose along +Z, up +Y, wings along
// X, in metres at the hull it replaces' nose-to-tail length, centred on its
// bounding box; the top node named "Imperial <class>" (no exhaust or fill is
// attached without it) and its one material named "hull" (the flight fill's).
//
//   SIZE[name] → [x, y, z], the hull it replaces' extent in metres
//   shape(doc, nodeName, name, { yaw }) → { scale, size }: turned by yaw
//       (radians about +Y, for a result that came out facing elsewhere),
//       scaled, centred and named in place

import { getBounds } from '@gltf-transform/functions';

export const SIZE = {
  'tie-fighter': [6.77, 7.81, 6.18],
  'tie-interceptor': [6.77, 5.23, 7.3],
  'tie-advanced': [6.77, 4.77, 5.16],
  'tie-bomber': [6.77, 4.77, 5.16],
  'tie-defender': [10.13, 8.79, 7.3],
  'tie-striker': [9.25, 2.16, 8.66],
};

export function shape(doc, nodeName, name, { yaw = 0 } = {}) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const top = doc.createNode(nodeName);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    top.addChild(child);
  }
  scene.addChild(top);
  top.setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
  const { min, max } = getBounds(scene);
  const size = max.map((v, i) => v - min[i]);
  const scale = SIZE[name][2] / size[2];
  top.setScale([scale, scale, scale]);
  const b = getBounds(scene);
  const c = b.max.map((v, i) => (v + b.min[i]) / 2);
  top.setTranslation(c.map((v) => -v));
  const mats = root.listMaterials();
  if (mats.length === 1) mats[0].setName('hull');
  const after = getBounds(scene);
  return { scale, size: after.max.map((v, i) => v - after.min[i]) };
}
