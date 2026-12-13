// The mela's people drawn (./melapeople.js says who and where): the party's
// crowd of Meshy bodies (./herocrowd.js on lib/three/crowd.js, a draw a body
// and its far cut past `near`), the hand-made rows (./herofolk.js) kept for
// their shadows underfoot. The strollers walk their loops at their pace (the
// crowd matches their stride to it), the riders go round in the wheel's
// cars, and the keepers and their customers stand and wait at the stalls.
// Nobody is drawn while the eye is far from the fair (FAR): the party is
// 150 m up the street, and a crowd's copies aren't culled one by one.
//
// createMelaCrowd(scene, { detail }) → { group, update(t), dispose }

import * as THREE from 'three';
import { createFolk } from './herofolk';
import { createHeroCrowd, handOver } from './herocrowd';
import { MELA } from './melaplan';
import { LOOPS, alongLoop, melaPeople, riderAt } from './melapeople';

// (the fair's middle, and how far from it the eye may be before its people go)
const MIDDLE = new THREE.Vector3(0, 4, (MELA.z0 + MELA.z1) / 2);
const FAR = 120;

export function createMelaCrowd(scene, { detail = 'high' } = {}) {
  const { rows, strollers, riders } = melaPeople({ detail });
  // (a rider's shadow would be drawn at their feet, in the car: none)
  for (const r of riders) rows[r.row].blob = 0.001;
  const handed = handOver(rows);
  const folk = createFolk(rows, { coarse: detail === 'low' });
  const crowd = createHeroCrowd({ folk, rows: handed, near: detail === 'low' ? 0 : 10, switches: [] });
  const group = new THREE.Group();
  group.name = 'mela-crowd';
  group.add(folk.group, crowd.group);
  // (where the eye is: a probe that draws nothing, told the camera as it's drawn, always)
  const eye = new THREE.Vector3(0, 0, -1e6);
  const probe = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  probe.frustumCulled = false;
  probe.onBeforeRender = (r, s, cam) => cam.getWorldPosition(eye);
  scene.add(group, probe);

  const at = {}; // (one place, written in for each in turn)
  return {
    group,
    update(t) {
      group.visible = eye.distanceTo(MIDDLE) < FAR;
      if (!group.visible) return;
      // (written straight into each row: no object a person a frame)
      for (let i = 0; i < strollers.length; i++) {
        const s = strollers[i];
        const p = alongLoop(LOOPS[s.loop], s.s0 + s.speed * t, at);
        const row = folk.people[s.row];
        row.x = p.x;
        row.z = p.z;
        row.face = s.speed < 0 ? p.face + Math.PI : p.face;
      }
      for (let i = 0; i < riders.length; i++) {
        const p = riderAt(riders[i], t, MELA.wheel, at);
        const row = folk.people[riders[i].row];
        row.x = p.x;
        row.y = p.y;
        row.z = p.z;
      }
      folk.update(t);
      crowd.update(t);
    },
    dispose() {
      folk.dispose();
      crowd.dispose();
      probe.geometry.dispose();
      probe.material.dispose();
      group.removeFromParent();
      probe.removeFromParent();
    },
  };
}
