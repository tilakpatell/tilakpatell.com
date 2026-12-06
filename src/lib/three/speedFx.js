// How fast feels, drawn: what both maps a ship flies (the galaxy's systems
// and the universe map) ride with the camera at speed, from one look
// (lib/flight/speedFeel.js): the streaks of the boost (./speedStreaks.js)
// and the long lines of super speed (its createWarpLines), one group the
// caller adds to its camera. The post's rush, aberration and grain and the
// lens take the same look in the scene, which knows where its ship is on
// the canvas.
//
// createSpeedFx({ small, rand }) → { group (the camera's child), streaks,
//   lines, setTint(colour), update(dt, look, { shown, velocity, space, camera }), busy, dispose() }
//   shown: false where the scene's own picture is over it (the map view,
//   a jump's tunnel): everything eases off as the look does, at once
//   velocity: optional direction of travel in the map’s space; straight ahead by default
// rushFrom(post, k, { seat, ship, camera }): the post's rush (k, 0…1) out
//   from where the ship is: from `seat` (the pilot's view's middle: [x, y],
//   0…1 up the canvas, or true for the canvas's own) at 0.8 of it, else
//   from `ship` (an Object3D) as `camera` draws it; none with neither, or at
//   0; `least`: never under it (a scene's own rush, the change of seat's)

import * as THREE from 'three';
import { createSpeedStreaks, createWarpLines } from './speedStreaks';

const NONE = { stretch: 0, speed: 0 };

export function createSpeedFx({ small = false, rand = Math.random } = {}) {
  const group = new THREE.Group();
  group.name = 'speed';
  const streaks = createSpeedStreaks({ rand });
  const lines = createWarpLines({ small });
  const flight = new THREE.Vector3(0, 0, -1);
  group.add(streaks.lines, lines.group);
  return {
    group,
    streaks,
    lines,
    // the streaks white with a touch of the ship's own colour
    setTint(colour) {
      streaks.setTint(colour);
    },
    update(dt, look, { shown = true, velocity = null, space = null, camera = null } = {}) {
      if (shown && (look.streaks.amount > 0.01 || look.lines.stretch > 0.001)) {
        if (!velocity || !space || !camera) flight.set(0, 0, -1);
        else if (velocity[0] || velocity[1] || velocity[2]) {
          // Both the map and the chase camera turn. Only directions pass
          // through these matrices, so a jump's large coordinates cancel.
          space.updateWorldMatrix(true, false);
          camera.updateWorldMatrix(true, false);
          flight.fromArray(velocity).transformDirection(space.matrixWorld).transformDirection(camera.matrixWorldInverse);
        }
      }
      streaks.update(dt, shown ? look.streaks.speed : 0, shown ? look.streaks.amount : 0, flight);
      lines.set(shown ? look.lines : NONE);
      lines.update(dt, flight);
    },
    get busy() {
      return streaks.busy || lines.busy;
    },
    dispose() {
      streaks.dispose();
      lines.dispose();
      group.removeFromParent();
    },
  };
}

const shipAt = new THREE.Vector3();
export function rushFrom(post, k, { seat = null, ship = null, camera = null, least = 0 } = {}) {
  if (!(Math.max(k, least) > 0.001)) post.rush(0);
  else if (seat) post.rush(Math.max(k * 0.8, least), seat === true ? 0.5 : seat[0], seat === true ? 0.5 : seat[1]);
  else if (ship && camera) {
    ship.getWorldPosition(shipAt).project(camera);
    post.rush(Math.max(k, least), (shipAt.x + 1) / 2, (shipAt.y + 1) / 2);
  } else post.rush(0);
}
