// A fighter's guard, drawn: where its blade is held between blows and how
// it meets the blade coming at it. Ported from the owner's own duel game
// (its guardTarget and armIK).
//
// At rest (the rules' idle or block) the sword arm is reached by two-bone IK
// (lib/three/ik.js) to the form's own guard: the hilt at a place before the
// body and the blade along a way, both in the fighter's frame (GUARDS, from
// the game), swaying a centimetre. When the other's blow is coming (within
// THREAT.soon s of its live edge, and this one is blocking, or it is all but
// there), the guard turns to meet it: the point of the incoming blade that
// passes nearest the body (between THREAT.low and THREAT.high of its
// height) is found, and this blade is laid across it, square to it and
// to the line from the body, the hand on the near side and within the
// arm's reach. So a parry or a block is drawn with the blades touching.
//
// The hand is turned as well as moved, so the hilt lies in it the way the
// grip has it (lib/three/saberGrip.js): its frame mapped to the blade's way
// and the line out from the shoulder. In a two-handed form the off hand
// takes the hilt below the sword hand (OFF_HAND m down it) when it can
// reach; in a one-handed form it goes to the form's own off pose at rest.
//
//   GUARDS: form name → { hilt: [right, up (of height), forward], dir, two, off? }   (the game's, × height/1.86)
//   THREAT: { soon, near, low, high, out }
//   guardPoint(form, frame, t, index, out) → { at, dir }   pure: the form's guard in the world
//     frame: { pos: [x, z], yaw, height }
//   meetPoint(blade, frame, shoulder, armLen, out, near) → { at, dir }   pure: a hold that lays this blade across `blade`
//     blade: { a, b } (Vector3) the incoming blade; shoulder: the sword arm's shoulder (Vector3); near: the
//     way the blade was held (kept unless the other way round is HOLD m nearer the shoulder)
//   createGuard(rig) → guard   rig: { bones: name → Bone, hands: { right, left } } (lib/three/saberGrip.js's)
//     guard.step(dt, t, { frame, state, form, me, foe, foeBlade, foeGuarding, grip }) → { right, left } the weights it laid on
//       state: the rules' (idle, block, attack, hit, stagger, dodging, dead); me, foe: the rules' views of
//       the two; foeBlade: the other's blade { a, b, on }; foeGuarding: the other's guard.threat;
//       grip: () → { at, dir } where the hilt is
//     guard.threat: how far its guard has turned to meet a blow

import * as T from 'three';
import { reach, setWorldQuaternion } from '../../../lib/three/ik';
import { GRIP } from '../../../lib/three/saberGrip';
import { BLADE } from '../../../lib/three/saberBlade';

export const GUARDS = Object.freeze({
  'Shii-Cho': { hilt: [0.07, 0.63, 0.27], dir: [-0.15, 0.85, 0.5], two: true },
  Makashi: { hilt: [0.2, 0.5, 0.44], dir: [-0.1, 0.42, 0.9], two: false, off: [-0.3, 0.5, -0.2] },
  Soresu: { hilt: [0.26, 0.86, -0.06], dir: [-0.3, -0.02, 1], two: false, off: [-0.14, 0.7, 0.5] },
  Ataru: { hilt: [0.15, 0.8, 0.15], dir: [0.1, 0.95, -0.22], two: true },
  'Djem So': { hilt: [0.04, 0.64, 0.26], dir: [-0.04, 0.96, 0.26], two: true },
  Niman: { hilt: [0.17, 0.61, 0.24], dir: [-0.55, 0.75, 0.35], two: true },
  Juyo: { hilt: [0.3, 0.84, 0], dir: [-0.62, 0.22, 0.75], two: false, off: [-0.22, 0.52, 0.3] },
});
export const THREAT = Object.freeze({ soon: 0.3, near: 0.12, low: 0.32, high: 0.94, out: 0.95 });
const OFF_HAND = 0.082;
const HOLD = 0.2; // m: how much nearer the shoulder the other way round must be before the guard turns its blade over
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// x to the right, y up, z forward, in the fighter's frame (forward (sin yaw, cos yaw); right (−cos yaw, sin yaw))
function local(yaw, x, y, z, out) {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return out.set(-x * c + z * s, y, x * s + z * c);
}

