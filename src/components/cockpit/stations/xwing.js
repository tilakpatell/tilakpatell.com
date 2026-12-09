// Artoo's seat: the astromech socket behind the X-wing's pilot, seen from the
// droid's dome. The dome turns with the twin guns on its top (the site's own:
// an X-wing has no turret in the films), its rim and its blue-and-silver
// panels round the bottom of the view; out past it, still, the fuselage
// running forward to the nose, the pilot's canopy ahead, the four S-foils
// open in their X with a cannon at each tip, and the engines' cowls at
// their roots. (./index.js: what a station is.)

import * as THREE from 'three';
import { createRigLights } from '../rigLights';
import { glassMat } from '../kit';
import { barrels, lampAt, owner, plating, scatterBoxes, shell, sight } from './parts';

export const EYE = [0, 0.02, 0];

const FOIL = 0.23; // (the S-foils' angle open, either way from level)

export function build({ tier = 'mid' } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-xwing';
  const hullMat = plating(own, { base: '#c9c6bd', cols: 5, rows: 3, seed: 31, rx: 3, ry: 2, metalness: 0.2, grime: 0.45, scuffs: 60 });
  const darkMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.7, metalness: 0.45 }));
  const redMat = own.mat(new THREE.MeshStandardMaterial({ color: 0xb3352b, roughness: 0.6, metalness: 0.2 }));
  const gunMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x55575a, roughness: 0.4, metalness: 0.8 }));
  // ── the X-wing, fixed: its back under you, its nose out ahead ──
  const spine = new THREE.Mesh(own.geo(new THREE.BoxGeometry(1.25, 0.7, 3.2)), hullMat);
  spine.position.set(0, -0.65, 0.6);
  inside.add(spine);
  // the nose, tapering away forward, flat-sided as the X-wing's is
  const noseGeo = own.geo(new THREE.CylinderGeometry(0.28, 0.62, 6.5, 4, 1));
  noseGeo.rotateY(Math.PI / 4);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, hullMat);
  nose.scale.set(1.2, 0.85, 1);
  nose.position.set(0, -0.62, -4.2);
  inside.add(nose);
  // its red stripe, down each side
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.02, 0.1, 4.2)), redMat);
    stripe.position.set(side * 0.55, -0.55, -3.3);
    stripe.rotation.y = side * -0.05;
    inside.add(stripe);
  }
  // the pilot's canopy, just ahead: its frame and glass
  const canopy = new THREE.Group();
  canopy.position.set(0, -0.28, -1.35);
  inside.add(canopy);
  const frameMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x2a2b2d, roughness: 0.5, metalness: 0.6 }));
  canopy.add(shell(own, [[0, 0.32], [0.18, 0.31], [0.38, 0.22], [0.48, 0.02], [0.5, -0.1]], own.mat(glassMat({ opacity: 0.1, rim: 0.22, tint: '#58697a' })), { segments: 6 }));
  // Luke in it: his orange flight suit's shoulders and his white helmet, the blast shield up
  const suit = new THREE.Mesh(own.geo(new THREE.SphereGeometry(0.16, 20, 12)), own.mat(new THREE.MeshStandardMaterial({ color: 0xd2691e, roughness: 0.8 })));
  suit.scale.set(1.4, 0.7, 0.5);
  suit.position.set(0, 0.02, 0.05);
  canopy.add(suit);
  const helmet = new THREE.Mesh(own.geo(new THREE.SphereGeometry(0.1, 20, 14)), own.mat(new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.45 })));
  helmet.position.set(0, 0.16, 0.04);
  helmet.scale.z = 0.45;
  canopy.add(helmet);
  for (const z of [-0.2, 0.15]) {
    const rib = new THREE.Mesh(own.geo(new THREE.TorusGeometry(0.46, 0.022, 6, 24, Math.PI)), frameMat);
    rib.position.z = z;
    rib.position.y = -0.05;
    canopy.add(rib);
  }
  canopy.scale.set(1, 1, 2.2);
  // the S-foils: two up, two down, from the engines' roots
  const wingGeo = own.geo(new THREE.BoxGeometry(4.6, 0.07, 1.4));
  wingGeo.translate(2.3, 0, 0);
  for (const side of [-1, 1]) {
    for (const up of [1, -1]) {
      const root = new THREE.Group();
      root.position.set(side * 0.62, -0.62 + up * 0.18, 1.1);
      root.rotation.z = side * up * FOIL;
      root.scale.x = side;
      inside.add(root);
      const wing = new THREE.Mesh(wingGeo, hullMat);
      root.add(wing);
      // the red marking near each tip
      const mark = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.5, 0.075, 1.2)), redMat);
      mark.position.set(3.6, 0, 0);
      root.add(mark);
      // the engine's cowl at the root
      const cowl = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.32, 0.36, 2.4, 20)), darkMat);
      cowl.rotation.x = Math.PI / 2;
      cowl.position.set(0.45, up * 0.25, 0.3);
      root.add(cowl);
      // the cannon at the tip, long and thin, out ahead
      const cannon = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.04, 0.06, 4, 12)), gunMat);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(4.62, 0, -1.6);
      root.add(cannon);
      const flash = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.07, 0.05, 0.3, 12)), darkMat);
      flash.rotation.x = Math.PI / 2;
      flash.position.set(4.62, 0, -3.6);
      root.add(flash);
    }
  }
  // the panels and vents on the back
  inside.add(
    scatterBoxes(own, darkMat, {
      count: tier === 'low' ? 10 : 26,
      seed: 12,
      place: (r) => ({ at: [(r() - 0.5) * 1.1, -0.29, (r() - 0.3) * 3], size: [0.08 + r() * 0.3, 0.03, 0.06 + r() * 0.3] }),
    }),
  );
  // ── the dome, turning: its rim round the bottom of the view, the guns on top ──
  const turn = new THREE.Group();
  turn.name = 'turn';
  inside.add(turn);
  const domeMat = own.mat(new THREE.MeshStandardMaterial({ color: 0xd9dbe0, roughness: 0.3, metalness: 0.75 }));
  const blueMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x2a55b8, roughness: 0.45, metalness: 0.3 }));
  // (the dome's band, seen from just inside its top: silver, with Artoo's blue panels)
  turn.add(shell(own, [[0.36, -0.52], [0.35, -0.42], [0.32, -0.34], [0.27, -0.3]], domeMat, { segments: 48 }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const p = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.11, 0.07, 0.015)), blueMat);
    p.position.set(Math.sin(a) * 0.345, -0.44, Math.cos(a) * 0.345);
    p.rotation.y = a;
    turn.add(p);
  }
  // the scope's read-out, Artoo's own colours
  const scope = sight(own, { w: 0.13, h: 0.08, colour: '#7fd4ff', title: 'R2 TURRET' });
  scope.mesh.position.set(0.2, -0.27, -0.3);
  scope.mesh.rotation.set(-0.7, -0.5, 0);
  turn.add(scope.mesh);
  // the guns, a pair on the dome's top, pitching on their pin
  const yoke = new THREE.Group();
  yoke.position.set(0, 0.3, 0.22);
  turn.add(yoke);
  const tip = own.mat(new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0x7fd4ff, emissiveIntensity: 0, roughness: 0.3 }));
  const pair = barrels(own, { count: 2, length: 1.2, radius: 0.022, apart: 0.42, mat: gunMat, tip });
  yoke.add(pair.group);
  const block = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.5, 0.08, 0.24)), domeMat);
  yoke.add(block);
  // ── the light: Artoo's own lamps, red and blue, the cold of space ──
  const rig = createRigLights({
    kind: 'xwing',
    tier,
    over: { glass: [{ dir: [0, 1, 0], spread: -0.2 }], floor: 0.6 },
    lamps: [
      { at: [0.2, -0.24, -0.26], range: 0.8, share: 0.4, accent: true },
      { at: [-0.2, -0.3, -0.1], range: 0.7, share: 0.3 },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  const eyeLamp = lampAt(turn, [-0.2, -0.36, -0.24], '#ff3b30', 0.05);
  lampAt(turn, [0.22, -0.36, -0.22], '#5cc8ff', 0.05);
  return {
    kind: 'xwing',
    inside,
    turn,
    eye: EYE,
    rig,
    envLook: { sky: [0.03, 0.035, 0.06], wall: [0.06, 0.06, 0.065], ceiling: [0.04, 0.045, 0.06], glow: [0.02, 0.05, 0.09], glass: { dir: [0, 1, 0], spread: -0.1 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      yoke.rotation.x = aim.p;
      pair.kick(firing, t);
      tip.emissiveIntensity = locked ? 0.2 : heat * 2;
      // (Artoo's red eye-lamp blinks as he works the guns)
      eyeLamp.material.opacity = 0.5 + 0.4 * Math.sin(t * (firing ? 18 : 3));
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
