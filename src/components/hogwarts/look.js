// Hogwarts' look (components/worlds/looks.js): the house's scanned look,
// the kit's models and the CC0 sets on the house shade, under the house
// tone and the house bloom: the castle's windows, the lanterns and the moon
// are lifted over its threshold, so they halo and the lit stone doesn't.
// By day the bloom is the house's to the number; after dark it goes over to
// `nightBloom` as the eye opens (rules/clock.js's glowAt, set a frame at a
// time by module.js), since the line is drawn before the exposure and a
// pane kept to a candle's amber under the night's open eye would have no
// halo: its line at three tenths (a lit pane, a lantern, the moon and the
// bright stars are over it, a moonlit wall is a sixth), its halo wider, as
// a light in the dark has it.

import { BLOOM } from '../../lib/three/bloom';

export const LOOK = {
  art: 'scanned',
  tone: 'house',
  bloom: BLOOM,
  nightBloom: { ...BLOOM, threshold: 0.3, strength: 0.9 },
  why: { art: 'A Highland night drawn as the films light it: the kit’s pines and rocks and the castle’s stone on the house shade, the warmth all in the windows and the lanterns.' },
};
