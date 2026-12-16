# Every ship's parts, what's left

2026-12-16, `src/lib/combat/shipParts.js` (the five you fly) and `shipPartsFighters.js` (the TIEs, the A-wing, the Y-wing):

- **The next kinds.** The seven capital kinds once the hull table has their lengths (#2857), then the corvettes, the other fighters and the two fleets, each with its budget from `scripts/hull-fit.mjs --find` and held to its class’s `CLASS_PARTS`.
- **Placed by hand.** The Y-wing’s torpedo launcher and the TIE bomber’s bay mouth have no tube drawn: hardpoints. The striker’s two pairs of long barrels along its body (x ±0.155 and ±0.176) are not yet mounts: whether they fire is to be ruled.
- **Breaks: tight shapes and the torn insides.** A break's collider and its mass share are the part's box; both become the part's own shape once its hit shape is cut tight to it. `EXPOSED` names the pieces a break shows with no geometry; they come as model files from the orchestrator and are mounted at each break's root.
