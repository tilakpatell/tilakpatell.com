// The Falcon's rooms for the walk, by the one shape every walked ship's module gives (the V lane's walk takes a plan
// and a build by kind): `plan`, the rooms in the rooms library's format (../falcon.js's FALCON, the owner's), and
// `buildInside`, what is drawn (../falconBuild.js). `airOf(built)` is what the walk's picture puts in the air under
// the room's lamps (src/runtime/imperial/picture.js's `room(scene, camera, air)`: its beams and haze), read from the
// lamps the build hung, so a beam is only ever under a lamp.
//
//   plan, buildInside({ tier }) → Promise<{ root, lamps, sun, glass, solids, aim, dispose }>
//   airOf({ lamps }) → { beams, haze, sigma, reach }   (pure over the lamps' positions, colours and powers)
import { FALCON } from '../falcon';
import { buildInside } from '../falconBuild';

export const plan = FALCON;
export { buildInside };

// (a ceiling lamp lights a pool about its reach across; below 2.3 m it is a wall or screen light, which puts no shaft
// in the air)
const CEILING = 1.7;
export const FALCON_AIR = Object.freeze({ haze: [0.011, 0.0105, 0.0098], sigma: 0.028, reach: 30, strength: 0.55, spread: 0.7, size: [0.7, 0.18] });

export function airOf({ lamps = [] } = {}) {
  const beams = lamps
    .filter((l) => l.position.y >= CEILING && l.intensity > 0)
    .map((l) => ({
      at: [l.position.x, l.position.y, l.position.z],
      size: FALCON_AIR.size,
      drop: l.position.y,
      spread: FALCON_AIR.spread,
      colour: [l.color.r, l.color.g, l.color.b],
      strength: FALCON_AIR.strength * Math.min(1, l.intensity / 2.2),
    }));
  return { beams, haze: FALCON_AIR.haze, sigma: FALCON_AIR.sigma, reach: FALCON_AIR.reach };
}