export function guardPoint(form, { pos, yaw, height }, t = 0, index = 0, out = { at: new T.Vector3(), dir: new T.Vector3() }) {
  const g = GUARDS[form] ?? GUARDS['Djem So'];
  const s = height / 1.86;
  local(yaw, g.hilt[0] * s, 0, g.hilt[2] * s, out.at);
  out.at.x += pos[0];
  out.at.z += pos[1];
  out.at.y = g.hilt[1] * height + Math.sin(t * 1.3 + index) * 0.012;
  local(yaw, g.dir[0], g.dir[1], g.dir[2], out.dir).normalize();
  // (a sway across too, out of step)
  out.at.x += Math.sin(t * 0.9 + index * 3) * 0.01;
  return out;
}

const _lo = new T.Vector3();
const _hi = new T.Vector3();
const _g = new T.Vector3();
const _x = new T.Vector3();
const _p = new T.Vector3();
const _bd = new T.Vector3();
const _n = new T.Vector3();
const _h0 = new T.Vector3();
const _h1 = new T.Vector3();
const _r = new T.Vector3();

// the nearest points of two segments: { s, t } along each
function nearest(a0, a1, b0, b1) {
  const d1 = _h0.subVectors(a1, a0);
  const d2 = _h1.subVectors(b1, b0);
  const r = _r.subVectors(a0, b0);
  const aa = d1.dot(d1);
  const ee = d2.dot(d2);
  const f = d2.dot(r);
  if (aa < 1e-9) return { s: 0, t: ee < 1e-9 ? 0 : clamp(f / ee, 0, 1) };
  const c = d1.dot(r);
  if (ee < 1e-9) return { s: clamp(-c / aa, 0, 1), t: 0 };
  const b = d1.dot(d2);
  const den = aa * ee - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * ee) / den, 0, 1) : 0;
  let t = (b * s + f) / ee;
  if (t < 0) {
    t = 0;
    s = clamp(-c / aa, 0, 1);
  } else if (t > 1) {
    t = 1;
    s = clamp((b - c) / aa, 0, 1);
  }
  return { s, t };
}

export function meetPoint(blade, { pos, yaw, height }, shoulder, armLen, out = { at: new T.Vector3(), dir: new T.Vector3() }, near = null) {
  const s = height / 1.86;
  _lo.set(pos[0], THREAT.low * height, pos[1]);
  _hi.set(pos[0], THREAT.high * height, pos[1]);
  const { s: along, t: up } = nearest(blade.a, blade.b, _lo, _hi);
  // the point of the incoming blade to meet (not its very base nor its tip), and the body's point nearest it
  _g.lerpVectors(blade.a, blade.b, clamp(along, 0.3, 0.92));
  _x.lerpVectors(_lo, _hi, up);
  _x.y = clamp(_g.y, THREAT.low * height, 1.04 * height);
  _p.subVectors(_g, _x);
  const span = _p.length();
  _p.multiplyScalar(1 / Math.max(span, 1e-4));
  // where the blades cross: toward it, at most THREAT.out of a height out (the game's 0.5: the rules here
  // land blows from farther, so the guard goes out to meet them; past the arm's reach the blade is turned
  // to pass through the crossing all the same, below)
  const cross = _x.addScaledVector(_p, Math.min(span, THREAT.out * s));
  _bd.subVectors(blade.b, blade.a).normalize();
  // this blade square to the incoming one and to the line out to it
  _n.crossVectors(_bd, _p);
  if (_n.lengthSq() < 0.04) {
    local(yaw, -1, 0, 0, _n);
    _n.multiplyScalar(-0.6).addScaledVector(new T.Vector3(0, 1, 0), 0.8);
  }
  _n.normalize();
  // the hand, back along this blade from the crossing (the grip's offset and 0.4 m of blade), the end nearer the shoulder
  const back = BLADE.gripOffset + 0.4;
  out.at.copy(cross).addScaledVector(_n, -back);
  const flip = _h0.copy(cross).addScaledVector(_n, back);
  // (the way it held last frame is kept unless the other is clearly better: a hand never flips round in a frame)
  const keep = near ? Math.sign(_n.dot(near)) * HOLD : 0;
  if (flip.distanceTo(shoulder) - 0.18 * -_n.y + keep < out.at.distanceTo(shoulder) - 0.18 * _n.y - keep) {
    _n.negate();
    out.at.copy(flip);
  }
  // within the arm's reach
  const d = out.at.distanceTo(shoulder);
  const most = armLen * 0.9;
  if (d > most) {
    out.at.sub(shoulder).multiplyScalar(most / d).add(shoulder);
    _n.subVectors(cross, out.at).normalize();
  }
  out.dir.copy(_n);
  return out;
}

