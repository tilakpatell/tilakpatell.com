// The temple at the gate, put together: the mandapam round the portal
// (./mandapam.js), the gopuram behind it and the temple's wall
// (./gopuram.js), and the brass lamps, all on one bench by surface, so the
// whole temple is a handful of draws. Granite wears the house's rock scan
// and painted stucco its plaster scan (public/cc0/galaxy, Poly Haven's, as
// lib/three/core loads them once for the page), laid by UVs in metres; the
// carving is ./carving.js's relief. The bell swings, and the lamps' flames
// are ./flames.js's, with them the diyas' (given here as `wicks`).
//
// temple({ keep, wicks }) → { group, lights: [[x, y, z]], update(t), ready }
//   `wicks`: more flames to draw with the lamps' ([[x, y, z, size]])

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { CORE, loadCore } from '../../lib/three/core';
import { anisotropyFor } from '../../lib/three/textures';
import { bench, box, cyl, rbox } from './craft';
import { GRANITE_M, frieze, granite, panels } from './carving';
import { flames } from './flames';
import { crowd, gopuram } from './gopuram';
import { PLINTH, lamp, mandapam } from './mandapam';

export const GOPURAM = { at: [0, -66], scale: 1.0 };
// the tall lamps: a pair on the ground before the steps, a pair inside by the door
const LAMPS = [
  [-3.7, 0, 2.6, 1],
  [3.7, 0, 2.6, 1],
  [-1.75, PLINTH, 0.75, 0.62],
  [1.75, PLINTH, 0.75, 0.62],
];

// a scan on a material of vertex colours, the colours kept (the scan is
// centred on a grey, so the material goes over white by as much)
function scanned(role, opts, keep, jobs) {
  const m = keep(new THREE.MeshStandardMaterial({ vertexColors: true, ...opts }));
  jobs.push(
    loadCore(role)
      .then((scan) => {
        if (!scan?.map) return;
        m.map = scan.map;
        if (budget().tier !== 'low' && scan.normalMap) m.normalMap = scan.normalMap;
        m.color.setScalar(1 / (CORE[role]?.mean ?? 0.8) ** 2.2);
        m.needsUpdate = true;
      })
      .catch(() => {}),
  );
  return m;
}

export function temple({ keep, wicks = [] }) {
  const group = new THREE.Group();
  const jobs = [];
  const b = bench({ granite: GRANITE_M, stucco: CORE.adobe?.metres ?? 2 });
  const { bell } = mandapam(b);
  gopuram(b, GOPURAM);
  // the plinths Nandi and Ganesha sit on, moulded like the gate's
  b.add('granite', 0xc8c3bc, box(2.4, 0.12, 3.2, 0, 0.06, 0).rotateY(Math.PI * 0.82).translate(-6.2, 0, 6.5), rbox(2.2, 0.33, 3.0, 0, 0.285, 0, 0.08).rotateY(Math.PI * 0.82).translate(-6.2, 0, 6.5));
  b.add('granite', 0xc8c3bc, cyl(1.36, 1.4, 0.14, 6.2, 0, 5.6, 32), cyl(1.15, 1.28, 0.62, 6.2, 0.14, 5.6, 32), cyl(1.28, 1.2, 0.14, 6.2, 0.76, 5.6, 32));
  const spots = [];
  for (const [x, y, z, s] of LAMPS) for (const w of lamp(b, x, y, z, s)) spots.push([...w, 0.26 * s]);

  const carved = panels();
  const band = frieze();
  for (const t of [carved.map, carved.normalMap, band.map, band.normalMap]) keep(t).anisotropy = anisotropyFor(8);
  const low = budget().tier === 'low';
  const mats = {
    granite: keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: keep(granite()), roughness: 0.66 })),
    stucco: scanned('adobe', { roughness: 0.85 }, keep, jobs),
    carved: keep(new THREE.MeshStandardMaterial({ map: carved.map, normalMap: low ? null : carved.normalMap, roughness: 0.62, vertexColors: true })),
    frieze: keep(new THREE.MeshStandardMaterial({ map: band.map, normalMap: low ? null : band.normalMap, roughness: 0.62, vertexColors: true })),
    brass: keep(new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.28, vertexColors: true })),
  };
  // (the stone's relief is the rock scan's, at the rock's own size: no colour of its own)
  if (!low)
    jobs.push(
      loadCore('rock')
        .then((scan) => {
          if (!scan?.normalMap) return;
          mats.granite.normalMap = scan.normalMap;
          mats.granite.normalScale.setScalar(0.8);
          mats.granite.needsUpdate = true;
        })
        .catch(() => {}),
    );
  mats.carved.normalScale.set(1.4, 1.4);
  mats.frieze.normalScale.set(1.2, 1.2);
  for (const surface of b.surfaces()) {
    const mesh = b.mesh(surface, mats[surface], keep);
    mesh.castShadow = surface !== 'stucco'; // (the tower and wall stand beyond the sun's shadow box)
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const m of crowd(GOPURAM, keep)) group.add(m);

  const swing = new THREE.Group();
  swing.position.set(...bell.pivot);
  const bellMesh = new THREE.Mesh(keep(bell.geometry), mats.brass);
  bellMesh.castShadow = true;
  swing.add(bellMesh);
  group.add(swing);

  const fire = flames([...spots, ...wicks], keep);
  group.add(fire.mesh);

  return {
    group,
    // where the lamps' light comes from: the big pair's dishes
    lights: LAMPS.slice(0, 2).map(([x, y, z, s]) => [x, y + 2.2 * s, z]),
    update(t) {
      fire.update(t);
      // (rung a while ago, still swinging a little)
      swing.rotation.z = Math.sin(t * 2.1) * 0.06 * (0.6 + 0.4 * Math.sin(t * 0.23));
      swing.rotation.x = Math.sin(t * 1.7 + 1) * 0.02;
    },
    get ready() {
      return Promise.all(jobs);
    },
  };
}
