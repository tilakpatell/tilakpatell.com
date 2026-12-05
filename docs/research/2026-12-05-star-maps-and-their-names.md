# Star maps and their names: how games and map libraries do it

Date: 2026-12-05. The owner’s ask: architect the nav map again and make it better, fix the labelling, look at other repos and games first, and come back with a concrete way to represent the map, with the 3D ship still driven on it. This note is what the map did, what others do about the same problem, and what this site took; the choice itself is `docs/decisions/2026-12-05-the-nav-map-names-by-groups.md`.

## What the map did, measured

Headless Chromium at 1440 by 900, flying the Falcon, the map opened with M and pulled out a step at a time:

- Opened by the Home system, two of the six stations had names. The rest were lights, and nothing said which.
- The Home system chip put the system half off the stage.
- From far out, the knot of lights at the middle (the Home system and the five wonders round it) had no name at all.
- Every name was the same black pill in the same type: a station, a generated star, a neighbourhood and an event read alike.
- Places high over the plane stood on long stems that crossed one another and other places’ names.
- The scale was a sentence (“A square: 1/10 sector”) about a grid that fades in and out.

## What others do

Read in source unless it says otherwise.

1. **Hide a name by its size on the page; never shrink it till it can’t be read.** FreeOrion hides every system name when zoom times font size is under 10, and clamps the font. Endless Sky and Naev drop names at half zoom.
2. **Fade a tier in over a band of zoom.** Endless Sky ramps a name’s alpha from 0 at zoom 0.5 to 1 at 0.667.
3. **Change what is named, not only how many.** Pioneer names stars close in and only factions (the homeworld’s name and the faction’s) further out.
4. **Change the icon when it gets small.** FreeOrion has a tiny star under 10 px; Sins of a Solar Empire turns ships into icons and then into pips round the planet.
5. **One side for a name, and a dimming order.** Endless Sky, Naev and Pioneer put the name to the right of its dot; Endless Sky draws all but the current and picked names at half strength.
6. **Place by priority, greedily.** MapLibre sorts by importance, tests each box against a grid and places or drops it, with 2 px of padding.
7. **Hold still.** MapLibre fades names over 300 ms, places on a throttle and tries the side a name had last first. Stellarium Web Engine keeps a name unless a more important one overlaps it by more than 8 px.
8. **Try more than one side.** MapLibre’s `text-variable-anchor`; Imhof’s order of sides, and a 2024 study’s (arXiv 2407.11996).
9. **Set an area’s name apart by its type.** Capitals, wide spacing, across the area (Penn State’s GEOG 486). EVE’s players said its region names were too small and too faint.
10. **Cluster what is endless.** Supercluster: a 40 px radius, a badge with the count, which splits as the map comes in.
11. **Drive the ship in a system; aim a reticle at a galaxy.** Mass Effect 3 (a guide, not source).
12. **Say what a ring or a colour means.** Endless Sky draws the range round the player’s system; Starfield’s red stars are never explained (a review).
13. **Leaders, sparingly.** D3-Labeler scores a placement by overlaps, distance and leaders that cross; Penn State’s course: a leader only where a name cannot stand beside its place.

## What this site took

| From | Taken as |
|---|---|
| 3, 10 (Pioneer, Supercluster) | A part of space is its one name and a count while it is small, and every member’s name once it is big: `chart/groups.js`. Never some of each. |
| 1 | Open or closed goes by the group’s size on the page (90 px, or three tenths of a small stage), not by the zoom’s level. |
| 9 | Four classes of type: a part of space in spaced capitals, a place on a plate with its colour, a generated place small and plain, an area wide and faint: `chart/names.js`. |
| 6, 8 | Kept: `chartLabels.js` already places by priority over eight sides. |
| 7 | The side a name had last is tried first (`place.js`’s `prefer`). No fades yet. |
| 13 | A hand-made place with no side free is set off on a leader, away from the crowd, which crosses no name and no dot. |
| 12 | A rule of a round length in the bar, and two rings round the ship with their distances on them. |
| 11 | Kept: the ship is driven with W A S D and a click at every zoom (`chart/helm.js`), which is the owner’s ask. |

Not taken: a cross-fade between tiers (2, 7), an R-tree (the chart has a few dozen names), simulated annealing (too slow to run as the chart is dragged), and a legend panel (the rings say their own distance).

## Sources

Source code: Endless Sky `source/MapPanel.cpp`; Naev `src/map.c`; Pioneer `src/SectorMap.cpp`; FreeOrion `UI/MapWnd.cpp` and `UI/SystemIcon.cpp`; Oolite `src/Core/GuiDisplayGen.m`; MapLibre GL JS `src/symbol/placement.ts` and `collision_index.ts`; Stellarium Web Engine `src/modules/labels.c`; Celestia `src/celengine/render.cpp`.

Repos and docs: `mapbox/supercluster`, `mapbox/polylabel`, `mourner/rbush`, `Geovation/labelgun`, `tinker10/D3-Labeler`, `ofrohn/d3-celestial`, `gbiobob/ED3D-Galaxy-Map`, `vasturiano/three-globe`, deck.gl’s `CollisionFilterExtension`, the MapLibre style spec, Mapbox GL Native’s collision wiki, Cesium’s `Label`.

Cartography: arXiv 2407.11996 (label positions, a user study); the UN’s toponymy course, module S16; Penn State GEOG 486, “Labeling and text”.

Games, from write-ups: Mass Effect 3 (gamerguides.com), Elite Dangerous (gamepressure.com), EVE (wiki.eveuniversity.org and the 2015 dev blog “A map to treasure”), Sins of a Solar Empire (bit-tech.net), Outer Wilds’ ship log (nh.outerwildsmods.com), Starfield (mssv.net).

Not opened, known by search summaries only: EVE’s forum feedback on its labels, and the pieces on Supreme Commander’s strategic zoom. Several game wikis refused the fetch.
