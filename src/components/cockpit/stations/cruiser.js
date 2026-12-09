// Morty's seat: swung down from the passenger side of Rick's cruiser into
// the belly gun's bubble. Above you, still, the cruiser's underside: its
// grey-green hull out to its rim, the vents and the glowing ring of its
// drive, the landing pads folded up; round you, turning with the gun, the
// bubble's glass in its frame, Morty's grips on a cross-bar and the sight
// folded down on its arm, with Rick's scrawl taped to it; and below the
// glass, the twin barrels of a gun that mostly points down. (./index.js:
// what a station is.)

import * as THREE from 'three';
import { createRigLights } from '../rigLights';
import { barrels, grips, lampAt, owner, plating, ribbedGlass, scatterBoxes, shell, sight } from './parts';

export const EYE = [0, -0.05, 0.05];

export function build({ tier = 'mid' } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-cruiser';
  const hullMat = plating(own, { base: '#8f9a8a', cols: 5, rows: 3, seed: 41, rx: 6, ry: 3, metalness: 0.35, grime: 0.55, scuffs: 50 });
  const darkMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x2f3430, roughness: 0.65, metalness: 0.5 }));
  const glowMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x0f1a10, emissive: 0x7dff6a, emissiveIntensity: 1.6, roughness: 0.4 }));
  // ── the cruiser's underside, fixed, over your head ──
  // (a saucer's belly: a shallow dome up from the bubble's collar out to the rim)
  inside.add(shell(own, [[0.62, 0.42], [1.2, 0.55], [2.6, 0.72], [4, 0.82], [4.6, 0.9], [4.8, 1.05]], hullMat));
  // the drive's ring, glowing green
  const ring = new THREE.Mesh(own.geo(new THREE.TorusGeometry(2.2, 0.07, 10, 96)), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.66;
  inside.add(ring);
  // the vents and boxes underneath
  inside.add(
    scatterBoxes(own, darkMat, {
      count: tier === 'low' ? 18 : 44,
      seed: 9,
      place: (r) => {
        const a = r() * Math.PI * 2;
        const d = 1.1 + r() * 3.2;
        return { at: [Math.cos(a) * d, 0.5 + (d / 4.6) * 0.32, Math.sin(a) * d], size: [0.12 + r() * 0.4, 0.05, 0.1 + r() * 0.25], spin: -a };
      },
    }),
  );
  // the landing pads, folded up against the belly
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const pad = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 20)), darkMat);
    pad.position.set(Math.cos(a) * 3.3, 0.72, Math.sin(a) * 3.3);
    inside.add(pad);
  }
  // the bubble's collar where it meets the hull
  inside.add(shell(own, [[0.5, 0.36], [0.66, 0.4], [0.7, 0.46], [0.56, 0.48]], darkMat, { segments: 64 }));
  // ── the bubble, turning with the gun ──
  const turn = new THREE.Group();
  turn.name = 'turn';
  inside.add(turn);
  const frame = own.mat(new THREE.MeshStandardMaterial({ color: 0x3c463a, roughness: 0.5, metalness: 0.65 }));
  // (all round below you and up to the hull: the glass of a gun that points down)
  turn.add(ribbedGlass(own, { radius: 0.62, yaw: [-Math.PI, Math.PI], tilt: [0.95, 3.05], ribs: 8, rings: 3, frame, tube: 0.012 }));
  // Morty's seat back and its frame, behind you
  const seatMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.85, metalness: 0 }));
  const back = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.46, 0.5, 0.08)), seatMat);
  back.position.set(0, -0.05, 0.42);
  back.rotation.x = 0.25;
  turn.add(back);
  // the grips, and the sight folded down on its arm
  const metal = own.mat(new THREE.MeshStandardMaterial({ color: 0x8e978c, roughness: 0.35, metalness: 0.85 }));
  const rubber = own.mat(new THREE.MeshStandardMaterial({ color: 0x1d1f1c, roughness: 0.9 }));
  const hands = grips(own, { metal, rubber, at: [0, -0.33, -0.32], apart: 0.36 });
  turn.add(hands.group);
  const scope = sight(own, { w: 0.11, h: 0.07, colour: '#9df06b', title: 'BELLY GUN' });
  scope.mesh.position.set(0.2, -0.24, -0.34);
  scope.mesh.rotation.set(-0.6, -0.45, 0);
  turn.add(scope.mesh);
  const arm = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 10)), rubber);
  arm.position.set(0.22, -0.12, -0.36);
  turn.add(arm);
  // (a note taped to the sight's edge, in Rick's hand)
  const note = new THREE.Mesh(own.geo(new THREE.PlaneGeometry(0.03, 0.025)), own.mat(new THREE.MeshStandardMaterial({ color: 0x9c9466, roughness: 0.9 })));
  note.position.set(0.272, -0.215, -0.33);
  note.rotation.set(-0.6, -0.45, 0.12);
  turn.add(note);
  // the guns, under the bubble, pitching on their pin
  const yoke = new THREE.Group();
  yoke.position.set(0, -0.5, -0.05);
  turn.add(yoke);
  const gunMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x55605a, roughness: 0.4, metalness: 0.8 }));
  const tip = own.mat(new THREE.MeshStandardMaterial({ color: 0x1a221a, emissive: 0x9df06b, emissiveIntensity: 0, roughness: 0.3 }));
  const pair = barrels(own, { count: 2, length: 1.3, radius: 0.04, apart: 0.24, mat: gunMat, tip });
  yoke.add(pair.group);
  yoke.add(new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.4, 0.16, 0.34)), gunMat));
  // ── the light: the drive's green from above, a dome lamp, the sight's glow ──
  const rig = createRigLights({
    kind: 'cruiser',
    tier,
    over: { glass: [{ dir: [0, -1, 0], spread: -0.3 }], floor: 0.15 },
    lamps: [
      { at: [0, 0.4, 0], range: 1.6, share: 0.7, accent: true },
      { at: [0, -0.12, -0.28], range: 0.5, share: 0.3, accent: true },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  lampAt(inside, [0, 0.42, 0], '#9dff8a', 0.12);
  return {
    kind: 'cruiser',
    inside,
    turn,
    eye: EYE,
    rig,
    envLook: { sky: [0.03, 0.035, 0.05], ceiling: [0.06, 0.08, 0.06], glow: [0.04, 0.12, 0.05], glass: { dir: [0, -1, 0], spread: -0.2 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      yoke.rotation.x = aim.p;
      hands.pull(firing);
      pair.kick(firing, t);
      tip.emissiveIntensity = locked ? 0.2 : heat * 1.8;
      glowMat.emissiveIntensity = 1.4 + 0.25 * Math.sin(t * 2.2);
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
