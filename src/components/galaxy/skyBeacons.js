// The other systems' stars in a system's sky, as sky.js draws them, the
// scene picks one with the nose (systems.js starAhead, along these) and
// GalaxyView.jsx names them: every one of the films' and the charted
// worlds but the one you're in, where it is from here (systems.js
// courseTo), the nearer the bigger and brighter; and after them the nearest
// of the uncharted (wilds.js), smaller and dimmer, each in its main star's
// colour. Pure, tested.
//
// The uncharted are handed in (wildsSeen, with wilds.js's wildsNear), not
// looked up here: the sky is borrowed where there's no jumping (the universe
// map's, the Rick and Morty page's), and wilds.js carries the atlas.
//
// SKY_WILDS: { within (grid squares), most }: the uncharted a sky shows
// BEACON_MOST: how many stars a sky can have (its buffers)
// wildsSeen(sys, wildsNear) → the uncharted its sky shows, nearest first
// skyOthers(sys, wilds) → the systems whose stars those are, in order
// beaconsOf(sys, wilds) → [{ id, dir: [x, y, z], size (pixels), color (hex),
//   white (how far toward white), gain (brightness), wild }], in that order

import { SYSTEMS, courseTo, distance } from './systems';

export const SKY_WILDS = Object.freeze({ within: 2.5, most: 24 });
export const BEACON_MOST = SYSTEMS.length + SKY_WILDS.most;

export const wildsSeen = (sys, wildsNear) =>
  wildsNear(sys.pos, SKY_WILDS.within)
    .filter((o) => o.id !== sys.id)
    .slice(0, SKY_WILDS.most);

export const skyOthers = (sys, wilds = []) => [...SYSTEMS.filter((o) => o.id !== sys.id), ...wilds.filter((o) => o.id !== sys.id).slice(0, SKY_WILDS.most)];

export function beaconsOf(sys, wilds = []) {
  return skyOthers(sys, wilds).map((o) => {
    const d = distance(sys, o);
    const many = o.suns.length > 1;
    // (an uncharted one: at most a little smaller and dimmer than the farthest of the rest, and its star's own colour)
    if (o.wild) {
      const near = 1 / (1 + d);
      return { id: o.id, dir: courseTo(sys, o), size: 5 + 4 * near + (many ? 1 : 0), color: o.suns[0].color, white: 0.1, gain: 0.5 + 0.7 * near, wild: true };
    }
    const near = 1 / (1 + d * 0.35);
    return { id: o.id, dir: courseTo(sys, o), size: 9 + 16 * near + (many ? 3 : 0), color: o.suns[0].color, white: 0.25, gain: 1.1 + 2.4 * near, wild: false };
  });
}
