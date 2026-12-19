// A Seven Forms fighter in a scene: the game's own figure (public/models/
// seven-forms/: Vader, or the duelist), on its own rig, posed a frame at a
// time by ./duelPoser.js from the fight's state, stood where the fight has
// it and turned the way it faces. Its rig is the clips' own, so every key
// lands on the bone it was recorded on: nothing is moved across rigs.
//
//   FIGURES: { vader, duelist } each one's model and clips
//   loadFighter(kind, { base }) → Promise<fighter | null>   null: a file would not come
//     fighter: { kind, root, anim, bones, height, rig, pose(f, since, motion, dt, look), grip(out), source(), offset(), dispose() }
//     rig: { bones: bare name → Bone, hands: { right, left } (lib/three/saberGrip.js), height } for ./duelGuard.js
//     its facing follows the rules' on a spring (TURN_HALF_LIFE): never snapped round in a frame
//   turnToward(yaw, spin, target, dt, halfLife) → [yaw, spin] a frame of that spring, pure
//   applyPose(bones, pose, hips) sets each bone's rotation and the hips' height (the game's applyPose)
//   fighter.grip(out, leftClose?) → out { at, dir, palm }: right hand closed on the hilt, left hand closed by
//     its two-handed grip weight (0.28 relaxed … 1 closed on lower barrel), after pose()
//   fighter.offGrip(out) → out { at, dir, palm }: left hand closed on an off-hand hilt for dual-wield stance

import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { readAnim } from '../../../lib/three/sevenFormsAnim';
import { handOf, poseHand, gripWorld } from '../../../lib/three/saberGrip';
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
  vader: Object.freeze({ model: 'models/seven-forms/vader.glb', clips: 'models/seven-forms/vader.anim' }),
  duelist: Object.freeze({ model: 'models/seven-forms/duelist.glb', clips: 'models/seven-forms/duelist.anim' }),
});

const bare = (name) => name.replace(/^mixamorig:?/, '');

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
  let yaw = null;
  let spin = 0;
  const box = new T.Box3().setFromObject(figure);
  const height = box.max.y - box.min.y;
  return {
    kind, root, anim, bones, height,
    rig: { bones: named, hands, height },
    pose(f, since, motion, dt, look) {
      applyPose(bones, poser.pose(f, since, motion, dt, look), hips);
      root.position.set(f.pos[0], 0, f.pos[1]);
      // (the facing drawn: a spring on the angle, the short way round)
      if (yaw === null) yaw = f.yaw;
      else [yaw, spin] = turnToward(yaw, spin, f.yaw, dt);
      root.rotation.y = yaw;
    },
    grip(out, leftClose = 0.35) {
      poseHand(hands.right, 1);
      poseHand(hands.left, Math.min(1, Math.max(0.25, leftClose)));
      root.updateMatrixWorld(true);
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
