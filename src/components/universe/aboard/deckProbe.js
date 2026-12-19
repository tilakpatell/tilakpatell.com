// What the deck's metal and its polished floor reflect, and the light the
// walls give back: the room you stand in, as it is lit now. A cube taken
// from the room's middle at head height (../../cockpit/liveProbe.js: three's
// PMREM over it, so its finest mips are the wall lights in the floor and its
// roughest the room's own bounce on its walls and on whoever walks it), read
// through the room's box (src/lib/three/light/boxReflect.js), so a light's
// reflection lies under the light and not wherever the cube's middle saw it.
// A new cube is taken when you go into another room, or a door of the room
// you are in has finished opening or shutting (never while one slides: the
// cube would be of a doorway half open, and taken again and again); standing
// still, none. A face every PROBE.stride steps (each face is the room drawn
// six ways and the last a PMREM's filtering: one a frame on end was a stall
// a frame), so the cube is in after 2 × 6 frames, and the walk between is
// drawn at its own pace.
//
//   PROBE: { eye (metres up), stride (steps a face), frames (steps a cube takes, its six faces at that stride) }
//   probeBox(room) → { centre: [x, y, z], half: [x, y, z] }   a room's box, from the rooms library's layout. Pure.
//   wantsTake(held, now) → bool   held, now: { room, doors (a number: which are ajar) }; held null: yes. Pure.
//   shouldRefreshProbe({ previous, room, mask, settled, wasSettled }) → bool   whether a new cube is due this step:
//     another room entered, or the doors settled (just now, or at another mask). Pure.
//   shouldStepFace(tick, stride) → bool   whether the tick-th step of a cube takes a face. Pure.
//   createDeckProbe({ renderer, scene, layout, size, stride }) → { texture, busy, fit(root), step({ room, doors, hide }) → texture | null, dispose() } | null
//     size: the cube's side (destroyer.js's LEVELS: every level has one); null with no renderer, or on the node
//     renderer (the probe's materials are GLSL's, as the seat's: ../seatProbe.js)
//     step: takes the next face when a cube is wanted, one every `stride` steps (null between); `hide`: what is
//     not to be in it (whoever walks); busy: a cube part taken

import * as THREE from 'three';
import { createLiveProbe } from '../../cockpit/liveProbe';

export const PROBE = Object.freeze({ eye: 1.5, stride: 2, frames: 12 });

export function probeBox(room) {
  if (!room?.box) return null;
  const { x0, x1, z0, z1 } = room.box;
  const y0 = room.y ?? 0;
  const h = room.h ?? 2.5;
  return { centre: [(x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2], half: [(x1 - x0) / 2, h / 2, (z1 - z0) / 2] };
}

export const wantsTake = (held, now) => !held || held.room !== now.room || held.doors !== now.doors;

export const shouldRefreshProbe = ({ previous, room, mask, settled, wasSettled }) =>
  previous?.room !== room || (Boolean(settled) && (!wasSettled || previous?.mask !== mask));

export const shouldStepFace = (tick, stride = PROBE.stride) => !(stride > 1) || tick % stride === 0;

export function createDeckProbe({ renderer, scene, layout, size = 128, stride = PROBE.stride }) {
  if (!renderer || renderer.isWebGPURenderer || !scene || !(size > 0)) return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const live = createLiveProbe({ renderer, pmrem, size });
  const nothing = new THREE.Scene(); // (past the deck: a ship's inside has no sky)
  nothing.background = new THREE.Color(0x000000);
  const at = new THREE.Vector3();
  let held = null; // what the cube in hand was taken of
  let taking = null; // what the cube being taken is of, and its box
  let tick = 0; // steps since the cube being taken was begun
  const box = (b) => {
    live.uniforms.probeToBox.value.makeTranslation(-b.centre[0], -b.centre[1], -b.centre[2]);
    live.uniforms.probeHalf.value.set(...b.half);
    live.uniforms.probeAt.value.set(0, PROBE.eye - b.centre[1], 0);
    live.uniforms.probeBoxed.value = 1;
  };
  return {
    get texture() {
      return live.texture;
    },
    get busy() {
      return Boolean(taking);
    },
    fit: (root) => live.fit(root),
    step({ room, doors = 0, hide = [] }) {
      const now = { room, doors };
      if (!taking && !wantsTake(held, now)) return null;
      const b = probeBox(layout.rooms.get(taking?.room ?? room));
      if (!b) return null;
      if (!taking) {
        taking = { ...now, box: b };
        tick = 0;
      }
      // (a face every `stride` steps: the steps between draw the room alone)
      if (!shouldStepFace(tick++, stride)) return null;
      at.set(taking.box.centre[0], PROBE.eye, taking.box.centre[2]);
      // (the deck alone in it: whoever walks is not, nor the map's sky behind a gap)
      const shown = hide.map((o) => o?.visible);
      for (const o of hide) if (o) o.visible = false;
      const sky = scene.background;
      scene.background = null;
      let texture = null;
      try {
        texture = live.face(nothing, scene, at);
      } finally {
        scene.background = sky;
        hide.forEach((o, i) => o && (o.visible = shown[i]));
      }
      if (!texture) return null;
      box(taking.box);
      held = { room: taking.room, doors: taking.doors };
      taking = null;
      return texture;
    },
    dispose() {
      live.dispose();
      pmrem.dispose();
    },
  };
}
