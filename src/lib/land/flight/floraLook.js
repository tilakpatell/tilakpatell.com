// A generated planet's growth in the planet's own colours: the kits' trees
// are painted an earthly green and their boulders a grey, and on a planet
// whose meadows are violet they read as props set down from somewhere
// else. A crown wears the accent its ground wears (the colour of the
// land's own growth, ./generated.js's groundLookOf) leaned toward the
// palette's deep, so a wood stands darker than the meadow round it; a
// boulder wears the palette's rock, as the cliffs do (./biomeTint.js).
// The kit recolours a map by its light and shade (lib/three/kit's `tint`,
// `{ recolour }`), so the leaf's own painting is kept. Far off a tree is
// its puff (lib/three/puffs), made from two tones: the crown's, in shade
// and in light. Only a round planet (a generated one, `spec.round`) has a
// look. The 37 authored worlds keep their original kit colours.
//
// Pure: runs in Node and in a worker; the drawing is expanse/flight/kitClutter.js's.
//
//   CROWN_DEEP → how far a crown leans from the ground's accent toward its deep (0…1)
//   CROWN_DEEP, COVER_DEEP → the same for the ground cover's leaves
//   FLORA_MATERIALS[pack] → { leaves, cover, rocks: [material names] }: what a look recolours
//   floraLookOf(spec) → null | { crown: '#rrggbb', cover: '#rrggbb', rock: '#rrggbb',
//     tints: { [pack]: { [material]: { recolour: '#rrggbb' } } },
//     tones: [[r, g, b], [r, g, b]] (linear 0…1: the crown in shade, then in light) }

import { byteOf, linearOf, luma } from '../../colour.js';

export const CROWN_DEEP = 0.35;
// (every leaf the generated trees and cover wear: ./landmarkTables.js's FLORA_TRUNKS and COVER_KIT;
// the cover's own, `Leaves` (plant, fern, clover) and `Grass` (grass.glb), lighter than a crown, the meadow's own colour under the wood)
export const FLORA_MATERIALS = {
  naturemega: {
    leaves: ['Leaves_GiantPine', 'Leaves_NormalTree', 'Leaves_TallThick', 'Leaves_TwistedTree', 'Leaves_Pine', 'Leaves_Birch'],
    cover: ['Leaves', 'Grass'],
    rocks: ['Rocks'],
  },
};
export const COVER_DEEP = 0.12;

const isHex = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
const hexOf = (c) => `#${c.map((v) => byteOf(v).toString(16).padStart(2, '0')).join('')}`;
// (a crown never so dark it is a hole in the picture: a leaf green's shade and no less)
const DARKEST = 0.035;

const looks = new WeakMap();
function make(spec) {
  const p = (spec.ground ?? { palette: spec.palette }).palette ?? {};
  const accent = [p.accent, p.high, p.low].find(isHex);
  const deep = [p.deep, p.low].find(isHex);
  const rock = [p.rock, p.low].find(isHex);
  if (!accent || !deep || !rock) return null;
  const a = linearOf(accent), d = linearOf(deep);
  let crown = a.map((v, i) => v + (d[i] - v) * CROWN_DEEP);
  const l = luma(crown);
  if (l < DARKEST) crown = l > 0 ? crown.map((v) => (v * DARKEST) / l) : [DARKEST, DARKEST, DARKEST];
  const crownHex = hexOf(crown);
  const coverHex = hexOf(a.map((v, i) => v + (d[i] - v) * COVER_DEEP));
  const tints = {};
  for (const [pack, m] of Object.entries(FLORA_MATERIALS)) {
    tints[pack] = {};
    for (const name of m.leaves) tints[pack][name] = { recolour: crownHex };
    for (const name of m.cover ?? []) tints[pack][name] = { recolour: coverHex };
    for (const name of m.rocks) tints[pack][name] = { recolour: rock.toLowerCase() };
  }
  return { crown: crownHex, cover: coverHex, rock: rock.toLowerCase(), tints, tones: [crown.map((v) => v * 0.7), crown.map((v) => Math.min(1, v * 1.25))] };
}

export function floraLookOf(spec) {
  if (!spec?.round) return null;
  if (!looks.has(spec)) looks.set(spec, make(spec));
  return looks.get(spec);
}

// Sunlit blades are warmer than the shaded canopy. Use the same green
// in the blade geometry and in distant pixels containing many plants.
const SPRING = linearOf('#91b740');
export function bladeColour(spec) {
  const look = floraLookOf(spec);
  if (!look) return null;
  const leaf = linearOf(look.cover);
  return hexOf(leaf.map((v, i) => v + .30 * (SPRING[i] - v)));
}
