// The one of the two people who is not walked (./people.js), stood where he
// was left: someone to meet. Vader is the owner's own figure (public/models/
// seven-forms/vader.glb, 2.02 m, as his game made it: nothing of it is
// changed), standing at ease on his own recorded keys (lib/three/
// sevenFormsAnim's standClip: his file holds fight clips and no idle). Piett
// has no body here yet: which one is the owner's choice.
//
//   BODY_OF: { vader: { model, clips } }   the people who have a figure
//   facing(yaw) → the figure's turn for a camera's yaw (0 looks to the bow, −z; a figure faces +z)
//   stoodAt(people, room) → { who, x, z, yaw } | null   who stands in this room to be met: the one
//     not walked, if he was left here and has a figure (pure)
//   createPerson(who, { base }) → Promise<person | null>   null: no figure, or it would not load
//     person: { who, root, height, put({ x, z, yaw, floor }, scene), away(), update(dt), dispose() }
//     (floor: where the room's deck stands in its own metres; flight control's is 9.4 m up)
//     one figure, moved to whatever room's scene he stands in; `away` takes him out of it
//     (before that room is freed: he is not the room's to free)

import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF } from '../../lib/three/gltfCache';
import { readAnim, standClip } from '../../lib/three/sevenFormsAnim';
import { PEOPLE } from './shipPlan';

export const BODY_OF = Object.freeze({
  vader: Object.freeze({ model: 'models/seven-forms/vader.glb', clips: 'models/seven-forms/vader.anim' }),
});
export const facing = (yaw = 0) => yaw + Math.PI;

export function stoodAt(people, room) {
  const who = people.other;
  const at = people.at(who);
  if (!at || at.room !== room || !BODY_OF[who]) return null;
  return { who, x: at.x, z: at.z, yaw: at.yaw };
}

export async function createPerson(who, { base = import.meta.env.BASE_URL } = {}) {
  const body = BODY_OF[who];
  if (!body) return null;
  const [gltf, keys] = await Promise.all([
    loadGLTF(base + body.model),
    fetch(base + body.clips).then((r) => (r.ok ? r.arrayBuffer() : null), () => null),
  ]);
  if (!gltf?.scene || !keys) return null;
  const figure = clone(gltf.scene);
  const root = new T.Group();
  root.name = 'deck-person';
  root.add(figure);
  // his own height, to the plan's (the file is his 2.02 m: this is a check, not a resize)
  const box = new T.Box3().setFromObject(figure);
  const height = box.max.y - box.min.y;
  const want = PEOPLE[who].height;
  if (height > 0 && Math.abs(height - want) / want > 0.02) figure.scale.multiplyScalar(want / height);
  figure.position.y -= new T.Box3().setFromObject(figure).min.y;
  const own = [];
  figure.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    // (a room's shadow is drawn once: whoever stands in it casts none, as its crew)
    o.castShadow = false;
    o.userData.person = who;
    // his materials are this figure's own copies: a room freed never frees the cache's
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    own.push(...(Array.isArray(o.material) ? o.material : [o.material]));
  });
  const mixer = new T.AnimationMixer(figure);
  mixer.clipAction(standClip(readAnim(keys))).play();
  mixer.update(0);
  return {
    who, root, height: want,
    put({ x, z, yaw, floor = 0 }, scene) {
      root.position.set(x, floor, z);
      root.rotation.y = facing(yaw);
      if (root.parent !== scene) scene.add(root);
    },
    away() { root.parent?.remove(root); },
    update(dt) { if (root.parent) mixer.update(dt); },
    dispose() {
      root.parent?.remove(root);
      mixer.stopAllAction();
      own.forEach((m) => m.dispose());
    },
  };
}
