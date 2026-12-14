// The Projects station’s things to do, drawn and answered (home/projects.js
// stands their use spots, home/projectsDo.js says their rules, the store is
// homeDo’s `doing`; projectsScene.js composes this). A console beside each
// featured project’s bench, its screen lit, where E opens the demo’s sheet
// (projectsSheets.jsx); the mend’s three steps along the belt (the jam at
// the chute, the drive at the hood, the start at the belt’s panel, drawn
// here), each in its turn, and the amber beacon on the chute that turns
// while the belt is jammed; the printer, where E starts a keepsake’s print from its
// first layer. The belt stands still until it is mended, and stays mended.
//
//   dressUse(bag, glow, spots, kit)   the consoles and the panel, added to the hall’s merged meshes (no
//     draw of their own); spots: the station’s use spots (homePlan.js’s), kit: { COL, LIT }
//   createUse({ doing, inRoom, keep, at }) → { jammed(), printFrom(), step(t), use(spot), offers(spot) }
//     at: where the beacon stands ([x, y, z]); printFrom(): the time the print in hand began (0 till E)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mendOffer, mendUse } from './projectsDo';

const DEMO = /^demo\d$/;
const face = (s) => Math.atan2(s.x - s.px, s.z - s.pz); // (the way from it to where you stand)

// a geometry turned to face `yaw` and set at [x, y, z]
const placed = (g, yaw, x, y, z, tilt = 0) => g.rotateX(tilt).rotateY(yaw).translate(x, y, z);

export function dressUse(bag, glow, spots, { COL, LIT }) {
  for (const s of spots.filter((x) => x.kind === 'use')) {
    const yaw = face(s);
    if (DEMO.test(s.use)) {
      // a pedestal, its screen slanted up to whoever stands at it, a strip lit at its foot
      bag.add(placed(new THREE.BoxGeometry(0.56, 1.02, 0.42), yaw, s.px, 0.51, s.pz), COL.dark);
      bag.add(placed(new THREE.BoxGeometry(0.7, 0.48, 0.06), yaw, s.px, 1.2, s.pz, -0.55), COL.steel);
      glow.add(placed(new THREE.BoxGeometry(0.6, 0.38, 0.02), yaw, s.px, 1.2, s.pz, -0.55).translate(Math.sin(yaw) * 0.04, 0.025, Math.cos(yaw) * 0.04), LIT.green);
      glow.add(placed(new THREE.BoxGeometry(0.5, 0.03, 0.03), yaw, s.px, 0.12, s.pz).translate(Math.sin(yaw) * 0.22, 0, Math.cos(yaw) * 0.22), LIT.cyan);
    } else if (s.use === 'mend-start') {
      // the belt’s panel on its post: a box of switches, a green go and a red stop on its face
      const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
      bag.add(placed(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 12), yaw, s.px, 0.45, s.pz), COL.steel);
      bag.add(placed(new THREE.BoxGeometry(0.62, 0.5, 0.22), yaw, s.px, 1.15, s.pz), COL.yellow);
      for (const [k, colour] of [[-0.15, LIT.green], [0.15, LIT.red]]) glow.add(placed(new THREE.BoxGeometry(0.11, 0.11, 0.03), yaw, s.px + fz * k + fx * 0.12, 1.2, s.pz - fx * k + fz * 0.12), colour);
    }
  }
}

// the station’s own pieces the scene stands (scripts/meshy-home-projects.mjs, from Meshy): the cabinet that
// plays, and the keepsake on the printer’s bed, shown once one has been printed
//   standOwn({ cut, modelIn, setAll, put, cabinet: [x, z, yaw], bed: [x, y, z] }) → { loads, show(on) }
export function standOwn({ cut, modelIn, setAll, put, cabinet, bed }) {
  let keepsake = null;
  let on = false;
  const apply = () => keepsake?.meshes.forEach((m) => (m.visible = on));
  const own = (piece) => `/models/universe/home/projects/${piece}${cut}.glb`;
  const loads = [
    modelIn('arcade', own('arcadecab'), 1, 'cabinet-own').then((m) => m && setAll(m, 0, put(cabinet[0], 0, cabinet[1], cabinet[2], 2.05 / m.size[1]))),
    modelIn('fab', own('keepsake'), 1, 'keepsake').then((m) => {
      if (!m) return;
      setAll(m, 0, put(bed[0], bed[1], bed[2]));
      keepsake = m;
      apply();
    }),
  ];
  return {
    loads,
    show(v) {
      if (v === on) return;
      on = v;
      apply();
    },
  };
}

export function createUse({ doing, inRoom, keep, at }) {
  const seen = (id) => Boolean(doing?.seen('use', id));
  const jammed = () => !seen('mend-start');
  // the beacon on the chute: an amber lamp and its flare in one mesh, turning while the belt is jammed
  const g = mergeGeometries([new THREE.CylinderGeometry(0.11, 0.13, 0.26, 16), new THREE.BoxGeometry(0.5, 0.05, 0.05).translate(0, 0.04, 0)], false);
  const beacon = new THREE.Mesh(keep(g), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.2, 0.15), toneMapped: false })));
  beacon.position.set(...at);
  beacon.name = 'projects-beacon';
  inRoom('hall', beacon);
  let from = 0;
  let now = 0;
  return {
    jammed,
    printFrom: () => from,
    step(t) {
      now = t;
      beacon.visible = jammed();
      if (beacon.visible) {
        beacon.rotation.y = t * 5;
        beacon.scale.setScalar(0.85 + 0.15 * Math.abs(Math.sin(t * 5)));
      }
    },
    offers(spot) {
      return mendOffer(seen, spot.use);
    },
    use(spot) {
      if (spot.use === 'print') {
        from = now;
        return { say: 'Printing a keepsake, a layer at a time.' };
      }
      return mendUse(seen, spot.use);
    },
  };
}
