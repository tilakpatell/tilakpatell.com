# The Imperial II’s hull is brightened to match the owner’s viewer, by a gain worked out from the scene’s light

## Context

[The paint keeps the file’s level](2026-12-15-the-hulls-paint-keeps-the-files-level.md) took a session’s gain off the owner’s albedo and left the dark hull to the map’s light. Looking at that light showed it could not answer. The map’s exposure is `ASTRA.exposure / (key / π)` (`lib/three/filmTone.js`): the key’s number cancels, and a white face square to its star reads 0.84 whatever the key, on the owner’s word (“like Astra”, one exposure everywhere). His hull’s albedo is 0.26 on the mean, so a plate square to the star reads 0.22: a mid-dark grey, which the frames from his own chip confirmed (the sunlit 90th centile 0.14 to 0.17). In his viewer, where he made it, a white face read 5.15 / π = 1.64 and that plate about 0.45, a stop brighter.

He was given three ways: leave both rules and have a dark steel ship; a level on this hull alone; or the whole map’s exposure up a stop. The owner, 2026-12-15: “brighten just the hull to match my viewer make it dyanmic”.

## Decision

The hull’s level is a ratio, not a number: what a white face read in his viewer over what it reads in the scene drawing the hull (`lib/three/hullLevel.js`’s `paintGain`). On the map and in the tour that is 1.64 / 0.84 = 1.95. A scene hands in its own white, and may hand in a new one as its exposure moves (`setHullLight`): a live uniform a hull. A scene as bright as his viewer gives a gain of one; none goes under one or over 2.5.

Only the level moves. The hue is the file’s (his greyscale map by his cool factor), the gain is straight to 0.6 and eased under 0.82 so no texel passes white paint, and it is on `Painted alloy` and `Drive casings` of this hull alone. The ports keep their share: half of the brightened plate.

## Consequences

His mean plate reads 0.51 by 0.84 on the map, what it read in his viewer. Where the layer is not drawn (the galaxy’s fleet and the surface, node scenes, till the layer has a node twin) the hull keeps the file’s level and is a stop darker than the flown one. The map’s meter stops the exposure down near a sun for everything at once; the hull is not made to chase that, so it dims with the rest.

## Revisit when

He has seen it on his chip beside his viewer. Also when a scene gains an exposure of its own, or the layer its node twin.
