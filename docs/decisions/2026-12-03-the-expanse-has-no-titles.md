# The Expanse has no titles: its regions are unnamed, and the open chart is somewhere to fly

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/lib/space/regions.js`, `src/components/universe/{regionOf,jurisdiction}.js`, `chart/{spot,marks,paint}.js`, `chart/NavChart.jsx`, `NavMap.jsx`, `scene.js` (`onSector`)

## Context

The owner, of the universe map: the endless universe still has titles (“the Graveyard and stuff”); it is infinitely large, so there should be none, and you should be able to fly to the places instead.

What was there (#1362, #1375, and [the star chart](2026-11-30-the-nav-map-is-a-star-chart.md)’s “the regions are named across the whole stage”):

- **Every generated region had a made-up name**, “The Dunara Graveyard”, “The Nymn Quiet”, from three lists of syllables and the kind’s noun (`generatedRegion`’s `name`).
- **The nav map wrote them over the plane**: the two regions each way round the ship (`chart/regionMarks.js`), and past 900,000 a lattice of them across the whole stage (`chart/farRegions.js`), each on a wash of its kind’s colour. Pulled out, the chart was a page of titles, none of which could be picked: there was nothing in the Expanse to fly to from far out.
- **The HUD said one on crossing into a sector** (`regionNote`), and the law’s notes named sectors by them (“Wanted ★ in the Varn Rime”).

## Decision

- **A generated region has no name.** `generatedRegion` gives `{ id, kind, danger, richness }`; the syllable lists and the kinds’ nouns are gone. What a region is still shapes what it holds and what happens there (#1391): that is how a pilot learns it, by flying through.
- **The chart writes nothing on the Expanse.** `regionMarks.js` and `farRegions.js` are removed with their washes and the `area` kind. The Core and the seven hand-made neighbourhoods keep their names: they are finite, and they are where the site’s worlds are.
- **The open plane is somewhere to go** (`chart/spot.js`). A click on the chart that lands on no place picks the star system of the sector under the hand: the system on the chart nearest it, of those in that sector, else the sector’s first on the disc’s layer (`E:sx,sz:0`; every sector past the Core’s has 8 to 24 there). It is a generated place like any other, so the card, the sight, the trip times, the hops of a long jump, the link and the arrival are lane 3’s and lane 6b’s, unchanged; till the scene has found it, its row is named for its sector (`spotRow`). A second click there goes.
- **A sector of the Expanse is said by its number**, as the chart’s readout says it: the HUD’s note on crossing a line (“Sector 4, 0, 1”), and the law’s (“Wanted ★ in sector 4, 0, −2”).

## Consequences

- From any zoom, anywhere on the nav map is one click from a course: the far chart is a plane to pick from, not a page to read.
- The pick is a system, not the exact point: close in the nearest lit system of that sector, far out a sector’s first. A point in empty space is still flown to by hand.
- A click in the Core’s own sector picks nothing: its places are hand-made, each with a button.
- Merged with the helm (the same day, `2026-11-30-the-nav-map-is-a-star-chart.md`’s “The real ship, driven”), which also takes a click on the open plane: one click, two meanings by how far. In the ship’s own sector of the plane, and in the Core’s, the ship is driven to the point (`spot.js`’s `spotNear`); a sector further off is a jump, so the click picks its system as above. When the helm is held (on foot, mid-jump, jammed), a click picks wherever there is a system to pick. The systems of the ship’s own sector are picked by their own lights.
- The plane’s pick is a pointer’s; the keyboard’s way to a generated place is still the search (a name, or an id in any spelling).
- The market’s area kinds keep their words (`market/areas.js`’s `AREAS`: “Ship graveyard”, “The Quiet”), read by no screen today. A haven is still said to be lawless where the law is (`CHART_WORDS.law.lawless`): that is a rule, not a title.
- `place.js` keeps its `cover` option, now unused by the nav map.

## Revisit when

- The owner wants a spot in empty space, not a system, as a destination: a point destination through `trips.js` (a hop’s `setOff` already flies to a bare park).
- The market shows an area’s kind on a board: its words are then on a screen, and want the owner’s eye.
