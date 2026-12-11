// Who rides beside you in the cruiser, on the passenger seat (./cruiser.js
// and its node twin seat them the same way, from here): Morty, as ever; Rick,
// when Morty has the wheel; or a second Rick, when the one on your guns flies
// a cruiser of their own (universe/cabs.js’s cabCrew says which). The figure is the
// cast’s (rickmorty/portal/meshyCast.js, or its node twin: the caller loads
// it), on its own sit clip, its texture snapped to the show’s colours for
// them (the caller’s drawnSkin), its hips just above the cushion. Each frame:
// sat up, looking over at you now and then (nervously), the hands on the
// knees (the clip leaves the arms out over nothing: a two-bone reach, the
// elbows out and back); when you go, the arms up and the head back.
//
//   MATES[id] → { tall, palette }: how tall the figure’s made (standing:
//     sat, the seat fits Morty at 1.5), and the show’s colours for them
//   cruiserCrew(crew) → { driver, mate }: who drives (rick or morty) and who
//     sits beside (morty, rick or null), from build’s `crew` (either left
//     out: Rick drives, and the other of the two sits beside)
//   mateIds(mate) → the cast’s ids to load for `mate` (none for no one)
//   seatMate({ ship, cast, id, drawnSkin, disposers }) → { group, update(t,
//     { launching, lt }) } or null (no such figure)

import * as THREE from 'three';
import { reach } from '../../../lib/three/ik';
import { smooth } from '../timeline';

export const MATES = Object.freeze({
  morty: Object.freeze({ tall: 1.5, palette: ['#f6c0a0', '#f4ec6c', '#f1f5f7', '#2a5b86', '#6a4416', '#e9a184'] }),
  // (Rick’s texture as Meshy painted it, its own colours made flat: the coat’s
  // whites and greys, the hair and shirt’s blue, the skin, the trousers’ brown)
  rick: Object.freeze({ tall: 1.74, palette: ['#f2d6c4', '#bfe3ee', '#f1f5f7', '#c9ccc6', '#a3a6a4', '#7d8285', '#5e4b2c', '#2e2e33'] }),
});

export const mateIds = (mate) => (MATES[mate] ? [mate] : []);

export function cruiserCrew(crew = null) {
  const driver = crew?.driver === 'morty' ? 'morty' : 'rick';
  const other = driver === 'rick' ? 'morty' : 'rick';
  const mate = crew?.mate === null ? null : MATES[crew?.mate] ? crew.mate : other;
  return { driver, mate };
}

// where the hips sit (the cushion’s middle, a little above it), in the ship
const SEAT = new THREE.Vector3(0.4, 0.6, 0.5);

export function seatMate({ ship, cast, id, drawnSkin, disposers }) {
  const who = MATES[id] ? cast.make(id) : null;
  if (!who) return null;
  const g = who.group;
  g.scale.setScalar(MATES[id].tall / who.height);
  g.rotation.y = Math.PI;
  for (const [n, a] of Object.entries(who.act ?? {})) a.setEffectiveWeight(n === 'sit' ? 1 : 0);
  who.mixer?.update(0.01);
  // drawn, not painted
  g.traverse((o) => {
    if (!o.isMesh || !o.material?.map) return;
    const drawn = drawnSkin(o.material.map, MATES[id].palette);
    disposers.push(drawn);
    o.material = drawn;
  });
  ship.add(g);
  // sat on the seat: the hips just above the cushion
  ship.updateMatrixWorld(true);
  const bone = (n) => g.getObjectByName(n) ?? null;
  const B = Object.fromEntries(['Hips', 'Spine01', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'].map((n) => [n, bone(n)]));
  if (B.Hips) {
    const at = B.Hips.getWorldPosition(new THREE.Vector3());
    ship.worldToLocal(at);
    g.position.add(SEAT.clone().sub(at));
  } else g.position.set(0.4, 0.35, 0.4);

  // the arms: each with its thigh, and the way its elbow goes (out, a little
  // down and back), in the ship
  const sides = [
    { arm: B.LeftArm, fore: B.LeftForeArm, hand: B.LeftHand, hip: B.LeftUpLeg, knee: B.LeftLeg, pole: new THREE.Vector3(-1, -0.3, 0.6) },
    { arm: B.RightArm, fore: B.RightForeArm, hand: B.RightHand, hip: B.RightUpLeg, knee: B.RightLeg, pole: new THREE.Vector3(1, -0.3, 0.6) },
  ];
  const hip = new THREE.Vector3();
  const target = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const up = new THREE.Vector3();
  return {
    group: g,
    update(t, { launching = false, lt = 0 } = {}) {
      who.update?.(t, 0, 0);
      who.mixer?.update(0);
      const panic = launching ? smooth((lt - 250) / 400) : 0;
      const glance = launching ? 0 : smooth(Math.sin(t * 0.55 + 1) * 2 - 0.4);
      B.Spine01?.rotateX(-0.42 + 0.12 * panic);
      B.Head?.rotateY(0.6 * glance);
      B.Head?.rotateX(0.18 - 0.35 * panic + Math.sin(t * 9) * 0.03 * glance);
      g.updateMatrixWorld(true);
      // (a hand’s length above the thigh, two thirds of the way to the knee)
      up.set(0, 1, 0).transformDirection(ship.matrixWorld);
      const size = g.scale.x * who.height;
      for (const s of sides) {
        if (!s.arm || !s.hip || !s.knee) continue;
        s.hip.getWorldPosition(hip);
        s.knee.getWorldPosition(target);
        target.lerp(hip, 0.38).addScaledVector(up, size * 0.045);
        pole.copy(s.pole).transformDirection(ship.matrixWorld);
        reach(s.arm, s.fore, s.hand, target, pole, 1 - panic);
      }
      // the arms up as you go
      for (const [s, sx] of [
        [B.LeftArm, -1],
        [B.RightArm, 1],
      ]) {
        if (!s || !panic) continue;
        s.rotateX(-1.6 * panic);
        s.rotateZ(sx * 0.4 * panic);
      }
    },
  };
}
