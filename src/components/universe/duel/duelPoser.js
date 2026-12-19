// A Seven Forms fighter's pose, a frame at a time, on the game's own rig and
// its own clips (lib/three/sevenFormsAnim.js): no bone is posed here, every
// rotation is a recorded key. What plays is the fight's (./duelPose.js names
// the clip: a strike's at the fight's own clip time, a reaction, the dodge,
// the fall), except standing and moving, which are the game's walks blended
// on one phase at the ground's speed (lib/three/duelGait.js), and the guard,
// held on the upper body over legs that keep walking. Every change of what
// plays is inertialized (lib/three/inertialize.js): the body carries on from
// the pose it was in, and nothing pops.
//
//   UPPER: the bones the guard holds (spine to hands); LEGS: the rest but the hips
//   INTO: { strike, settle } the half-lives of a change into a strike and back to the feet (s)
//   createPoser(anim) → { pose(f, since, motion, dt, look) → pose, source() → { key, clip, t }, offset() }
//     f: a fighter of lib/combat/sevenFormsFight.js; since: seconds in its state; motion: { along, across };
//     look: ./duelRun.js's poseArgs' last, { dodge }
//     pose: { q: Float32Array(bones × 4), hip } the frame's pose, for the bones in anim.bones's order

import { sampleAnim } from '../../../lib/three/sevenFormsAnim';
import { HALF_LIFE, copyPose, createInertializer, createPose } from '../../../lib/three/inertialize';
import { GAIT_CLIPS, createGait, stepGait } from '../../../lib/three/duelGait';
import { IDLE_CLIP, poseOf } from './duelPose';

export const INTO = Object.freeze({ strike: HALF_LIFE, settle: 0.2 });
const GUARD_AT = 0.32; // s into the parry clip: the blade raised across the body
const IDLE_PACE = 0.5; // the stand at ease is the parry clip's settle, played at half its pace (the game's)

export function bonesOf(anim) {
  const at = (name) => anim.bones.indexOf(name);
  const upper = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'].map(at).filter((i) => i >= 0);
  const legs = anim.bones.map((_, i) => i).filter((i) => i !== at('Hips') && !upper.includes(i));
  return { upper, legs };
}

// b into a by weight w (normalised lerp, the shorter way round), bone by bone
function mixInto(a, b, w, only = null) {
  const n = a.q.length / 4;
  const list = only ?? Array.from({ length: n }, (_, i) => i);
  for (const i of list) {
    const k = i * 4;
    const s = a.q[k] * b.q[k] + a.q[k + 1] * b.q[k + 1] + a.q[k + 2] * b.q[k + 2] + a.q[k + 3] * b.q[k + 3] < 0 ? -1 : 1;
    let l = 0;
    for (let c = 0; c < 4; c++) {
      a.q[k + c] += (s * b.q[k + c] - a.q[k + c]) * w;
      l += a.q[k + c] * a.q[k + c];
    }
    l = 1 / (Math.sqrt(l) || 1);
    for (let c = 0; c < 4; c++) a.q[k + c] *= l;
  }
  if (!only) for (let d = 0; d < 3; d++) a.hip[d] += (b.hip[d] - a.hip[d]) * w;
  return a;
}

export function createPoser(anim) {
  const nb = anim.bones.length;
  const clip = (name) => anim.clips[name] ?? anim.clips[IDLE_CLIP];
  const durOf = (name) => clip(name).dur;
  const { upper } = bonesOf(anim);
  const gait = createGait();
  const inert = createInertializer(nb);
  const target = createPose(nb);
  const tmp = createPose(nb);
  const out = createPose(nb);
  const prev = createPose(nb);
  const prev2 = createPose(nb);
  let posed = 0; // frames shown, up to two: the change's momentum needs the two before it
  let lastDt = 0;
  let key = null;
  let source = { key: null, clip: IDLE_CLIP, t: 0 };

  // the feet: the stand at ease and the walks, by the gait's weights, on its one phase
  function feet(into) {
    const idle = clip(GAIT_CLIPS.idle);
    sampleAnim(anim, idle, (gait.idleT * IDLE_PACE) % idle.dur, into);
    let sum = gait.w.idle;
    for (const name of ['fwd', 'back', 'left', 'right', 'run']) {
      const w = gait.w[name];
      if (w < 0.004) continue;
      const c = clip(GAIT_CLIPS[name]);
      sampleAnim(anim, c, gait.phase * c.dur, tmp);
      sum += w;
      mixInto(into, tmp, w / sum);
    }
    return into;
  }

  return {
    pose(f, since, motion = { along: 0, across: 0 }, dt = 0, look = {}) {
      stepGait(gait, motion.along, motion.across, dt, durOf);
      const want = poseOf(f, since, motion, look);
      const loco = want.loop || f.state === 'block';
      const nextKey = f.state === 'block' ? 'guard' : loco ? 'feet' : f.state === 'attack' ? `strike:${f.act?.id}` : want.clip;
      if (loco) {
        feet(target);
        if (f.state === 'block') {
          // the guard raised over the walking legs: the parry clip's raised blade on the upper body
          sampleAnim(anim, clip(IDLE_CLIP), GUARD_AT, tmp);
          mixInto(target, tmp, 1, upper);
        }
        source = { key: nextKey, clip: f.state === 'block' ? 'guard' : 'feet', t: gait.phase };
      } else {
        const c = clip(want.clip);
        sampleAnim(anim, c, Math.min(Math.max(want.t, 0), c.dur), target);
        source = { key: nextKey, clip: want.clip, t: want.t };
      }
      if (nextKey !== key) {
        const into = nextKey.startsWith('strike:') ? INTO.strike : INTO.settle;
        if (posed) inert.transition(prev, posed > 1 ? prev2 : null, target, null, lastDt, into);
        key = nextKey;
      }
      inert.apply(target, out, dt);
      if (dt > 1e-5 || !posed) {
        copyPose(prev, prev2);
        copyPose(out, prev);
        lastDt = dt;
        posed = Math.min(posed + 1, 2);
      }
      return out;
    },
    source: () => source,
    offset: () => inert.offset(),
  };
}