const _sh = new T.Vector3();
const _m = new T.Vector3();
const _w = new T.Vector3();
const _tq = new T.Vector3();
const _b = new T.Vector3();
const _mh = new T.Matrix4();
const _mw = new T.Matrix4();
const _q = new T.Quaternion();
const _pole = new T.Vector3();

export function createGuard({ bones, hands, height }) {
  const side = (name) => ({ upper: bones[`${name}Arm`], fore: bones[`${name}ForeArm`], hand: bones[`${name}Hand`], grip: hands[name.toLowerCase()] });
  const arms = { Right: side('Right'), Left: side('Left') };
  const chestBone = bones.Spine2 ?? bones.Spine1 ?? null;
  const _chest = new T.Vector3();
  const _fwd = new T.Vector3();
  const armLen = (arm) => {
    if (!arm.upper || !arm.fore || !arm.hand) return 0.6;
    const a = arm.upper.getWorldPosition(new T.Vector3());
    const b = arm.fore.getWorldPosition(new T.Vector3());
    return a.distanceTo(b) + b.distanceTo(arm.hand.getWorldPosition(new T.Vector3()));
  };
  const reachOf = { Right: armLen(arms.Right), Left: armLen(arms.Left) };
  const goal = { at: new T.Vector3(), dir: new T.Vector3() };
  const meet = { at: new T.Vector3(), dir: new T.Vector3() };
  const held = { at: new T.Vector3(), dir: new T.Vector3() };
  const offAt = new T.Vector3();
  const offWay = new T.Vector3();
  let offDir = null;
  const saved = [new T.Quaternion(), new T.Quaternion(), new T.Quaternion()];
  let wR = 0;
  let wL = 0;
  let threat = 0;
  let wS = 0;
  const aim = { at: new T.Vector3(), dir: new T.Vector3() };
  const kickVec = new T.Vector3();
  const kickVel = new T.Vector3();
  let started = false;

  // the arm reached to put the grip's middle at `at`, the blade (or null: the hand left as the arm has it) along `dir`
  function armTo(name, at, dir, w, yaw) {
    const arm = arms[name];
    if (!arm.upper || !arm.fore || !arm.hand || !arm.grip || w <= 0.001) return;
    saved[0].copy(arm.upper.quaternion);
    saved[1].copy(arm.fore.quaternion);
    saved[2].copy(arm.hand.quaternion);
    arm.upper.getWorldPosition(_sh);
    _m.copy(at);
    let turned = false;
    if (dir) {
      const h = arm.grip;
      const c = T.MathUtils.degToRad(GRIP.cant);
      _tq.copy(h.k).multiplyScalar(Math.cos(c)).addScaledVector(h.f, Math.sin(c)).normalize();
      _b.copy(h.f).multiplyScalar(Math.cos(c)).addScaledVector(h.k, -Math.sin(c)).normalize();
      _w.subVectors(at, _sh);
      _w.addScaledVector(dir, -_w.dot(dir));
      if (_w.lengthSq() < 1e-6) local(yaw, 0, 0, 1, _w);
      _w.normalize();
      _mh.makeBasis(_tq, _b, _p.crossVectors(_tq, _b));
      _mw.makeBasis(dir, _w, _n.crossVectors(dir, _w));
      _q.setFromRotationMatrix(_mw.multiply(_mh.transpose()));
      // the wrist where the grip's middle comes to `at`
      _m.sub(_p.copy(h.f).multiplyScalar(GRIP.along * h.L).addScaledVector(h.n, GRIP.depth * h.L).applyQuaternion(_q));
      turned = true;
    }
    const sgn = name === 'Right' ? 1 : -1;
    local(yaw, 0.55 * sgn, -0.75, -0.35, _pole);
    reach(arm.upper, arm.fore, arm.hand, _m, _pole, 1);
    if (turned) setWorldQuaternion(arm.hand, _q, 1);
    if (w < 0.999) {
      arm.upper.quaternion.copy(saved[0].slerp(arm.upper.quaternion, w));
      arm.fore.quaternion.copy(saved[1].slerp(arm.fore.quaternion, w));
      arm.hand.quaternion.copy(saved[2].slerp(arm.hand.quaternion, w));
    }
    arm.upper.updateWorldMatrix(false, true);
  }

  return {
    armLen: reachOf,
    // how far this one's guard has turned to meet a blow (0…1): the other's swing is bent into it
    get threat() { return threat; },
    // damped spring angular recoil so a parried blade bounces visibly off the defender's blade
    deflectKick(dirVec = null, strength = 1) {
      const k = Math.max(0.2, Math.min(2.0, strength)) * 5.2;
      if (dirVec) {
        kickVel.x += (dirVec.x ?? dirVec[0] ?? 0) * k;
        kickVel.y += (dirVec.y ?? dirVec[1] ?? 0.35) * k * 0.6;
        kickVel.z += (dirVec.z ?? dirVec[2] ?? 0) * k;
      } else {
        kickVel.x += k;
        kickVel.y += k * 0.45;
      }
    },
    step(dt, t, { frame, state, form, me, foe, foeBlade, foeGuarding = 0, grip, index = 0, dual = false, bind = null }) {
      // advance damped recoil spring (critical damping ~14 rad/s)
      if (dt > 0) {
        kickVel.addScaledVector(kickVec, -196 * dt);
        kickVel.multiplyScalar(Math.exp(-16 * dt));
        kickVec.addScaledVector(kickVel, dt);
        if (kickVec.lengthSq() > 0.64) kickVec.setLength(0.8);
      }
      // Saber Lock / Blade Bind IK: cross both blades at the shared contact point with isometric struggle tremor
      if (bind?.active) {
        const s = frame.height / 1.86;
        const press = Number(bind.pressure ?? 0) * (index === bind.a ? 1 : -1);
        const tremor = Math.sin(t * 71 + index * 3.1) * 0.012 + Math.cos(t * 97 + index) * 0.008;
        const crossAt = goal.at;
        local(frame.yaw, (index === bind.a ? 0.08 : -0.08) * s + tremor, 0, (0.42 - press * 0.07) * s, crossAt);
        crossAt.x += frame.pos[0];
        crossAt.z += frame.pos[1];
        crossAt.y = 0.72 * frame.height + Math.sin(t * 43 + index) * 0.014;
        const sideSign = index === bind.a ? 1 : -1;
        local(frame.yaw, sideSign * 0.56 + tremor * 4, 0.78, 0.28 + press * 0.14, goal.dir).normalize();
        armTo('Right', crossAt, goal.dir, 1, frame.yaw);
        if (!dual && arms.Left.upper) {
          offAt.copy(crossAt).addScaledVector(goal.dir, -OFF_HAND);
          armTo('Left', offAt, goal.dir, 1, frame.yaw);
        }
        return { right: 1, left: dual ? 0 : 1, height };
      }
      const g = GUARDS[form] ?? GUARDS['Djem So'];
      const resting = state === 'idle' || state === 'block';
      wR += ((resting ? 1 : 0) - wR) * ease(resting ? 7 : 16, dt);
      guardPoint(form, frame, t, index, goal);
      // keep the held hilt cleanly clear of a leaning-forward chest/cape/tunic during crouch-walks & stances
      if (chestBone) {
        chestBone.updateWorldMatrix(true, false);
        chestBone.getWorldPosition(_chest);
        local(frame.yaw, 0, 0, 1, _fwd);
        const ahead = (goal.at.x - _chest.x) * _fwd.x + (goal.at.z - _chest.z) * _fwd.z;
        const minClear = 0.3 * (frame.height / 1.86);
        if (ahead < minClear) goal.at.addScaledVector(_fwd, minClear - ahead);
      }
      // the blow coming: met
      const coming = foe?.attacking && foe.timeToHit < THREAT.soon && foe.edgeT < foe.liveEnd + 0.05 && foeBlade?.on && (state === 'block' || foe.timeToHit < THREAT.near);
      threat += ((coming ? 1 : 0) - threat) * ease(coming ? 22 : 7, dt);
      if (threat > 0.01 && foeBlade && arms.Right.upper) {
        arms.Right.upper.getWorldPosition(_sh);
        meetPoint(foeBlade, frame, _sh, reachOf.Right, meet, started ? held.dir : null);
        goal.at.lerp(meet.at, threat);
        goal.dir.lerp(meet.dir, threat).normalize();
      }
      if (!started) {
        held.at.copy(goal.at);
        held.dir.copy(goal.dir);
        started = true;
      }
      const k = ease(threat > 0.3 ? 24 : 9, dt);
      held.at.lerp(goal.at, k);
      held.dir.lerp(goal.dir, k).normalize();
      if (kickVec.lengthSq() > 1e-4) {
        held.dir.add(kickVec).normalize();
      }
      // (a blow being met is held whatever the state: the arm is up in time)
      const right = Math.max(wR, threat, kickVec.length() > 0.04 ? 0.85 : 0);
      if (right > 0.003) armTo('Right', held.at, held.dir, right, frame.yaw);
      // a blow met: the swing bent into the guarding blade over its live edge, held there a moment (the clash)
      const meeting = state === 'attack' && me && foeBlade?.on && foeGuarding > 0.3 && me.timeToHit < THREAT.soon && me.edgeT < me.liveEnd + 0.1;
      wS += ((meeting ? 1 : 0) - wS) * ease(meeting ? 22 : 8, dt);
      if (wS > 0.003) {
        const hilt = grip();
        if (hilt) {
          // toward the point of the guarding blade nearest this one, not its very ends
          _lo.copy(hilt.at).addScaledVector(hilt.dir, BLADE.gripOffset);
          _hi.copy(_lo).addScaledVector(hilt.dir, BLADE.length);
          const { t: along } = nearest(_lo, _hi, foeBlade.a, foeBlade.b);
          _g.lerpVectors(foeBlade.a, foeBlade.b, clamp(along, 0.25, 0.85));
          aim.at.copy(hilt.at);
          aim.dir.subVectors(_g, hilt.at).normalize().lerp(hilt.dir, 1 - wS).normalize();
          armTo('Right', aim.at, aim.dir, 1, frame.yaw);
        }
      }
      // the off hand: on the hilt in a two-handed form (unless dual-wielding), at the off pose at rest in a one-handed one
      const free = state === 'dead' || state === 'hit' || state === 'stagger' || state === 'dodging';
      let left = 0;
      if (!free && g.two && !dual) {
        const hilt = grip();
        if (hilt) {
          offAt.copy(hilt.at).addScaledVector(hilt.dir, -OFF_HAND);
          offDir = offWay.copy(hilt.dir);
          if (arms.Left.upper) left = arms.Left.upper.getWorldPosition(_sh).distanceTo(offAt) < reachOf.Left * (wL > 0.5 ? 1.16 : 1.06) ? 1 : 0;
          if (left || wL > 0.01) {
            wL += (left - wL) * ease(left > wL ? 9 : 14, dt);
            armTo('Left', offAt, hilt.dir, wL, frame.yaw);
          }
          return { right, left: wL, height };
        }
      }
      if (!free && g.off && resting) {
        const s = frame.height / 1.86;
        local(frame.yaw, g.off[0] * s, 0, g.off[2] * s, offAt);
        offAt.x += frame.pos[0];
        offAt.z += frame.pos[1];
        offAt.y = g.off[1] * frame.height;
        offDir = null;
        left = wR;
      }
      // (let go with the turn it had: a hand let off the hilt eases back, never snaps to the clip's)
      wL += (left - wL) * ease(left > wL ? 9 : 14, dt);
      if (wL > 0.01) armTo('Left', offAt, offDir, wL, frame.yaw);
      return { right, left: wL, height };
    },
  };
}
