// The Death Star’s look (components/worlds/looks.js), for the scenes in
// this folder: the station over the page’s hero (./DeathStar3D.js) and the
// trench run (./Trench3D.js). (Aboard it has its own, in ./inside.)
//
// Its own art: the plating, the trench’s walls, catwalks and turrets and the
// beam are drawn in code, with the X-wing’s model and the game’s TIEs.
//
// The house’s tone: houseOn maps both Neutral at their exposure of 1.05
// times the house’s 1.4 (what ACES lifted mid-grey by), so they are as
// bright as under the ACES they were first lit with. The bloom: each scene
// keeps the strength and the radius it was lit by (BLOOMS) at the house’s
// threshold of 1, so only what is lifted over white glows (the beam, its
// lens, the lasers, the engines, the windows, the fire: each with hot() or
// a colour over 1, as far over 1 as it was over the 0.85 and 0.9 the scenes
// had) and the sunlit hull and the trench’s lit walls do not.

import { BLOOM } from '../../lib/three/bloom';

export const BLOOMS = Object.freeze({
  station: Object.freeze({ strength: 0.55, radius: 0.55, threshold: 1 }),
  trench: Object.freeze({ strength: 0.7, radius: 0.38, threshold: 1 }),
});

export const LOOK = {
  art: 'own',
  tone: 'house',
  bloom: BLOOM,
  why: {
    art: 'drawn in code: the plating, the trench and its catwalks and turrets, the beam; models for the X-wing and the TIEs',
    bloom: 'the station and the trench keep their own strength and radius (BLOOMS) at the house threshold of 1; their emitters are lifted over white with hot()',
  },
};
