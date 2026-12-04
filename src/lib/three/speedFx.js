// How fast feels, drawn: what both maps a ship flies (the galaxy's systems
// and the universe map) ride with the camera at speed, from one look
// (lib/flight/speedFeel.js): the streaks of the boost (./speedStreaks.js)
// and the long lines of super speed (./speedLines.js), one group the
// caller adds to its camera. The post's rush, aberration and grain and the
// lens take the same look in the scene, which knows where its ship is on
// the canvas; the burst as a boost lights is ./boostBurst.js's, on the ship.
//
// createSpeedFx({ small, rand }) → { group (the camera's child), streaks,
//   lines, setTint(colour), update(dt, look, { shown }), busy, dispose() }
//   shown: false where the scene's own picture is over it (the map view,
//   a jump's tunnel): everything eases off as the look does, at once

import * as THREE from 'three';
import { createSpeedLines } from './speedLines';
import { createSpeedStreaks } from './speedStreaks';

const NONE = { stretch: 0, speed: 0 };

export function createSpeedFx({ small = false, rand = Math.random } = {}) {
  const group = new THREE.Group();
  group.name = 'speed';
  const streaks = createSpeedStreaks({ rand });
  const lines = createSpeedLines({ small });
  group.add(streaks.lines, lines.group);
  return {
    group,
    streaks,
    lines,
    // the streaks white with a touch of the ship's own colour
    setTint(colour) {
      streaks.setTint(colour);
    },
    update(dt, look, { shown = true } = {}) {
      streaks.update(dt, shown ? look.streaks.speed : 0, shown ? look.streaks.amount : 0);
      lines.set(shown ? look.lines : NONE);
      lines.update(dt);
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
