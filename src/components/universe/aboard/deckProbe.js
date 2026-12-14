// What the deck's metal and its polished floor reflect, and the light the
// walls give back: the room you stand in, as it is lit now. A cube taken
// from the room's middle at head height (../../cockpit/liveProbe.js: three's
// PMREM over it, so its finest mips are the wall lights in the floor and its
// roughest the room's own bounce on its walls and on whoever walks it), read
// through the room's box (src/lib/three/light/boxReflect.js), so a light's
// reflection lies under the light and not wherever the cube's middle saw it.
// A new cube is taken a face a frame when you go into another room, or a
// door of the room you are in has opened or shut; standing still, none.
//
//   PROBE: { size: by tier, eye (metres up) }
//   probeBox(room) → { centre: [x, y, z], half: [x, y, z] }   a room's box, from the rooms library's layout. Pure.
//   wantsTake(held, now) → bool   held, now: { room, doors (a number: which are ajar) }; held null: yes. Pure.
//   createDeckProbe({ renderer, scene, layout, tier }) → { texture, fit(root), step({ room, doors, hide }) → texture | null, dispose() } | null
//     null on the levels and renderers with no live probe (../seatProbe.js's seatProbeLevel)
//     step: takes the next face when a cube is wanted; `hide`: what is not to be in it (whoever walks)

import * as THREE from 'three';
import { createLiveProbe } from '../../cockpit/liveProbe';
import { seatProbeLevel } from '../seatProbe';

export const PROBE = Object.freeze({ size: Object.freeze({ mid: 128, high: 256, ultra: 256 }), eye: 1.5 });

export function probeBox(room) {
  if (!room?.box) return null;
  const { x0, x1, z0, z1 } = room.box;
  const y0 = room.y ?? 0;
  const h = room.h ?? 2.5;
  return { centre: [(x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2], half: [(x1 - x0) / 2, h / 2, (z1 - z0) / 2] };
}

export const wantsTake = (held, now) => !held || held.room !== now.room || held.doors !== now.doors;

export function createDeckProbe({ renderer, scene, layout, tier = 'high' }) {
  if (!seatProbeLevel(tier, renderer) || !scene) return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const live = createLiveProbe({ renderer, pmrem, size: PROBE.size[tier] ?? 128 });
  const nothing = new THREE.Scene(); // (past the deck: a ship's inside has no sky)
  nothing.background = new THREE.Color(0x000000);
  const at = new THREE.Vector3();
  let held = null; // what the cube in hand was taken of
  let taking = null; // what the cube being taken is of, and its box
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
    fit: (root) => live.fit(root),
    step({ room, doors = 0, hide = [] }) {
      const now = { room, doors };
      if (!taking && !wantsTake(held, now)) return null;
      const b = probeBox(layout.rooms.get(taking?.room ?? room));
      if (!b) return null;
      if (!taking) taking = { ...now, box: b };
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
