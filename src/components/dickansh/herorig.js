// What the hero's body does on top of the clips (./herofigure.js plays them):
// his sherwani's skirt on springs. scripts/hero-rig.mjs gave him a ring of
// cloth bones under the hips (Skirt_F round to Skirt_FR) and skinned the coat
// from the hips to its hem to them, as the 2017 game's people carry cloth
// bones for what hangs off them. Each frame, once the clips and the look have
// posed him, each of the ring's bones is swung out on a spring toward where
// the coat would be: pushed out by a thigh swinging its way, hung toward the
// ground when he leans, flung out when he spins, and left behind a moment
// when he sets off or stops. A spring overshoots and rings back, so the hem
// swishes after a step and flares in a dance.
//
// createHeroRig(model) → { bones, update(dt) } (none: a model without the
//   ring, whose update does nothing)
// swingIn(dir, down, out) → the angle `dir` makes out from `down` toward
//   `out` (pure: radians, + outward)
// skirtTarget({ thighs, rests, down, rest, out, spin, push }) → where a
//   bone of the ring swings to (pure)
// turnRate(from, to, dt) → rad/s, + to his left, the short way round (pure)

import * as THREE from 'three';
import { springStep } from '../../lib/spring';

const K = 150; // the coat's spring: stiff enough to follow a stride,
const C = 13; // loose enough to swing past it and back
const FOLLOW = 0.92; // how far out a thigh pushes the coat it swings into
const HANG = 0.55; // how far toward the ground the coat hangs when he leans
const FLARE = 0.045; // radians a (rad/s)² of spin
const LAG = 0.025; // radians a m/s² he sets off or stops at
const RANGE = [-0.12, 1.05];

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const hipAt = new THREE.Vector3();
const kneeAt = new THREE.Vector3();

export function swingIn(dir, down, out) {
  return Math.atan2(dir.dot(out), dir.dot(down));
}

export function skirtTarget({ thighs, rests, down, rest, out, spin = 0, push = 0 }) {
  let pushed = 0;
  thighs.forEach((d, i) => {
    pushed = Math.max(pushed, swingIn(d, rest, out) - swingIn(rests[i], rest, out));
  });
  const hang = swingIn(down, rest, out); // (the ground's way, in his frame, against the coat's)
  const flare = Math.min(0.5, FLARE * spin * spin);
  const lag = Math.max(-0.15, Math.min(0.3, -LAG * push));
  return Math.max(RANGE[0], Math.min(RANGE[1], FOLLOW * Math.max(0, pushed) + HANG * hang + flare + lag));
}

export function turnRate(from, to, dt) {
  if (!(dt > 0) || !Number.isFinite(from) || !Number.isFinite(to)) return 0;
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return d / dt;
}

export function createHeroRig(model) {
  const ring = [];
  model.traverse((o) => o.isBone && o.userData?.skirt && ring.push(o));
  const hips = model.getObjectByName('Hips');
  const legs = [
    ['LeftUpLeg', 'LeftLeg'],
    ['RightUpLeg', 'RightLeg'],
  ].map(([a, b]) => [model.getObjectByName(a), model.getObjectByName(b)]);
  if (!ring.length || !hips || legs.some(([a, b]) => !a || !b)) return { bones: 0, update() {} };

  const q = new THREE.Quaternion();
  const toHips = new THREE.Quaternion();
  // a direction in the world, in the hips' frame
  const local = (out, dir) => out.copy(dir).applyQuaternion(toHips);
  const thighOf = ([a, b], out) => out.subVectors(b.getWorldPosition(kneeAt), a.getWorldPosition(hipAt)).normalize();
  const DOWN = new THREE.Vector3(0, -1, 0);

  // as he was made: his thighs and the ground, in the hips' frame
  model.updateMatrixWorld(true);
  toHips.copy(hips.getWorldQuaternion(q)).invert();
  const rest = local(new THREE.Vector3(), DOWN);
  const rests = legs.map((l) => local(new THREE.Vector3(), thighOf(l, new THREE.Vector3())));
  const bones = ring.map((bone) => ({
    bone,
    out: new THREE.Vector3().fromArray(bone.userData.skirt.out),
    axis: new THREE.Vector3().fromArray(bone.userData.skirt.axis).normalize(),
    x: 0,
    v: 0,
  }));

  const thighs = [new THREE.Vector3(), new THREE.Vector3()];
  const down = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const was = { at: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: NaN, spin: 0, acc: new THREE.Vector3() };
  const at = new THREE.Vector3();
  const vel = new THREE.Vector3();

  return {
    bones: bones.length,
    // after the animator's `after`: the clips' pose and the look are in
    update(dt) {
      if (!(dt > 0)) return;
      dt = Math.min(dt, 0.1);
      model.updateMatrixWorld(true);
      toHips.copy(hips.getWorldQuaternion(q)).invert();
      legs.forEach((l, i) => local(thighs[i], thighOf(l, v)));
      local(down, DOWN);
      // how fast the hips spin and set off, eased so a frame's jitter doesn't flap the coat
      hips.getWorldPosition(at);
      fwd.set(0, 0, 1).applyQuaternion(q);
      const yaw = Math.atan2(fwd.x, fwd.z);
      const spin = turnRate(was.yaw, yaw, dt);
      was.spin += (spin - was.spin) * Math.min(1, dt * 8);
      was.yaw = yaw;
      vel.copy(at).sub(was.at).divideScalar(dt);
      if (was.at.lengthSq() === 0) vel.set(0, 0, 0);
      w.copy(vel).sub(was.vel).divideScalar(dt);
      was.acc.lerp(w, Math.min(1, dt * 6));
      was.at.copy(at);
      was.vel.copy(vel);
      local(w, was.acc);
      // each bone of the ring on its spring, in steps of a sixtieth at most
      const steps = Math.ceil(dt * 60);
      for (const b of bones) {
        const target = skirtTarget({ thighs, rests, down, rest, out: b.out, spin: was.spin, push: w.dot(b.out) });
        for (let s = 0; s < steps; s++) [b.x, b.v] = springStep(b.x, b.v, target, K, C, dt / steps);
        b.bone.quaternion.setFromAxisAngle(b.axis, b.x);
      }
    },
  };
}
