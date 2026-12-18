# The hull's paint is aimed at a photograph's level, not the owner's viewer's

## Context

[The hull is brightened to the owner's viewer](2026-12-15-the-hull-is-brightened-to-the-owners-viewer-by-the-scenes-light.md) set `src/lib/three/hullLevel.js`'s gain from each scene's white toward his viewer's (1.64): 1.95 on the map, while the map's key met the hull edge on. Since the system's tilt (#3121, 2026-12-17) the key meets the deck square on. At 1.95 the sunlit deck read as chalk: in `scripts/destroyer-hull-measure.mjs`'s `sun` view (High, software GL, `main` at 72fb1a3d5) the hull's lit median was 0.547 and its p90 0.666, where a photograph of pale painted steel in hard sun puts the lit plate at 0.30 to 0.40. Asked whether to keep his viewer's level or bring the deck to 0.30–0.40 (#3001, 7797418781), the owner said: "Do whatever you need to" (7797877058).

## Decision

The gain keeps its mechanism, worked out from each scene's white, and aims at `PHOTO.white`, 0.88: the white at which his mean paint square to the key reads as pale painted steel in hard sun. The lit p90 goes with the gain, so this puts it near 0.36. His viewer's white stays in the file as `VIEWER`, the record of what was aimed at. On the map the gain is 1.05, where it was 1.95.

## Consequences

Only the hull's level changes, in every scene that hands it a white: the map, the galaxy and the tour's outside each hand 0.84, and the galaxy's surface hands `(exposureOf(site) * sun.intensity) / Math.PI`. A scene whose key still grazes the hull now shows it dimmer, as a photograph would. The paint's hue and its tone layers are untouched.

## Revisit when

The RTX 5090's frames show the sunlit deck outside 0.30–0.40, or the owner asks for his viewer's level again.
