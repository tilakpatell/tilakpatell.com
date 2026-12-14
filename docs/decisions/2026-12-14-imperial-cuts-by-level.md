# The Imperial fleet takes its cut from the detail level, and nothing else is drawn

## Context

[One Imperial fleet](2026-12-14-one-imperial-fleet.md) gave the Star Destroyer’s 8,192 px hull map to every detail setting, which the [texture policy](2026-12-14-native-texture-detail.md) of the same day forbids: Low keeps no model map over 512 px and Mid none over 1,024, and that one map is about 341 MiB decoded. The first pull request also left the old models in `public/` and in the galaxy’s catalogue, flew ships built in code until a file arrived, and hit the new hulls on the old ones’ shapes. The owner asked that no old Imperial model stay reachable outside Battlefront.

## Decision

`imperialHull(kind, range, level)` in `src/lib/three/imperial.js` picks the file, and is the only place that names one.

| Level | Star Destroyer, close | TIE, close | Far off |
| --- | --- | --- | --- |
| Ultra, High | `star-destroyer.glb`, the 8K master | `tie-*.glb` | `*.far.glb` |
| Mid | `star-destroyer.lo.glb`, the same mesh at 1,024 px | `tie-*.far.glb` | `*.far.glb` |
| Low | `star-destroyer.far.glb` | `tie-*.far.glb` | `*.far.glb` |

The files keep the site’s suffixes, so the shared loader swaps in the `.lo.glb` and an install tags it by level without a rule of their own. The hull also carries a fill of its own in flight (`lightImperial`, an emissive shaded by its paint map): the viewer lights the ship with a 5.15 sun, a rim, a bounce and a sky, where a flight scene has one 2.2 key and a 0.32 ambient, which left every face turned from the key near black. The viewer keeps its studio values. An Imperial ship is never drawn built in code while its file is on its way: a slot, a rack or a patrol waits empty for the far mesh, and the built hull is shown only when the file never comes. Each of the seven kinds has a hit shape made from its own model (`scripts/bf2017-hulls.mjs`, a site hull). The old files, their credits, manifest rows, far copies and the importer rows that wrote them are gone.

## Consequences

Low and Mid fetch no master: `src/lib/three/imperial.test.js` holds every level’s file to its map ceiling and to 25 MiB. A system’s arrival in the galaxy is 1.23 MB on Low, 5.36 MB on Mid and 13.18 MB on High and Ultra, where the game’s kit took 3.76 and 29.1 MB (`src/components/galaxy/models.test.js`). Mid rises past its old 4 MB ceiling to one of 6: the Star Destroyer’s own mesh is 3.5 MB of the 4.14 MB cut, and a tablet flies beside it. A Mid tablet sees the fighters’ single mesh up close, with no cockpit glass or panel maps. A visitor on a slow link sees an empty rack or a late squadron where a built stand-in used to fly. The builders stay in the code as that last resort and for the kinds that borrow them. The published copies of the removed files stay in the bucket under their hashes, named by nothing.

## Revisit when

A flight scene gains a rim, a second light or an environment of its own: the hull’s fill should then fall, or go. A tablet is measured holding its frame time with the fighters’ masters, which have only 512 px maps: Mid could then take them. Recheck the engine centres and regenerate the seven hulls when a model is re-exported.
