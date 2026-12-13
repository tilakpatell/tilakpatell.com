// His trail's stops at the party (./trailmarks.js pins them): over the
// house's porch and the Tiffin House's doors. Apart from ./trailmarks.js so
// the gate's and the island's code doesn't take the party's plans with it.

import { HOUSE } from './granbyplan';
import { TIFFIN } from './tiffin/plan';

export const PARTY_STOPS = [
  ['house', [0, 3.6, HOUSE.plinth[3] + 1.5]],
  ['tiffin', [TIFFIN.front - 0.9, 3.4, (TIFFIN.door[0] + TIFFIN.door[1]) / 2]],
];
