// The Naboo kit has a whole set of aerials and lights but skips three
// 30° bays on one side of the ring and two on the other. Continue the
// profile measured at the exposed edges. The original bow gap stays open.
import * as THREE from 'three';

// Distance from the axis, height above the centre and the paint's
// reflectance relative to the hull. The dark recessed belt carries the
// existing lights. Radii are in the kit's units before normalisation.
const section = [
  [1540, -67, 0.18], [1579, -68, 0.8], [1557, -85], [1483, -117], [1440, -131],
  [1288, -180], [1123, -216], [956, -230], [860, -179], [860, -62],
  [873, -60, 0.17], [873, 61, 0.17], [860, 63], [860, 178], [956, 225],
  [982, 227], [1113, 211], [1123, 210, 0.8], [1288, 172], [1440, 118],
  [1483, 100], [1557, 62], [1579, 42, 0.8], [1540, 40, 0.18], [1540, -67, 0.18],
].reverse(); // walk up the outer edge so the faces point outwards

export function completeRing(root) {
  let hull;
  root.traverse((o) => {
    if (o.material?.name === 'M_LucrehulkClass_DroidBattleShip_MainHull_01_lods' && o.geometry.attributes.position?.count === 4380) hull = o;
  });
  if (!hull) return;
  const material = hull.material.clone();
  material.vertexColors = true;
  const profile = section.map(([r, y]) => new THREE.Vector2(r, y));
  // Overlap the cut edges slightly, including the sloping aft joint.
  for (const [start, span, segments] of [[59.3, 93, 12], [-152.3, 63, 8]]) {
    const g = new THREE.LatheGeometry(profile, segments, THREE.MathUtils.degToRad(start), THREE.MathUtils.degToRad(span));
    const colours = [];
    for (let i = 0; i <= segments; i++) {
      for (const [, , v = 1] of section) colours.push(v, v, v);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    root.add(new THREE.Mesh(g, material));
  }
}
