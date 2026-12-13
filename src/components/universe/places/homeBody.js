// How a home station’s visitor is rigged, baked and given its clips (the
// body; homeCast.js says who and where, homeMoves.js what each plays and
// when, homeFolk.js draws them). A figure on Meshy’s skeleton stands in the
// library’s idles and plays the library’s moves, each laid on its own rest
// (lib/three/clipLibrary.js’s retarget: its back, neck and head kept as they
// were modelled); a walk made with its rig is its own, its tracks those a
// body may take (homeMoves.js’s keepTrack). A figure on a skeleton of its
// own plays the clips in its file by name.
//
//   templateOf(spec, tier, load) → {
//     spec, scene, k (metres a unit), ground, rig ('meshy' | 'own' | 'still'), clips: { idle, idle2?, walk?, … },
//     stills (Map: the baked copies, by pose), up?, hipsY?, rest?, key?, lib?(name) → Promise<clip | null>,
//     wide? (wideOf) } | null
//   bakeParts(scene, clip) → [{ geometry, material }]   the figure stood in the clip’s first pose
//     (lib/three/bakePose.js), a part a material; a skinned mesh of many materials is one part each
//   wideOf(scene) → its waist’s half-width over its arm’s reach (both off its rest), or null: how broad a
//     body is for what its hands do (homeMoves.js’s talkOf)

import * as THREE from 'three';
import { bakePose } from '../../../lib/three/bakePose';
import { faceAhead, forFigure, restOf } from '../../../lib/three/clipLibrary';
import { folkUrl } from './homeCast';
import { MOVES, keepTrack } from './homeMoves';

const WAIST = new Set(['Hips', 'Spine', 'Spine01']);

export function wideOf(scene) {
  const at = (n) => scene.getObjectByName(n)?.getWorldPosition(new THREE.Vector3()) ?? null;
  const hips = at('Hips');
  const chest = at('Spine02');
  const arm = at('LeftArm');
  const hand = at('LeftHand');
  if (!hips || !chest || !arm || !hand) return null;
  const reach = arm.distanceTo(hand);
  if (!(reach > 1e-6)) return null;
  const v = new THREE.Vector3();
  let half = 0;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const { skinIndex, skinWeight, position } = o.geometry.attributes;
    if (!skinIndex || !skinWeight) return;
    const bones = o.skeleton.bones;
    for (let i = 0; i < position.count; i++) {
      // (a vertex whose bone is the hips’ or the belly’s: an arm hung beside it is not its width)
      let best = 0;
      for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, best)) best = j;
      if (!WAIST.has(bones[skinIndex.getComponent(i, best)]?.name)) continue;
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      if (v.y < hips.y || v.y > chest.y) continue;
      half = Math.max(half, Math.abs(v.x - hips.x));
    }
  });
  return half > 0 ? half / reach : null;
}

// the lowest point of a figure stood in a clip’s first pose, in its scene’s space (as loaded)
function groundOf(scene, clip) {
  const stood = bakePose(scene, clip, 0);
  if (!stood) return null;
  stood.computeBoundingBox();
  const y = stood.boundingBox.min.y;
  stood.dispose();
  return Number.isFinite(y) ? y : null;
}

export function bakeParts(scene, clip) {
  const skinned = [];
  scene.traverse((o) => o.isSkinnedMesh && !o.userData.ink && skinned.push(o));
  const byMaterial = new Map();
  for (const o of skinned) {
    const m = [o.material].flat()[0];
    if (!byMaterial.has(m)) byMaterial.set(m, []);
    byMaterial.get(m).push(o);
  }
  const parts = [];
  for (const [material, list] of byMaterial) {
    // (the rest set aside as bakePose sets aside an ink hull, for this part’s bake)
    const aside = skinned.filter((o) => !list.includes(o));
    for (const o of aside) o.userData.ink = true;
    try {
      const geometry = bakePose(scene, clip, 0);
      if (geometry) parts.push({ geometry, material });
    } finally {
      for (const o of aside) delete o.userData.ink;
    }
  }
  return parts;
}

// a clip from a file of the figure’s own, its tracks those a body may take
const own = (clip) => (clip ? new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter((tr) => keepTrack(tr.name))) : null);

// a figure’s template: its scene, its scale to its height, its clips, and what its still copy is drawn from
export async function templateOf(spec, tier, load) {
  const gltf = await load(folkUrl(spec, tier)).catch(() => null);
  if (!gltf?.scene) return null;
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  if (box.isEmpty()) return null;
  const k = spec.tall / Math.max(box.max.y - box.min.y, 1e-3);
  const t = { spec, scene, k, ground: box.min.y, rig: spec.rig, clips: {}, stills: new Map() };
  const hips = spec.rig === 'meshy' ? scene.getObjectByName('Hips') : null;
  if (spec.rig === 'meshy' && !hips) t.rig = 'still';
  if (t.rig === 'meshy') {
    t.up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    t.hipsY = hips.position.y;
    t.rest = restOf(scene);
    t.key = `homefolk:${spec.url}`;
    t.wide = wideOf(scene);
    const lib = (name) => forFigure(name, { hipsY: t.hipsY, up: t.up, key: t.key, rest: t.rest }).catch(() => null);
    const file = (url) => load(url).then((g) => own(g?.animations?.[0] ?? null), () => null);
    const [idle, idle2, walk] = await Promise.all([lib(MOVES.idle), lib(MOVES.idle2), spec.clips?.walk ? file(spec.clips.walk) : lib(MOVES.walk)]);
    t.clips.idle = idle;
    if (idle2) t.clips.idle2 = idle2;
    // (a walk of its own that will not load gives way to the library’s)
    t.clips.walk = walk ?? (await lib(MOVES.walk));
    if (!t.clips.idle) t.rig = 'still';
    else if (t.clips.walk) faceAhead(t.clips, t.up);
    t.lib = lib;
  } else if (t.rig === 'own') {
    for (const [as, name] of Object.entries(spec.clips ?? {})) {
      const clip = gltf.animations?.find((a) => a.name === name);
      if (clip) t.clips[as] = clip;
    }
    if (!t.clips.idle) t.rig = 'still';
  }
  // (its feet on the floor as it stands in its idle, not as it was bound: the library’s idle bends a long
  // leg further than the body’s own, and Galadriel’s sank a fifth of a metre)
  if (t.rig !== 'still') t.ground = groundOf(scene, t.clips.idle) ?? t.ground;
  return t;
}

// the clips a figure’s animator starts with: the idle it stands in (homeMoves.js’s idleOf; a sitter’s, the
// sat idle once it has come: t.clips.sit) and its walk
export const clipsFor = (t, { seat = false, idle = 'idle' } = {}) => ({ idle: seat ? (t.clips.sit ?? t.clips.idle) : (t.clips[idle] ?? t.clips.idle), ...(t.clips.walk ? { walk: t.clips.walk } : {}) });
