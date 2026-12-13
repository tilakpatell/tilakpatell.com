// A ship’s landing gear, which the site’s models lack: short struts under the hull’s deepest part,
// lowered and raised. Any renderer (three’s own materials, which the node renderer takes as they are):
// the live landings (./landing.js, ./landingNodes.js) and the films’ ship (./filmShip.js) wear it.
//
//   LIFT: metres from the model’s origin down to the gear’s feet
//   gearOf(model, box, { legs, floor }) → { legs, set(k) }: the gear, legs in the model’s own frame
//     ([x, z] under its hull, LEGS by default: the Falcon’s), feet at `floor` (y in that frame, −LIFT
//     by default) once down; set(k) lowers it, 0 up to 1 down

import * as THREE from 'three';

export const LIFT = 0.5;

// the gear’s legs, short struts under the hull’s deepest part round its middle (metres in the model’s
// frame, the saucer’s middle 4.3 m back of the origin)
const LEGS = [
  [4.2, 6.8],
  [-4.2, 6.8],
  [4.2, -0.6],
  [-4.2, -0.6],
];

// the hull’s underside over (x, z): a ray from inside it, straight down
function undersideAt(model, x, z, box) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, box.max.y + 1, z), new THREE.Vector3(0, -1, 0));
  const hits = ray.intersectObject(model, true);
  return hits.length ? hits[hits.length - 1].point.y : box.min.y;
}

export function gearOf(model, box, { legs: spots = LEGS, floor = -LIFT } = {}) {
  // (the hull’s own grey, worn metal: the gear is the ship’s, not black posts under it)
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.55, roughness: 0.55 });
  const legs = spots.map(([x, z]) => {
    const top = undersideAt(model, x, z, box) + 0.3;
    const group = new THREE.Group();
    group.position.set(x, top, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1, 12), metal);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 8), metal);
    strut.rotation.z = Math.sign(x) * 0.35;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.24, 16), metal);
    for (const m of [leg, strut, foot]) {
      m.castShadow = true;
      group.add(m);
    }
    return { group, leg, strut, foot, reach: top - floor };
  });
  return {
    legs,
    set(k) {
      for (const g of legs) {
        const l = Math.max(0.05, g.reach * k);
        g.group.visible = k > 0.02;
        g.leg.scale.y = l;
        g.leg.position.y = -l / 2;
        g.strut.scale.y = l * 0.8;
        g.strut.position.set(-Math.sign(g.group.position.x) * l * 0.12, -l * 0.42, 0);
        g.foot.position.y = -l + 0.14;
      }
    },
  };
}
