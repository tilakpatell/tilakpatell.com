// The lamp over the make-line, one for every station's bins (./bins.js aims it at the open
// station's), made with the party itself (../herostage.js puts it in the venue, dark, before
// its shaders are compiled) so the scene's lights never change after: a light come into the
// scene, or a second one, has every material in it built again, and that was the first
// station's hitch. Small on purpose: the party's own chunk imports it.
//
// binLamp({ shadows }) → the SpotLight, named LAMP_NAME; LAMP its numbers

import * as THREE from 'three';

// how bright, how high over the bins, how far behind them, how far it reaches and how wide, and
// every how many frames its shadow is drawn again while nothing in the pans moves. (It was 4,
// when the room gave no light of its own: it burnt the pans' rims and the worktop's lip white.
// Now the room's reflections fill (./run.js `ROOM_LIGHT`) and the lamp only models the pans. Decay 2,
// as light falls off: at the pans, 0.9 m away, 1 is the 1.1 it was at decay 1.2.)
export const LAMP = { power: 1, high: 0.85, back: 0.3, reach: 2.2, cone: 0.85, every: 3 };
export const LAMP_NAME = 'tiffin-bin-lamp';

export function binLamp({ shadows = true } = {}) {
  const lamp = new THREE.SpotLight(0xfff3e2, 0, LAMP.reach, LAMP.cone, 0.95, 2);
  lamp.name = LAMP_NAME;
  lamp.castShadow = shadows;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow, { bias: -0.0002, normalBias: 0.0012, radius: 2, autoUpdate: false });
  Object.assign(lamp.shadow.camera, { near: 0.3, far: LAMP.reach });
  // (its shadow map drawn once now, dark as it is: a shadow-casting light whose map was never drawn
  // left everything it lights unshaded wrong, the whole hall black on `mid`)
  lamp.shadow.needsUpdate = shadows;
  return lamp;
}
