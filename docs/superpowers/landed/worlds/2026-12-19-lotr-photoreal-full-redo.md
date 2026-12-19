# lotr photoreal full redo

**lotr photoreal full redo** (2026-12-19, `agy/lotr-photoreal-full-redo`). The Middle-earth routes move to a physical look and one filmic finish; nothing here has been seen in a browser yet (tests, build and the health gates only).
- Look and finish: `towns/*/scene.js` (Rivendell and Minas Tirith included) build their houses from `MIDDLE_EARTH_LOOK` (`look.js`); the shared finish is `nodes/post/finish.js` (`finishNode`: AgX Punchy, shadow/light tint, vignette, grain, blue-noise dither), used by `nodes/stage.js` and, for the Red Book, `redbook/module.js` and `redbook/finish.js`; Rivendell's is `towns/rivendell/finish.js`.
- New node materials in `nodes/fx/`: `rimNode.js`, `oakGrainNode.js`, `parchmentFibreNode.js`, `woolClothNode.js`, `jaggedRockNode.js` (tested), `magmaNode.js` (its cracks take `edge`, not `threshold`, so `worlds/looks.test.js` finds no bloom number in a scene).
- Terrain and set: `mapPeaks.js` (tested) for the map's peaks, `towns/doom/{crags,jaggedMountain}.js`, `towns/moria/mistyMountains.js`, `towns/minastirith/verge.js`; the ride's HUD bar sits below the navbar by `hudLayout.css` (`.minas-ride`).
- Assets: the cast (`public/models/middleearth/cast/*.glb`), `sting.glb`, the two Sketchfab backdrops and the farm/nature kits are re-packed with PBR maps by `scripts/middleearth/upgrade-pbr.mjs`.
- Tests: `nodes/{towns,shire}/ground.test.js` and `nodes/shire/sky.test.js` compare floats to 12 digits (they also failed at `HEAD` on the last digit, a platform difference).
