// The Citadel's look (components/worlds/looks.js): scanned. The Meshy models
// carry their own physically based maps, the asteroid and the hall's shell
// wear the galaxy's rock scan (./world/rock.js), and the frame is the house's
// Neutral (the runtime's default). The sky is a dome of its own (./world/sky.js).
//
// The bloom's line is under white: the gold that runs in the rock's veins,
// the dial's light and the tree of light to the north are drawn a little over
// 0.85, and they are what glows; lit stone stays under it. Low has no bloom.

import { BLOOM } from '../../../lib/three/bloom';

export const LOOK = {
  art: 'scanned',
  tone: 'house',
  bloom: Object.freeze({ threshold: 0.85, strength: 0.55, radius: BLOOM.radius }),
  why: {
    bloom: 'under white on purpose: the gold veins in the rock, the dial and the tree of light to the north sit just over 0.85 and halo, while the moonlit stone stays under it',
  },
};
