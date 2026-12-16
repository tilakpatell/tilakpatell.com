// The Falcon's rooms for the walk, by the one shape every walked ship's module gives (the V lane's walk takes a plan
// and a build by kind): `plan`, the rooms in the rooms library's format (../falcon.js's FALCON, the owner's), and
// `buildInside`, what is drawn (../falconBuild.js). `airOf(built)` is what the walk's picture puts in the air under
// the room's lamps (src/runtime/imperial/picture.js's `room(scene, camera, air)`: its beams and haze), read from the
// lamps the build hung, so a beam is only ever under a lamp.
//
//   plan, buildInside({ tier }) → Promise<{ root, lamps, sun, glass, solids, aim, dispose }>
//   airOf({ lamps }, { exposure }) → { beams, haze, sigma, reach[, exposure] }   (./air.js; built.air carries it)
import { FALCON } from '../falcon';
import { buildInside } from '../falconBuild';

export const plan = FALCON;
export { buildInside };

export { FALCON_AIR, airOf } from './air';
