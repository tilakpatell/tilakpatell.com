# The Star Destroyer’s hull outside: what is left of the nine

2026-12-15. The audit named nine causes of the washed hull (the numbers are in [the record](../../landed/universe-flight/2026-12-15-the-star-destroyers-paint-is-levelled-and-read-at-its-size.md)); the owner: “fix all nine causes and make it accurate”. Done: 5, the ports (#2733). In a draft till its picture is judged: 2, 3 and 4, the paint (#2740), and the same on the galaxy’s fleet (#2742). Left:

- **The picture on a chip.** Two runs of `scripts/destroyer-hull-measure.mjs` were asked of the owner’s desktop at Ultra, 3,840 px (Actions runs 49633648472, main’s hull; 49634830987, #2740’s). Judge the seven views against the bar: the sunlit plate’s 90th centile 0.30 to 0.40 linear, under 2 % clipped, saturation under 0.06 on the lit side, the fields reading at range without speckle. Set `SURFACE`’s gain and depths by them; then Low.
- **1 and 8, the key edge-on.** The star lies in the map’s plane and every ship flies level in it, so a deck gets cos ≈ 0 (the deck’s median 0.007 close up) and shadows are streaks. A scene decision for the map’s lane, for every ship: the measurement and the options are in the audit; no decision file is written yet.
- **3, the shade.** Navy and flat: the map’s second light (0.23, 0.31, 0.79) and the probe’s level beside the home world (`components/universe/lighting.js`, `spaceLight.js`, the light lane’s). Earthshine is near white.
- **6, the engine discs.** The engines lane’s (`claude/engines-glow`); confirm in the sheet.
- **7, Low.** #2699 moved the flown hull to the textured cut on Low; its 512 px shadow over 2,030 m is 4 m a texel. The fleet’s Destroyer on Low is still the far mesh at any range (`lib/three/imperial.js`’s `imperialHull`).
- **9, the cyan strip** along one deck edge at Ultra: not traced.
- **The fleet’s fill** ([its line](../galaxy/the-galaxys-imperial-hulls-still-carry-a-fill.md)), the hold in a planet’s air, and the tour’s outside: none measured.
- **Accuracy**, judged in words and numbers against reference: the hull’s grey, plate against trench, how specular the plates are, the tower, the detail bands.
- **Turrets.** `turretAt` is null: the file’s guns are part of its one hull mesh. Tracking and recoil need the model re-exported with its guns as nodes of their own (the owner’s file; not a thing to model here).
- **Lights that light the hull** beyond `lightDestroyer`’s three lamps. (The node renderer’s twin of the paint’s layer is `lib/three/hullSurfaceNodes.js`.)
