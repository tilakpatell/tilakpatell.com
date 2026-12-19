// The one of the two people who is not walked (./people.js), stood where he
// was left: someone to meet. Vader is the owner's own figure (public/models/
// seven-forms/vader.glb, 2.02 m, as his game made it: nothing of it is
// changed), standing at ease on his own recorded keys (lib/three/
// sevenFormsAnim's standClip: his file holds fight clips and no idle).
// Piett is the generated admiral the bridge's watch had at its glass
// (./deckCrew.js's `admiral` body, made at his 1.73 m), at ease on the game's
// own stand: one of the two people now, not one of the watch, so he stands
// wherever he was left and is never drawn while he is the one walked.
//
//   BODY_OF: { vader: { model, clips }, piett: { crew } }   the people who have a figure:
//     a file of his own and its keys, or a body of the decks' crew (./deckCrew.js's BODIES)
//   facing(yaw) → the figure's turn for a camera's yaw (0 looks to the bow, −z; a figure faces +z)
//   stoodAt(people, room) → { who, x, z, yaw } | null   who stands in this room to be met: the one
//     not walked, if he was left here and has a figure (pure)
//   createPerson(who, { base, level }) → Promise<person | null>   null: no figure, or it would not load
//     person: { who, root, height, template, put({ x, z, yaw, floor }, scene), away(), hold(clip, t),
//       act(clip, { loop, fade }), walk(speed), gesture(name), shadow(on, layer), update(dt), dispose() }
//     (floor: where the room's deck stands in its own metres; flight control's is 9.4 m up)
//     one figure, moved to whatever room's scene he stands in; `away` takes him out of it
//     (before that room is freed: he is not the room's to free). `template`: his file, which a
//     recorded clip is borrowed onto (lib/three/borrowClip.js's borrowFor; null for a crew body);
//     `hold(clip, t)` stands him `t` seconds into `clip` (the holocomm's kneel), `hold(null)` gives
//     him his stand back; `act(clip, { loop, fade })` plays a recorded clip on his own clock, crossfaded
//     from whatever he was playing over `fade` seconds (once, held on its last frame, or looped:
//     the holocomm's kneel, ./palpatineHolo.js), `act(null, { fade })` fades back to his stand;
//     `shadow(on, layer)`: he casts a shadow, in a light's layer too, or none;
//     `walk(speed)`: the one walked (./walker.js) walks at `speed` m/s or stands, crossfaded over
//     STRIDE.fade: Vader on his own file's walk (`STRIDE.clip`; his file has no other and every
//     clip in it is in place, so its rate is his speed over STRIDE.pace, a hand's measure of its
//     step, held within STRIDE.rate), Piett on the crew's own walk, paced by their animator;
//     `gesture(name)` plays one of his file's clips once over whatever he was doing (GESTURES:
//     `force`, Vader's raised hand, as his Force is used), and the walk takes him back from its end

import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF } from '../../lib/three/gltfCache';
import { readAnim, standClip, toClip } from '../../lib/three/sevenFormsAnim';
import { PEOPLE } from './shipPlan';
import { loadFigure, WALK } from './deckCrew';

export const BODY_OF = Object.freeze({
  vader: Object.freeze({ model: 'models/seven-forms/vader.glb', clips: 'models/seven-forms/vader.anim' }),
  piett: Object.freeze({ crew: 'admiral' }),
});
export const facing = (yaw = 0) => yaw + Math.PI;
// (hand: Vader's walk's step, the metres a second its feet keep pace with at its own rate, and the
// least and most it is played at; the crossfade between his stand and his walk)
export const STRIDE = Object.freeze({ clip: 'Walk_Fight_Forward', pace: 1.1, rate: Object.freeze([0.6, 2.4]), fade: 0.18, still: 0.15 });
// the clips a gesture plays, by name, from his own file
export const GESTURES = Object.freeze({ force: 'mage_soell_cast' });
// the walk's rate for a speed (pure)
export const strideRate = (speed) => Math.min(STRIDE.rate[1], Math.max(STRIDE.rate[0], (speed || 0) / STRIDE.pace));

export function stoodAt(people, room) {
  const who = people.other;
  const at = people.at(who);
  if (!at || at.room !== room || !BODY_OF[who]) return null;
  return { who, x: at.x, z: at.z, yaw: at.yaw };
}

