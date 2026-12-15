// The other systems a system's sky can take you to: every one of the films'
// and the charted worlds but the one you're in, and after them the nearest
// of the uncharted (wilds.js), each with the way to it from here
// (systems.js courseTo). The scene picks one with the nose along these
// (systems.js starAhead) and GalaxyView.jsx names the one aimed at. They are
// not drawn: each is a star of the sky's own field (skyStars.js), at its true
// light and colour (the owner, 2026-12-15: "I dont like how the current sky
// highlights our custom planets ive said to remove that multiple times and
// make the sky more natural. If we want to go there we will see the name or
// open the map"). Pure, tested.
//
// The uncharted are handed in (wildsSeen, with wilds.js's wildsNear), not
// looked up here: the sky is borrowed where there's no jumping (the universe
// map's, the Rick and Morty page's), and wilds.js carries the atlas.
//
// SKY_WILDS: { within (grid squares), most }: the uncharted a sky can take you to
// BEACON_MOST: how many systems a sky can take you to
// wildsSeen(sys, wildsNear) → those uncharted, nearest first
// skyOthers(sys, wilds) → the systems, in order
// beaconsOf(sys, wilds) → [{ id, dir: [x, y, z], wild }], in that order: the way to each, nothing drawn

import { SYSTEMS, courseTo } from './systems';

export const SKY_WILDS = Object.freeze({ within: 2.5, most: 24 });
export const BEACON_MOST = SYSTEMS.length + SKY_WILDS.most;

export const wildsSeen = (sys, wildsNear) =>
  wildsNear(sys.pos, SKY_WILDS.within)
    .filter((o) => o.id !== sys.id)
    .slice(0, SKY_WILDS.most);

export const skyOthers = (sys, wilds = []) => [...SYSTEMS.filter((o) => o.id !== sys.id), ...wilds.filter((o) => o.id !== sys.id).slice(0, SKY_WILDS.most)];

export function beaconsOf(sys, wilds = []) {
  return skyOthers(sys, wilds).map((o) => ({ id: o.id, dir: courseTo(sys, o), wild: Boolean(o.wild) }));
}
