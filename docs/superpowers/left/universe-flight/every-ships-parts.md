# Every ship's parts, what's left

2026-12-15, `src/lib/combat/shipParts.js`:

- **The next kinds.** `shipParts.js`’s rows for the TIEs, the A-wing and Y-wing, then the corvettes, the capitals and the two fleets, each with its budget from `scripts/hull-fit.mjs --find`; each class’s required part kinds from `lib/combat/flight/classes.js` once it lands, a test failing a ship that lacks one.
- **Breaks: tight shapes and the torn insides.** A break's collider and its mass share are the part's box; both become the part's own shape once its hit shape is cut tight to it. `EXPOSED` names the pieces a break shows with no geometry; they come as model files from the orchestrator and are mounted at each break's root.
