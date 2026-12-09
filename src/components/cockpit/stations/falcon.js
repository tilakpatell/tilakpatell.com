// Chewie's seat: the Falcon's dorsal quad-laser well. A round seat on a ring
// that turns with the guns, a curved window ribbed with frame round the front
// and over the top, two grips on a cross-bar, the sight screen on its arm,
// the four barrels over your head in two pairs; and below the window, the
// Falcon's own top hull going out to its rim, the mandibles ahead and the
// cockpit's tube out to the right, which stays put as the well turns.
// (./index.js: what a station is.)

import * as THREE from 'three';
import { createRigLights } from '../rigLights';
import { barrels, grips, lampAt, owner, plating, ribbedGlass, scatterBoxes, shell, sight } from './parts';

export const EYE = [0, 0, 0.05];

export function build({ tier = 'mid' } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-falcon';
  // ── the hull, fixed: a shallow dome of grey plating out to the rim ──
  const hullMat = plating(own, { base: '#9c9a93', cols: 6, rows: 4, seed: 21, rx: 10, ry: 4, metalness: 0.25, grime: 0.5, scuffs: 70 });
  const darkMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x3a3936, roughness: 0.8, metalness: 0.4 }));
  const trimMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x6d6b66, roughness: 0.55, metalness: 0.6 }));
  const hull = shell(own, [[1.15, -0.62], [1.6, -0.78], [4, -1.05], [9, -1.7], [14, -2.5], [15.2, -2.9], [15.4, -3.3]], hullMat);
  inside.add(hull);
  // the trenches and boxes of machinery that run out across the top
  inside.add(
    scatterBoxes(own, darkMat, {
      count: tier === 'low' ? 36 : 90,
      seed: 4,
      place: (r) => {
        const a = r() * Math.PI * 2;
        const d = 2 + r() * 11.5;
        const y = -0.78 - (d / 14) * 1.75;
        return { at: [Math.cos(a) * d, y + 0.04, Math.sin(a) * d], size: [0.3 + r() * 1.2, 0.1 + r() * 0.2, 0.2 + r() * 0.5], spin: -a };
      },
    }),
  );
  // the mandibles, forward, a gap between them
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(own.geo(new THREE.BoxGeometry(2.6, 0.9, 9)), hullMat);
    m.position.set(side * 2.1, -2.4, -16.5);
    inside.add(m);
    const tip = new THREE.Mesh(own.geo(new THREE.BoxGeometry(2.4, 0.5, 1.2)), trimMat);
    tip.position.set(side * 2.1, -1.9, -20.4);
    inside.add(tip);
  }
  // the cockpit's tube, out on the right and forward
  const tube = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(1.2, 1.35, 7, 32)), hullMat);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(12.5, -2.1, -7.5);
  inside.add(tube);
  const nose = new THREE.Mesh(own.geo(new THREE.SphereGeometry(1.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), trimMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(12.5, -2.1, -11);
  inside.add(nose);
  // the dish, on the left
  const dish = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(1.8, 0.4, 0.4, 28)), trimMat);
  dish.position.set(-8, -1.2, -6);
  dish.rotation.set(0.3, 0, 0.5);
  inside.add(dish);
  // the well's collar, round you at the hull
  inside.add(shell(own, [[1.02, -0.66], [1.18, -0.6], [1.22, -0.52], [1.08, -0.48]], trimMat, { segments: 64 }));

  // ── the well, turning with the guns ──
  const turn = new THREE.Group();
  turn.name = 'turn';
  inside.add(turn);
  const frame = own.mat(new THREE.MeshStandardMaterial({ color: 0x2c2b29, roughness: 0.6, metalness: 0.7 }));
  // (down to 27° under the horizon, so the hull shows through it out to the rim)
  turn.add(ribbedGlass(own, { radius: 1, yaw: [-1.35, 1.35], tilt: [0.12, 2.05], ribs: 8, rings: 3, frame }));
  // the wall behind and below the glass: the well's drum, plated, open at the window
  const wallMat = plating(own, { base: '#55524c', cols: 4, rows: 2, seed: 8, rx: 6, ry: 1, metalness: 0.4, grime: 0.6 });
  const drum = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(1.03, 1.03, 1.9, 48, 1, true, Math.PI + 1.35, Math.PI * 2 - 2.7)), wallMat);
  drum.material.side = THREE.DoubleSide;
  drum.position.y = 0.07;
  turn.add(drum);
  // (a cylinder's θ = 0 is behind, +z: the window's gap is the π ± 1.35 ahead)
  const sill = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(1.03, 0.98, 0.56, 48, 1, true)), wallMat);
  sill.position.y = -0.7;
  turn.add(sill);
  const roof = new THREE.Mesh(own.geo(new THREE.SphereGeometry(1.03, 32, 12, 0, Math.PI * 2, 0, 0.14)), wallMat);
  turn.add(roof);
  // consoles either side under the window's edge, their buttons lit
  const panel = own.mat(new THREE.MeshStandardMaterial({ color: 0x2d2e30, roughness: 0.55, metalness: 0.3, emissive: 0xffb050, emissiveIntensity: 0.05 }));
  for (const side of [-1, 1]) {
    const c = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.34, 0.12, 0.42)), panel);
    c.position.set(side * 0.62, -0.5, -0.5);
    c.rotation.set(-0.35, side * 0.5, 0);
    turn.add(c);
    for (let i = 0; i < 6; i++) {
      const led = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.018, 0.008, 0.018)), own.mat(new THREE.MeshBasicMaterial({ color: [0xff4a3d, 0xffb02e, 0x58e07a][i % 3], toneMapped: false })));
      led.position.set(side * 0.62 + ((i % 3) - 1) * 0.06, -0.435, -0.46 - Math.floor(i / 3) * 0.08);
      turn.add(led);
    }
  }
  // the grips, and the sight screen on its arm
  const metal = own.mat(new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.35, metalness: 0.85 }));
  const rubber = own.mat(new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.9, metalness: 0 }));
  const hands = grips(own, { metal, rubber, at: [0, -0.32, -0.5], apart: 0.42 });
  turn.add(hands.group);
  const scope = sight(own, { w: 0.15, h: 0.1, colour: '#ffb347', title: 'QUAD LASERS' });
  scope.mesh.position.set(0.32, -0.34, -0.6);
  scope.mesh.rotation.set(-0.45, -0.45, 0);
  turn.add(scope.mesh);
  const arm = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 10)), metal);
  arm.position.set(0.38, -0.47, -0.56);
  arm.rotation.z = 0.5;
  turn.add(arm);
  // the guns: two pairs over your head, on a yoke that pitches
  const yoke = new THREE.Group();
  yoke.position.set(0, 0.62, 0.1);
  turn.add(yoke);
  const gunMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x4b4a47, roughness: 0.45, metalness: 0.8 }));
  const tipMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3, metalness: 0.9, emissive: 0xff4a3d, emissiveIntensity: 0 }));
  const pairs = [-1, 1].map((side) => {
    const b = barrels(own, { count: 2, length: 2.4, radius: 0.06, apart: 0.22, mat: gunMat, tip: tipMat });
    b.group.position.set(side * 0.62, 0, 0);
    yoke.add(b.group);
    return b;
  });
  const housing = new THREE.Mesh(own.geo(new THREE.BoxGeometry(1.5, 0.32, 0.7)), gunMat);
  yoke.add(housing);
  // ── the light: the dome's lamp over the seat, the consoles' glow ──
  const rig = createRigLights({
    kind: 'falcon',
    tier,
    over: { glass: [{ dir: [0, 0.4, -1], spread: 0.15 }], floor: 0.2 },
    lamps: [
      { at: [0, 0.6, 0.55], range: 2.4, share: 0.8 },
      { at: [-0.66, -0.3, -0.45], range: 0.9, share: 0.35, accent: true },
      { at: [0.66, -0.3, -0.45], range: 0.9, share: 0.35, accent: true },
      { at: [0.24, -0.12, -0.4], range: 0.6, share: 0.25, accent: true },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  lampAt(turn, [0, 0.62, 0.55], '#ffc78a', 0.16);
  return {
    kind: 'falcon',
    inside,
    turn,
    eye: EYE,
    rig,
    envLook: { sky: [0.03, 0.035, 0.06], wall: [0.03, 0.028, 0.026], glow: [0.1, 0.07, 0.03], glass: { dir: [0, 0.4, -1], spread: 0.2 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      yoke.rotation.x = aim.p;
      hands.pull(firing);
      for (const b of pairs) b.kick(firing, t);
      tipMat.emissiveIntensity = locked ? 0.2 : heat * 1.6;
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
