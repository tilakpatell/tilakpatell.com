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
