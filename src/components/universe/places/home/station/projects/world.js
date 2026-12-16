// The Projects station’s architecture and the space outside it: the sky, the
// hangar, the promenade, the four project bays and the observation deck.
// The owner’s reference station’s world.js, converted one for one onto the
// site’s kit (lib/three/built/): the same rooms, boxes, pieces and numbers.
//
// The entry the station imports: the shared layout and helpers are in
// worldKit.js, and each part is built in its own module.

export { SUN, BAYS, WALK, sign } from './worldKit';
export { buildSky } from '../worldSky';
export { buildHangar } from './worldHangar';
export { buildPromenade, buildBay, buildDeck } from './worldRooms';
