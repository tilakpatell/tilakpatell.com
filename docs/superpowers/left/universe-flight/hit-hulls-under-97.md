# Every ship's parts and hit hulls, what's left

2026-12-15, `src/lib/combat/shipParts.js`:

- **Hit hulls under 97% at their budgets.** `lib/combat/hulls.js`’s grid clustering melts a fighter’s foils, barrels and a glass bubble at 600 triangles: the X-wing fits 77.1%, the cruiser 63.9%, the RV 89.6%, the Falcon 95.2% at 4,000 (`lib/combat/shipParts.js`’s `hull.fit`, `node scripts/hull-fit.mjs`). A reducer that keeps thin parts (each unconnected piece’s own hull, or a simplifier that keeps borders) is the fix; the next kinds of `shipParts.js` (the TIEs, the A-wing and Y-wing, then the corvettes, the capitals and the two fleets) follow the order the space combat lane set.
- **Breaks: tight shapes and the torn insides.** A break's collider and its mass share are the part's box; both become the part's own shape once its hit shape is cut tight to it. `EXPOSED` names the pieces a break shows with no geometry; they come as model files from the orchestrator and are mounted at each break's root.