// a person made as one of the crew: the crew's own loader and clip, in a root that is moved
// from room to room (his materials are his own copies, as the crew's are)
async function crewPerson(who, kind, level) {
  const made = await loadFigure({ id: who, kind }, { level });
  if (!made) return null;
  const root = new T.Group();
  root.name = 'deck-person';
  root.userData.noLightmap = true;
  root.add(made.holder);
  const own = new Set();
  made.holder.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.userData.person = who;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => own.add(m));
  });
  made.anim.update(0);
  let walking = false;
  return {
    who, root, height: PEOPLE[who].height, template: null,
    hold() {},
    act() { return null; },
    // (the crew's own walk and stand, paced to the deck by their animator, as a beat walks)
    walk(speed = 0) {
      const on = speed > STRIDE.still;
      if (on !== walking) {
        walking = on;
        const clip = on ? WALK : made.stand;
        if (made.anim.has(clip)) made.anim.base(clip, { fade: STRIDE.fade });
      }
      made.anim.locomote({ move: on ? 0.5 : 0, speed: on ? speed : 0, side: 0, turn: 0, down: 0, air: 0 });
    },
    gesture: () => false,
    shadow: (on, layer) => shade(made.holder, on, layer),
    put({ x, z, yaw, floor = 0 }, scene) {
      root.position.set(x, floor, z);
      // (the crew's holder already faces +z: the same turn as a crew post's)
      root.rotation.y = facing(yaw);
      if (root.parent !== scene) scene.add(root);
    },
    away() { root.parent?.remove(root); },
    update(dt) { if (root.parent) made.anim.update(dt); },
    dispose() {
      root.parent?.remove(root);
      made.anim.dispose?.();
      own.forEach((m) => m.dispose());
    },
  };
}

// a figure's meshes cast a shadow (and join a light's own layer), or cast none
function shade(root, on, layer) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = Boolean(on);
    if (Number.isInteger(layer)) o.layers[on ? 'enable' : 'disable'](layer);
  });
}

export async function createPerson(who, { base = import.meta.env.BASE_URL, level = 'high' } = {}) {
  const body = BODY_OF[who];
  if (!body) return null;
  if (body.crew) return crewPerson(who, body.crew, level);
  const [gltf, keys] = await Promise.all([
    loadGLTF(base + body.model),
    fetch(base + body.clips).then((r) => (r.ok ? r.arrayBuffer() : null), () => null),
  ]);
  if (!gltf?.scene || !keys) return null;
  const figure = clone(gltf.scene);
  const root = new T.Group();
  root.name = 'deck-person';
  root.userData.noLightmap = true;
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
  const anim = readAnim(keys);
  const stand = mixer.clipAction(standClip(anim));
  stand.play();
  mixer.update(0);
  let held = null;
  // the action `act` plays (his stand when none)
  let acting = stand;
  // his own clips, made once each by name (null: his file has none by that name)
  const clips = new Map();
  const clipOf = (name) => {
    if (!clips.has(name)) clips.set(name, anim.clips[name] ? toClip(anim, name) : null);
    return clips.get(name);
  };
  let gesturing = null;
  return {
    who, root, height: want, template: gltf,
    walk(speed = 0) {
      if (held) return;
      // (a gesture plays out before the walk takes him back, crossfaded from its last moment)
      if (gesturing) {
        if (acting === gesturing && acting.isRunning() && acting.time < acting.getClip().duration - STRIDE.fade) return;
        gesturing = null;
      }
      const clip = speed > STRIDE.still ? clipOf(STRIDE.clip) : null;
      const action = this.act(clip, { loop: true, fade: STRIDE.fade });
      if (clip && action) action.timeScale = strideRate(speed);
    },
    gesture(name) {
      const clip = clipOf(GESTURES[name] ?? name);
      if (!clip || held) return false;
      gesturing = this.act(clip, { loop: false, fade: STRIDE.fade });
      return true;
    },
    act(clip, { loop = true, fade = 0 } = {}) {
      if (held) {
        held.stop();
        held = null;
      }
      const next = clip ? mixer.clipAction(clip) : stand;
      if (next === acting && next.isRunning()) return next;
      const from = acting;
      acting = next;
      next.reset();
      next.setLoop(loop ? T.LoopRepeat : T.LoopOnce, Infinity);
      next.clampWhenFinished = !loop;
      next.setEffectiveWeight(1);
      next.play();
      if (from && from !== next) {
        if (fade > 0 && from.isRunning() && from.getEffectiveWeight() > 0) from.crossFadeTo(next, fade, false);
        else from.stop();
      }
      return next;
    },
    hold(clip, t = 0) {
      if (!clip) {
        if (!held) return;
        held.stop();
        held = null;
        if (acting !== stand) acting.stop();
        acting = stand;
        stand.reset().play();
        stand.setEffectiveWeight(1);
        mixer.update(0);
        return;
      }
      if (held?.getClip() !== clip) {
        held?.stop();
        held = mixer.clipAction(clip);
        held.play();
        held.paused = true;
      }
      stand.setEffectiveWeight(0);
      held.setEffectiveWeight(1);
      held.time = Math.max(0, t);
      mixer.update(0);
    },
    shadow: (on, layer) => shade(figure, on, layer),
    put({ x, z, yaw, floor = 0 }, scene) {
      root.position.set(x, floor, z);
      root.rotation.y = facing(yaw);
      if (root.parent !== scene) scene.add(root);
    },
    away() { root.parent?.remove(root); },
    // (held in a clip, he is posed by whoever holds him, not by the clock)
    update(dt) { if (root.parent && !held) mixer.update(dt); },
    dispose() {
      root.parent?.remove(root);
      mixer.stopAllAction();
      own.forEach((m) => m.dispose());
    },
  };
}
