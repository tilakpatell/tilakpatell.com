// A Seven Forms fighter in a scene: the game's own figure (public/models/
// seven-forms/: Vader, or the duelist), on its own rig, posed a frame at a
// time by ./duelPoser.js from the fight's state, stood where the fight has
// it and turned the way it faces. Its rig is the clips' own, so every key
// lands on the bone it was recorded on: nothing is moved across rigs.
//
//   FIGURES: { vader, duelist } each one's model, clips and hilt (lib/three/saberHilt.js's HILTS)
//   loadFighter(kind, { base }) → Promise<fighter | null>   null: a file would not come
//     fighter: { kind, root, anim, bones, height, rig, hiltUrl, baked, pose(f, since, motion, dt, look), grip(out),
//       source(), offset(), dispose() }
//     hiltUrl: the figure's hilt file, for lib/three/saberBlade.js's createSaberBlade({ hiltUrl })
//     baked: handPlan's answer for this figure and its pack (what the runtime adds to the hands)
//     rig: { bones: bare name → Bone, hands: { right, left } (lib/three/saberGrip.js), height } for ./duelGuard.js
//     its facing follows the rules' on a spring (TURN_HALF_LIFE): never snapped round in a frame
//   turnToward(yaw, spin, target, dt, halfLife) → [yaw, spin] a frame of that spring, pure
//   applyPose(bones, pose, hips) sets each bone's rotation and the hips' height (the game's applyPose)
//   fighter.grip(out, leftClose?) → out { at, dir, palm }: right hand closed on the hilt, left hand closed by
//     its two-handed grip weight (0.28 relaxed … 1 closed on lower barrel), after pose()
//   fighter.offGrip(out) → out { at, dir, palm }: left hand closed on an off-hand hilt for dual-wield stance
//
// A figure made by scripts/rig-hilt-grip.mjs carries its right hand already closed round a node `grip`
// at the hilt's middle (+y toward the blade, +z out of the palm toward the handle), and roll bones down
// each forearm (lib/three/forearmRoll.js); a pack made by scripts/saber-hands.mjs keys the left hand's
// fingers and the rolls with the rest. The runtime then reads the hilt off `grip` and adds only what
// the files do not hold: handPlan says which.
//   handPlan({ grip, bones, rolls }) → { right, left, rolls }   pure: close the right fist at run time
//     (no `grip`: the file's hand is open), curl the left (the pack keys none of its fingers), and the
//     roll bones to turn each frame (those the pack does not key)
//   bakedGrip(node, out) → out { at, dir, palm }   the hilt off a `grip` node, world

import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { readAnim } from '../../../lib/three/sevenFormsAnim';
import { handOf, poseHand, gripWorld } from '../../../lib/three/saberGrip';
import { rollForearms, rollsOf } from '../../../lib/three/forearmRoll';
import { HILTS } from '../../../lib/three/saberHilt';
import { createPoser } from './duelPoser';
import { follow } from './duelCamera';

// s: the half-life the drawn facing follows the rules' on. The rules turn a fighter at once (a step of
// half a turn in a frame, where the foe crosses behind); the body is turned over a few frames, as a
// person turns, never snapped.
export const TURN_HALF_LIFE = 0.07;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// one frame of the drawn facing toward the rules' (radians, rad/s): the short way round
export function turnToward(yaw, spin, target, dt, halfLife = TURN_HALF_LIFE) {
  if (!(dt > 0)) return [yaw, spin];
  const [x, v] = follow(0, spin, wrap(target - yaw), halfLife, dt);
  return [wrap(yaw + x), v];
}

export const FIGURES = Object.freeze({
  vader: Object.freeze({ model: 'models/seven-forms/vader.glb', clips: 'models/seven-forms/vader.anim', hilt: HILTS.vader }),
  duelist: Object.freeze({ model: 'models/seven-forms/duelist.glb', clips: 'models/seven-forms/duelist.anim', hilt: HILTS.duelist }),
});

const bare = (name) => name.replace(/^mixamorig:?/, '');
const LEFT_FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => `LeftHand${f}1`);

