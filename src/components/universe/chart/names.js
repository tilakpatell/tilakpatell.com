// The classes a name on the nav map's chart is set in, and how wide each is
// drawn (docs/decisions/2026-12-05-the-nav-map-names-by-groups.md). A chart
// with every name on the same black plate reads as a pile of words: a star
// system the generator made weighed as much as the Home system. So a name
// says what it is by its type before it's read: a part of space (the Core, a
// neighbourhood) in spaced capitals with what's in it beside it; a place of
// the portfolio's on a plate, its colour at its edge; a generated place
// small and plain on the sky; an area of the Expanse wide and faint, lying
// across it; what moves in its own colour. Pure: navmap.css sets each class
// in the same numbers (a test holds them together), NavChart.jsx lays the
// names out by widthOf.
//
// TYPE: class → { rem (its size), weight, track (letter-spacing, em), upper,
//   pad (its box's padding, both sides, px) }
// SUB: the type of what's in a part of space, beside its name
// classOf(mark) → 'area' | 'group' | 'live' | 'gen' | 'place'
// shownText(mark) → its name as it's drawn (capitals where its class has them)
// widthOf(mark, { caption, toward, root, text }) → its name's box, in px:
//   `text(t, type)` the browser's measure of t in that type (a guess without
//   one), `root` the page's rem, `caption` a part of space's name with
//   nothing beside it, `toward` one held at the stage's edge, with the arrow
//   that says which way it lies (TOWARD px of it)

import { parseSpaceId } from '../../../lib/space/address';
import { glyphsOf } from './clear';

export const TYPE = Object.freeze({
  place: Object.freeze({ rem: 0.75, weight: 550, track: 0, upper: false, pad: 14 }),
  gen: Object.freeze({ rem: 0.7, weight: 400, track: 0.01, upper: false, pad: 8 }),
  group: Object.freeze({ rem: 0.7, weight: 700, track: 0.14, upper: true, pad: 12 }),
  area: Object.freeze({ rem: 0.7, weight: 500, track: 0.26, upper: true, pad: 10 }),
  live: Object.freeze({ rem: 0.72, weight: 500, track: 0, upper: false, pad: 10 }),
});
export const SUB = Object.freeze({ rem: 0.7, weight: 400, track: 0, upper: false, gap: 6 });
export const TOWARD = 15; // (navmap.css's .navmap-toward: an arrow 9 px wide and its 6 px gap)

const LIVE = new Set(['pilot', 'fight', 'traffic', 'event', 'came', 'wake', 'hunter']); // (the Maw's wake's name too: chart/wake.js; the hunters after you)
export function classOf(mark) {
  if (mark.kind === 'area') return 'area';
  if (mark.kind === 'region') return 'group';
  if (LIVE.has(mark.kind)) return 'live';
  if (mark.generated === true || parseSpaceId(mark.id) !== null) return 'gen';
  return 'place';
}

export const shownText = (mark) => (TYPE[classOf(mark)].upper ? (mark.name ?? '').toUpperCase() : (mark.name ?? ''));

// (with no canvas to measure by: a letter is about 0.56 of its size wide, a capital 0.66)
const guess = (t, type, root) => t.length * type.rem * root * (type.upper ? 0.66 : 0.56);
export function widthOf(mark, { caption = false, toward = false, root = 16, text = null } = {}) {
  const type = TYPE[classOf(mark)];
  const run = (t, ty) => (t ? (text ? text(t, ty) : guess(t, ty, root)) + t.length * ty.track * ty.rem * root : 0);
  let w = run(shownText(mark), type);
  const glyphs = glyphsOf(mark);
  if (glyphs) w += run(` ${glyphs}`, type);
  if (mark.kind === 'region' && !caption && !toward && mark.sub) w += SUB.gap + run(mark.sub, SUB);
  return Math.ceil(w) + type.pad + (toward ? TOWARD : 0);
}
