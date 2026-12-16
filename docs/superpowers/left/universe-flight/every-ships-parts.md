# Every ship's parts, what's left

2026-12-16, `src/lib/combat/shipParts.js` (the five you fly), `shipPartsFighters.js` (the TIEs, the A-wing, the Y-wing) and `shipPartsCapitals.js` (the seven capitals):

- **The next kinds.** The Star Destroyer’s own row in sections like the seven capitals’; then the other corvettes and capitals, the other fighters and the two fleets, each with its budget from `scripts/hull-fit.mjs --find` and held to its class’s `CLASS_PARTS`.
- **Capitals by hand.** On the single-mesh capitals (Munificent, Providence, Interdictor, Hammerhead) and the Acclamator, the batteries, shields, sensors, tractor and hangars are placed by hand; the Interdictor’s four gravity-well domes are not distinct in its mesh (its two risers stand for them, as sensors). Sections are cut at thirds of the length, not at the hull’s own joins: a mesh remade with its sections as nodes would give the true joins. Re-measure a row when the ship-models lane remakes its mesh (the Lucrehulk is among the first).
- **Placed by hand.** The Y-wing’s torpedo launcher and the TIE bomber’s bay mouth have no tube drawn: hardpoints. The striker’s two pairs of long barrels along its body (x ±0.155 and ±0.176) are not yet mounts: whether they fire is to be ruled.
- **Breaks: tight shapes and the torn insides.** A break's collider and its mass share are the part's box; both become the part's own shape once its hit shape is cut tight to it. `EXPOSED` names the pieces a break shows with no geometry; they come as model files from the orchestrator and are mounted at each break's root.