export function handPlan({ grip = false, bones = [], rolls = [] } = {}) {
  const keyed = new Set(bones);
  return {
    right: !grip,
    left: !LEFT_FINGERS.every((b) => keyed.has(b)),
    rolls: rolls.filter((r) => !keyed.has(bare(r.roll.name))),
  };
}

const _q = new T.Quaternion();
export function bakedGrip(node, out = { at: new T.Vector3(), dir: new T.Vector3(), palm: new T.Vector3() }) {
  node.getWorldPosition(out.at);
  node.getWorldQuaternion(_q);
  out.dir.set(0, 1, 0).applyQuaternion(_q);
  out.palm.set(0, 0, 1).applyQuaternion(_q);
  return out;
}

export function applyPose(bones, pose, hips) {
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    if (b) b.quaternion.set(pose.q[i * 4], pose.q[i * 4 + 1], pose.q[i * 4 + 2], pose.q[i * 4 + 3]);
  }
  // (in place: the fight moves the fighter, the clip only lifts and drops its hips)
  if (hips) hips.position.set(0, pose.hip[1], 0);
}

export async function loadFighter(kind, { base = import.meta.env.BASE_URL } = {}) {
  const files = FIGURES[kind];
  if (!files) return null;
  const [gltf, keys] = await Promise.all([
    loadGLTF(base + files.model),
    fetch(base + files.clips).then((r) => (r.ok ? r.arrayBuffer() : null), () => null),
  ]);
  if (!gltf?.scene || !keys) return null;
  const anim = readAnim(keys);
  const figure = clone(gltf.scene);
  const root = new T.Group();
  root.name = `duel-${kind}`;
  root.add(figure);
  const byName = new Map();
  const own = [];
  figure.traverse((o) => {
    if (o.isBone) byName.set(bare(o.name), o);
    if (!o.isMesh) return;
    // (a pose far from the bind pose leaves the bind's bounds: never culled by them)
    o.frustumCulled = false;
    o.castShadow = true;
    o.receiveShadow = true;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    own.push(...(Array.isArray(o.material) ? o.material : [o.material]));
  });
  const bones = anim.bones.map((n) => byName.get(n) ?? null);
  const hips = byName.get('Hips') ?? null;
  const poser = createPoser(anim);
  figure.updateMatrixWorld(true);
  // (the hands' frames read off the bind pose, before any clip turns them)
  const named = Object.fromEntries(byName);
  const hands = { right: handOf(named, 'Right'), left: handOf(named, 'Left') };
  const gripNode = figure.getObjectByName('grip') ?? null;
  const baked = handPlan({ grip: Boolean(gripNode), bones: anim.bones, rolls: rollsOf(figure) });
  let yaw = null;
  let spin = 0;
  const box = new T.Box3().setFromObject(figure);
  const height = box.max.y - box.min.y;
  return {
    kind, root, anim, bones, height,
    rig: { bones: named, hands, height },
    hiltUrl: files.hilt ? base + files.hilt : null,
    baked,
    pose(f, since, motion, dt, look) {
      applyPose(bones, poser.pose(f, since, motion, dt, look), hips);
      // (a hand's turn spread along its forearm, where the pack does not key the rolls itself)
      if (baked.rolls.length) rollForearms(baked.rolls);
      root.position.set(f.pos[0], 0, f.pos[1]);
      // (the facing drawn: a spring on the angle, the short way round)
      if (yaw === null) yaw = f.yaw;
      else [yaw, spin] = turnToward(yaw, spin, f.yaw, dt);
      root.rotation.y = yaw;
    },
    grip(out, leftClose = 0.35) {
      // (a hand the files have closed, or whose fingers the pack keys, is left as they hold it)
      if (baked.right) poseHand(hands.right, 1);
      if (baked.left) poseHand(hands.left, Math.min(1, Math.max(0.25, leftClose)));
      root.updateMatrixWorld(true);
      if (gripNode) return bakedGrip(gripNode, out);
      return hands.right ? gripWorld(hands.right, out) : null;
    },
    offGrip(out) {
      poseHand(hands.left, 1);
      root.updateMatrixWorld(true);
      return hands.left ? gripWorld(hands.left, out) : null;
    },
    source: () => poser.source(),
    offset: () => poser.offset(),
    dispose() {
      root.parent?.remove(root);
      own.forEach((m) => m.dispose());
    },
  };
}
