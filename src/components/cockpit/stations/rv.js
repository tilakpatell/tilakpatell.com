// Jesse's seat: up through the RV's roof vent, sat on a cooler, a cannon on a
// ring mount bolted to the roof rails. Round you, still: the roof going away
// forward over the cab and back to the exhaust stacks, the rails down each
// side, the air conditioner's box, the wings out either side; turning with
// the gun, the ring, its two handles, the breech with its sight screen
// zip-tied on, and the barrel in its cooling jacket. The ring stops short of
// the stacks behind (turret.js's MOUNTS.rv). (./index.js: what a station is.)

import * as THREE from 'three';
import { createRigLights } from '../rigLights';
import { barrels, grips, lampAt, owner, plating, scatterBoxes, sight } from './parts';

export const EYE = [0, 0.02, 0.32];

export function build({ tier = 'mid' } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-rv';
  const roofMat = plating(own, { base: '#e8e1cf', cols: 2, rows: 6, seed: 51, rx: 1, ry: 4, metalness: 0.1, grime: 0.55, scuffs: 90 });
  const brownMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.75, metalness: 0.1 }));
  const railMat = own.mat(new THREE.MeshStandardMaterial({ color: 0xb8b8b4, roughness: 0.35, metalness: 0.85 }));
  const darkMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x2e2d2b, roughness: 0.8, metalness: 0.3 }));
  // ── the RV, fixed ──
  const roof = new THREE.Mesh(own.geo(new THREE.BoxGeometry(2.4, 0.12, 7.6)), roofMat);
  roof.position.set(0, -0.78, 0.2);
  inside.add(roof);
  // the cab's roof, lower, out ahead, and the brown stripe down each side
  const cab = new THREE.Mesh(own.geo(new THREE.BoxGeometry(2.3, 0.1, 1.6)), roofMat);
  cab.position.set(0, -1.1, -4.4);
  cab.rotation.x = 0.12;
  inside.add(cab);
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.04, 0.22, 7.6)), brownMat);
    stripe.position.set(side * 1.22, -0.98, 0.2);
    inside.add(stripe);
    // the rails, on stand-offs
    const rail = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.025, 0.025, 6.6, 10)), railMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * 1.02, -0.62, 0.3);
    inside.add(rail);
    for (let i = 0; i < 6; i++) {
      const post = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8)), railMat);
      post.position.set(side * 1.02, -0.68, -2.8 + i * 1.24);
      inside.add(post);
    }
    // the wings, out to each side and swept a little back
    const wing = new THREE.Mesh(own.geo(new THREE.BoxGeometry(3.6, 0.08, 1.5)), roofMat);
    wing.position.set(side * 3, -1.15, 0.9);
    wing.rotation.set(0, side * 0.18, side * -0.06);
    inside.add(wing);
    const edge = new THREE.Mesh(own.geo(new THREE.BoxGeometry(3.6, 0.09, 0.12)), brownMat);
    edge.position.set(side * 3, -1.14, 0.18);
    edge.rotation.set(0, side * 0.18, side * -0.06);
    inside.add(edge);
    // the exhaust stacks, behind
    const stack = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.09, 0.11, 1.5, 16)), railMat);
    stack.position.set(side * 0.7, -0.15, 3.6);
    inside.add(stack);
    const lip = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.12, 0.1, 0.1, 16)), darkMat);
    lip.position.set(side * 0.7, 0.62, 3.6);
    inside.add(lip);
  }
  // the air conditioner, and the roof's clutter
  const ac = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.9, 0.32, 1.1)), roofMat);
  ac.position.set(0, -0.56, 2.2);
  inside.add(ac);
  inside.add(
    scatterBoxes(own, darkMat, {
      count: tier === 'low' ? 6 : 16,
      seed: 5,
      place: (r) => ({ at: [(r() - 0.5) * 1.8, -0.7, -2.8 + r() * 6], size: [0.1 + r() * 0.3, 0.05 + r() * 0.06, 0.1 + r() * 0.3] }),
    }),
  );
  // the hatch's rim round you
  const rim = new THREE.Mesh(own.geo(new THREE.TorusGeometry(0.5, 0.04, 8, 4)), darkMat);
  rim.rotation.set(Math.PI / 2, 0, Math.PI / 4);
  rim.position.set(0, -0.7, 0.32);
  inside.add(rim);
  // ── the mount, turning: the ring, the handles, the gun ──
  const turn = new THREE.Group();
  turn.name = 'turn';
  turn.position.set(0, 0, 0);
  inside.add(turn);
  const ring = new THREE.Mesh(own.geo(new THREE.TorusGeometry(0.44, 0.035, 10, 48)), railMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, -0.55, 0.32);
  turn.add(ring);
  const metal = own.mat(new THREE.MeshStandardMaterial({ color: 0x5c5c5a, roughness: 0.4, metalness: 0.8 }));
  const rubber = own.mat(new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.9 }));
  const hands = grips(own, { metal, rubber, at: [0, -0.3, -0.12], apart: 0.4 });
  turn.add(hands.group);
  const yoke = new THREE.Group();
  yoke.position.set(0, -0.12, 0.02);
  turn.add(yoke);
  const breech = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.2, 0.18, 0.5)), metal);
  breech.position.set(0, 0, -0.2);
  yoke.add(breech);
  const tip = own.mat(new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffcf6a, emissiveIntensity: 0, roughness: 0.3, metalness: 0.9 }));
  const gun = barrels(own, { count: 1, length: 1.5, radius: 0.045, mat: metal, tip });
  gun.group.position.set(0, 0.02, -0.45);
  yoke.add(gun.group);
  // the ammunition box on the side, and the sight screen zip-tied to the breech
  const box = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.14, 0.16, 0.26)), own.mat(new THREE.MeshStandardMaterial({ color: 0x4b5a32, roughness: 0.8 })));
  box.position.set(-0.19, -0.02, -0.22);
  yoke.add(box);
  const scope = sight(own, { w: 0.15, h: 0.09, colour: '#ffcf6a', title: 'ROOF GUN' });
  scope.mesh.position.set(0.13, 0.12, -0.14);
  scope.mesh.rotation.set(-0.3, -0.3, 0);
  yoke.add(scope.mesh);
  // ── the light: the open sky, and the dash's warm glow up the hatch ──
  const rig = createRigLights({
    kind: 'rv',
    tier,
    over: { glass: [{ dir: [0, 1, 0], spread: -1 }], floor: 1 },
    lamps: [
      { at: [0, -0.62, 0.32], range: 1.2, share: 0.5 },
      { at: [0.13, 0.06, -0.12], range: 0.5, share: 0.25, accent: true },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  lampAt(inside, [0, -0.66, 0.32], '#ffbf73', 0.18);
  return {
    kind: 'rv',
    inside,
    turn,
    eye: EYE,
    rig,
    envLook: { sky: [0.05, 0.06, 0.09], ceiling: [0.05, 0.06, 0.09], wall: [0.05, 0.05, 0.06], glow: [0.08, 0.05, 0.02], glass: { dir: [0, 1, 0], spread: -0.6 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      yoke.rotation.x = aim.p;
      hands.pull(firing);
      gun.kick(firing, t);
      tip.emissiveIntensity = locked ? 0.2 : heat * 1.8;
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
