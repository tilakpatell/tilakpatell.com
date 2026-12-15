# The captain’s Imperial II takes its light from the sky and its own fittings

## Context

The [cut by level](2026-12-14-imperial-cuts-by-level.md) gave the hull an emissive fill while its night side had no sky light. The map now takes a probe and reflections from the sky on every level. The drive controller mistook that extra emissive map for a nozzle and turned the whole ship white. The owner asked for real material and shadow.

## Decision

Use the original viewer mesh and its own material factors for the player and the exterior. The [source record](../../public/models/imperial/README.md) rules out a Battlefront shader graph for this file. Keep fleet selection as it stands. For a close view try the textured lower cut before the distant mesh on Low. The existing loader fits the maps to the device. Reduce the number of repeated pieces in the galleries on Low and Mid, with corresponding transforms, colours and occlusion. Keep the lights, plates and all map slots.

Bake occlusion from both cuts’ common geometry. Reuse the whole-ship shadow and give the tower and deck a second, smaller box lit from the same direction. Keep that depth while the key stays still in the hull frame. Retain the authored emissions and the existing nozzle plume. Give the bay and two port clusters point lights.

## Consequences

The Low close view transfers 4,138,636 bytes for the model instead of 148,676, plus the [occlusion bake](../superpowers/evidence/destroyer-hull/README.md). The lower cut carries the 1,024 px maps, reduced to 512 px on Low. Three more local lights affect the lighting pass. The extra shadow costs one draw when it changes. An unavailable bake leaves the ship flyable.

## Revisit when

Rebake and check the metre anchors after any geometry change. Compare the Low and Ultra [camera sheets](../superpowers/evidence/destroyer-hull/README.md) and remeasure with the supported tablet before raising the instance counts.

## Merged with #2701 and #2697

Two changes lit the same hull: this one and #2701, which landed first. The merge leaves one path in `shipModelsCore.js`'s mount:

- **No light of its own (#2701, kept).** `lightImperial` is no longer called on the flown hull, so it gets no fill and no hidden exhaust. `lightImperial` keeps both guards: `fill: false` where a caller asks (the jump's copy and the map's fleet), and no fill on any `userData.destroyer` root. #2701's measured drop in frame grey (Ultra 93.3 → 39.5 close over the deck) stands, and `destroyerLook.test.js` still holds it.
- **The file's paint and sky (#2701, kept).** The hull goes through the shared `AS_MADE` branch at `ENV` 1, and no longer skips it as this change first did. `destroyer.test.js` now reads the galleries' and casings' factors from the file itself. #2697 moved them into packed maps, so the old 0.64/0.31 and 0.69/0.22 numbers no longer describe the file.
- **Engine light (#2699, won).** Only `Engine core` and `Engine liner` glow, at their authored strength, and they go out when parked. No other Star Destroyer material is ever taken for a throttle-white engine light. #2701 left the bells white, raised with the throttle. Here they keep the file's colours and strengths: 3.6 on the drives, 1.2 on the vanes. The 239 → 94 sunlit sample in the PR was measured against main before #2701. Both changes remove that white. This one also removes it from the bells.
- **Lamps, contact bake and deck shadow (#2699, added).** #2701 left all three to later PRs, so they add to its path without replacing anything.
- **Occlusion.** #2697's packed occlusion texture is baked from the paint's seams, vents and fasteners. `destroyerAO.bin` is contact shade from the geometry (the tower over the deck, the trenches). They work at different scales, so the hull takes both. The bake still matches the new file's vertex and instance counts, because `applyDestroyerAO` checks every row before it attaches. If the two ever darken the same crease twice, the lever is the bake's `uSlAo`, not the texture.
