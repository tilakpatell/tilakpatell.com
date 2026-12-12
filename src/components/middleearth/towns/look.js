// The twelve towns’ look (components/worlds/looks.js): scanned. The core
// kit’s sets and the towns’ own props, dressed (lib/three/core) under the
// house look (lib/three/house: Neutral, the house shade), as the Shire is.
//
// The bloom: each town at the house’s threshold of 1 (lib/three/bloom.js),
// so only what is brighter than white glows (a lamp, a torch, the Phial,
// the Eye, a beacon, each lifted over 1 with lib/stage3d’s hot()) and a
// sunlit wall does not. Each keeps a strength and a radius of its own
// (BLOOMS), a little over the house’s quarter, for the fires and the dark it
// is lit by, and 30% down on what they were when the thresholds were 0.78
// to 0.86 (a lit wall glowed then, and the glows were a haze).

import { BLOOM } from '../../../lib/three/bloom';

export const BLOOMS = Object.freeze({
  amonhen: { strength: 0.38, radius: 0.55, threshold: 1 },
  bree: { strength: 0.43, radius: 0.5, threshold: 1 },
  cirithungol: { strength: 0.56, radius: 0.6, threshold: 1 },
  doom: { strength: 0.56, radius: 0.6, threshold: 1 },
  edoras: { strength: 0.42, radius: 0.5, threshold: 1 },
  lorien: { strength: 0.49, radius: 0.6, threshold: 1 },
  marshes: { strength: 0.49, radius: 0.6, threshold: 1 },
  minastirith: { strength: 0.49, radius: 0.5, threshold: 1 },
  moria: { strength: 0.6, radius: 0.6, threshold: 1 },
  orthanc: { strength: 0.6, radius: 0.55, threshold: 1 },
  rivendell: { strength: 0.38, radius: 0.55, threshold: 1 },
  weathertop: { strength: 0.49, radius: 0.55, threshold: 1 },
});

export const LOOK = {
  art: 'scanned',
  tone: 'house',
  bloom: BLOOM,
  why: {
    bloom: 'each town draws at the house threshold of 1 with its own strength and radius (BLOOMS), a little over the house’s for the fires and the dark it is lit by',
  },
};
