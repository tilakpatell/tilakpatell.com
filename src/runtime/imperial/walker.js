// The one walked, seen: his own figure under the eye (./deckPerson.js's, the one the tour already
// keeps for him), walking as he walks, and the camera behind his shoulder or out of his eyes for
// the frame's picture (./walkView.js's rules). The eye stays the walker: everything that reads the
// room's camera between frames (the doors, the prompts, the Force, the crossing of a doorway, the
// checks' dev hook) reads his eye; `frame` moves the camera for the picture alone and gives back
// the call that puts it back once the frame is drawn.
//
//   createWalker({ personOf, who, storage, reduced }) → {
//     view            'third' | 'first': the view chosen, kept for the visit (P)
//     toggle() → view the other view, kept
//     frame(room, dt, { floor, ground, ceiling, eyeUp, cine, held }) → (() => void) | null
//       floor: the room's walked floor ({ bounds, walkable }, open doorways and all); ground(x, z)
//       → its height there; ceiling: its ceiling or null; eyeUp: the eye over his feet; cine: the
//       camera is someone else's (./walkView.js's cineOf); held: his figure is an add-on's (the
//       Emperor's call kneels him). Returns the camera's restore, or null where it was not moved.
//     gesture(name) → whether his figure plays it (Vader's raised hand for the Force)
//     live() → whether his figure stands in the room (it breathes: draw every frame)
//     away(), dispose()
//   }
// His head is hidden out of his eyes (lib/three/firstPerson.js's hideHead, the whole figure where
// his head is no part of its own); castShadow is never touched: a room's shadow is drawn once, and
// whoever walks in it casts none, as its crew and the one stood do.

import * as T from 'three';
import { hideAll, hideHead } from '../../lib/three/firstPerson';
import { hidden, isFirst, keepView, keptView, mixPose, otherView } from '../../lib/viewMode';
import { TIGHT, WALK_VIEW, bodyAt, createSoldierMemo, eyePose, facingOf, solidOf, stepBlend, thirdPose, turnYaw } from './walkView';

const session = () => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};

export function createWalker({ personOf, who, storage = session(), reduced = false }) {
  let view = keptView(storage);
  let k = isFirst(view) ? 1 : 0;
  let memo = createSoldierMemo();
  let room = null, figure = null, owner = null, unhide = null;
  let last = null, speed = 0, heading = null, yaw = null;
  const keep = { at: new T.Vector3(), turn: new T.Euler() };

  function headBack() {
    unhide?.();
    unhide = null;
  }
  // his figure, made once by the tour (personOf), asked for again when the other is walked
  function figureOf() {
    const w = who();
    if (owner !== w) {
      headBack();
      figure = null;
      owner = w;
      yaw = null;
      personOf(w).then((made) => { if (owner === w) figure = made ?? null; }, () => {});
    }
    return figure;
  }
  // how fast and which way he went since the last frame (a jump of a metre is a door or a switch)
  function motion(c, dt) {
    const x = c.position.x, z = c.position.z;
    if (last && dt > 0) {
      const dx = x - last[0], dz = z - last[1];
      const d = Math.hypot(dx, dz);
      const v = d > 1 ? 0 : d / dt;
      speed += (v - speed) * (1 - Math.exp(-12 * dt));
      if (d > 1e-4 && d <= 1) heading = Math.atan2(-dx, -dz);
    }
    last = [x, z];
  }

  return {
    get view() { return view; },
    toggle() {
      view = keepView(storage, otherView(view));
      return view;
    },
    frame(next, dt, { floor, ground = () => 0, ceiling = null, eyeUp, cine = false, held = false }) {
      if (next !== room) {
        room = next;
        memo = createSoldierMemo();
        last = null;
        speed = 0;
      }
      const fig = figureOf();
      const c = room.camera;
      motion(c, dt);
      // (the add-on stands him where it will; a view not walked has nobody under the eye)
      if (held || cine) {
        headBack();
        if (!held) fig?.away();
        return null;
      }
      const eye = c.position.toArray();
      const third = thirdPose({
        eye, yaw: c.rotation.y, pitch: c.rotation.x, eyeUp, solid: solidOf(floor), floorAt: ground, ceiling,
        arm: TIGHT.includes(room.id) ? WALK_VIEW.tight : WALK_VIEW.arm, dt, memo,
      });
      k = stepBlend(k, { first: isFirst(view), squeezed: third.squeezed, dt, reduced });
      if (fig) {
        const moving = speed > 0.2;
        yaw = turnYaw(yaw, facingOf({ yaw, look: c.rotation.y, heading, moving, k }), dt);
        const feet = bodyAt(eye, c.rotation.y, eyeUp, k);
        fig.put({ x: feet[0], z: feet[2], yaw, floor: ground(feet[0], feet[2]) }, room.scene);
        fig.walk?.(moving ? speed : 0);
        if (hidden(k)) {
          if (!unhide) {
            unhide = hideHead({ model: fig.root });
            if (!unhide.count) unhide = hideAll({ model: fig.root });
          }
        } else headBack();
      }
      if (k >= 1) return null;
      // the camera behind him for this frame's picture, given back once it is drawn
      keep.at.copy(c.position);
      keep.turn.copy(c.rotation);
      const pose = mixPose({ pos: third.at, look: third.lookAt }, eyePose(eye, c.rotation.y, c.rotation.x), k);
      c.position.fromArray(pose.pos);
      c.lookAt(pose.look[0], pose.look[1], pose.look[2]);
      return () => {
        c.position.copy(keep.at);
        c.rotation.copy(keep.turn);
      };
    },
    gesture: (name) => Boolean(figure?.gesture?.(name)),
    live: () => Boolean(figure?.root.parent),
    away() {
      headBack();
      figure?.away();
    },
    dispose() {
      headBack();
      room = null;
    },
  };
}
