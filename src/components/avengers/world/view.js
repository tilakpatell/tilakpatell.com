// Through his eyes (V): the compound's own numbers for lib/viewMode. The
// world keeps the camera's yaw and pitch as where it sits round him
// (./rules/camera.js: cameraMove, behindYaw), so what he sees is the other
// way, and a camera up over him is a look down. Plain numbers, tested
// (view.test.js); ./scene.js blends the camera, ./CompoundWorld.jsx has the key.

import { eyesPose } from '../../../lib/viewMode';

// (hand: his eyes over his feet (he stands 1.75), and the camera's pitch
// that is a level look: the one the world opens at)
export const EYES = { up: 1.6, level: 0.2 };

// How far the look tilts. Behind him the camera stays up over his head, as
// it always has; through his eyes it goes up as well as down.
export const TILT = { third: [0.05, 0.9], first: [-1, 1.3] };
export function tilt(first, v) {
  const [a, b] = first ? TILT.first : TILT.third;
  return Math.max(a, Math.min(b, v));
}

// the camera at his eyes, for the camera's own yaw and pitch
export const eyesOf = (h, camYaw, camPitch) => eyesPose([h.x, h.y + EYES.up, h.z], camYaw + Math.PI, EYES.level - camPitch);
