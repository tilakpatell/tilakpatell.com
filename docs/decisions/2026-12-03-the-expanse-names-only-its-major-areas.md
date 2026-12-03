# The Expanse names only its major areas, and the open chart is somewhere to fly

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/lib/space/regions.js`, `src/components/universe/{regionOf,jurisdiction}.js`, `chart/{areaMarks,spot,marks,paint}.js`, `chart/NavChart.jsx`, `NavMap.jsx`, `scene.js` (`onSector`)

## Context

The owner, of the universe map: the endless universe still has titles (“the Graveyard and stuff”); it is infinitely large, and you should be able to fly to the places instead. Then, the same day, once every title was gone: areas can be named, just not so often and so cluttered; only major areas, and worlds.

What was there (#1362, #1375, and [the star chart](2026-11-30-the-nav-map-is-a-star-chart.md)’s “the regions are named across the whole stage”):

- **Every generated region had a made-up name**, “The Dunara Graveyard”, “The Nymn Quiet”, one for each 3 × 3 sectors.
- **The nav map wrote them over the plane**: the two regions each way round the ship (`chart/regionMarks.js`), and past 900,000 a lattice of them across the whole stage (`chart/farRegions.js`). Pulled out, the chart was a page of titles, none of which could be picked: there was nothing in the Expanse to fly to from far out.
- **The HUD said one on crossing into every sector** (`regionNote`), and the law’s notes named sectors by them.

The first pass (#1429) removed every name. This entry is that decision as it stands after the owner’s second word.

## Decision

- **Only a major area has a name.** Space is in blocks of `MAJOR.block` (6) regions a side, 18 sectors, and in each the one region that stands out most carries a name (`isMajor`); the other 35 have none. Which one is a roll weighed by its kind’s `note`, so a forge is named over seven times as readily as a stretch of the Quiet, and every kind is named somewhere. `generatedRegion` gives `name` only for those.
- **The chart shows a few of them at any zoom** (`chart/areaMarks.js`). Close in (under 150,000) it names none: a region is wider than the stage. From there out it names each block’s, then one of each four blocks, then one of each four of those (`majorOf`: a quadtree’s pick, so what is named from far off is named close in too): about four across the stage’s middle, whatever the range. Each is a faint wash of its kind’s colour and a name in it. It hides no place under it, and gives way to the Core’s and the neighbourhoods’ names.
- **The open plane is somewhere to go** (`chart/spot.js`). A click on the chart that lands on no place picks the star system of the sector under the hand: the system on the chart nearest it, of those in that sector, else the sector’s first on the disc’s layer (`E:sx,sz:0`). It is a generated place like any other, so the card, the sight, the trip times, the hops of a long jump, the link and the arrival are unchanged; till the scene has found it, its row is named for its sector (`spotRow`). A second click there goes. **A major area’s name is a button** that picks the system at its middle the same way.
- **The HUD names a major area once, on the way in** (“The Wyrx Graveyard · Sector 40, 0, −77”), and its sectors by their numbers after that, as it does all the unnamed space (`regionNote(key, from)`). The law’s notes say a sector by its number everywhere (“Wanted ★ in sector 4, 0, −2”).

## Consequences

- A name out there is rare enough to be a place: one in 36 regions, a handful on the chart at once, each one click from a course.
- From any zoom, anywhere on the nav map is one click from a course.
- The pick is a system, not the exact point: close in the nearest lit system of that sector, far out a sector’s first. A point in empty space is still flown to by hand.
- Merged with the helm (the same day, `2026-11-30-the-nav-map-is-a-star-chart.md`’s “The real ship, driven”), which also takes a click on the open plane: one click, two meanings by how far. In the ship’s own sector of the plane, and in the Core’s, the ship is driven to the point (`spot.js`’s `spotNear`); a sector further off is a jump, so the click picks its system as above. When the helm is held (on foot, mid-jump, jammed), a click picks wherever there is a system to pick. The systems of the ship’s own sector are picked by their own lights. A major area’s name follows the same rule: its middle is a click there.
- The plane’s pick is a pointer’s; a major area’s name is a button, so the keyboard reaches those, and the search reaches any generated place.
- Names are made up from syllables, so two far apart can match. Nothing looks one up by name.
- The naming is one more salt of a region’s own hash: what a sector generates is unchanged.

## Revisit when

- The owner wants more or fewer names: `MAJOR.block` (how rare a name is in the world) and `AREAS.most` (how many the chart shows across the stage).
- The owner wants a spot in empty space, not a system, as a destination: a point destination through `trips.js` (a hop’s `setOff` already flies to a bare park).
- The market shows an area’s kind on a board: its words are then on a screen, and want the owner’s eye.
