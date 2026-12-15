# The Imperial II’s paint keeps the file’s own level and colour; a hull too dark is the light’s to answer

## Context

[The paint’s layer](2026-12-15-the-hulls-paint-is-levelled-and-read-at-the-ships-size.md) lifted the file’s albedo by 1.54 (a mean of 0.26 to 0.40, eased under 0.82) and leaned each field of plates ±3 % warm or cool. Both numbers were a session’s, not the owner’s data. The owner, the same day: “if I made it dont change things … make it accurate”. His albedo is his colour.

The finding behind the gain stands: the file was made in his viewer under a key of 5.15, and the map’s key is 2.35, so a plate square to the star gives 0.19 and the hull is under-lit in a scene it was not made for.

## Decision

The gain, its knee and ceiling, and the lean are taken out of `src/lib/three/hullSurface.js`. What stays is the generic layer his brief allowed, every term a multiplier round one: a field’s tone (±10 %, ±5 % within it; their mean is one), grime (up to 16 %), a field’s own roughness, and a hit’s mark. It is switchable (`SURFACE_ON`) and his to refuse.

The hull’s level on the map is to be answered by the map’s light: its key and exposure brought to where his hull reads as it does in his own viewer, as a rule for every ship, measured on other ships so none clips.

## Consequences

Until the map’s light is changed the hull reads as dark as the audit measured it (the sunlit 90th centile near 0.14 linear). The ports, set at half a plate square to the key, are set from the same key and follow it when it moves.

## Revisit when

The map’s key or exposure changes: check the ports’ ratio to the plate again.
