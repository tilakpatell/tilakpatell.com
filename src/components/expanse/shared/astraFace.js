// What the map's face to the flight (./flight.js) reads of Astra's world when Astra's worlds are on: handed to
// createFlightLink by whoever makes the link (universe/landing/sceneLanding.js), never imported by the face, which
// stays light (flight.test.js's "the face stays light": Astra's catalogue and terrain are 800 KB of source).
//
// ASTRA_FACE → { worldOf, landsOn, profileOf, coloursOf } (lib/space/world.js, lib/land/flight/astraSpec.js)

import { landsOn, worldOf } from '../../../lib/space/world.js';
import { coloursOf, profileOf } from '../../../lib/land/flight/astraSpec.js';

export const ASTRA_FACE = Object.freeze({ worldOf, landsOn, profileOf, coloursOf });
