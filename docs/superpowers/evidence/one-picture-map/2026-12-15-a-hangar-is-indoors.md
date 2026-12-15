# Evidence: a station’s own hangar is indoors to the map’s light (2026-12-15)

With #2548 (the Projects station’s own hangar) and #2563 (the map in the one picture) both on `main`, `scene.js`’s `lights()` took a ship landing in a station’s own hangar to be out in space (`inSpace = !footOn() && !dock.hides()`; in the hangar `dock.indoors()` is true and `dock.hides()` false), and set the ambient and the far-side fill to nought there. The hand-over expected the hangar to go black. It does not: `dock.light()` runs after `lights()` each frame and sets the key, the fill and the ambient for the station again, so the hangar is drawn in its own light either way. What the wrong `inSpace` did reach: the light a crash’s smoke and the pops are drawn in (`smokeLight.ambient`: the faint sky level in space, where the station’s ambient belongs) and the sky’s level handed to the space light. `inSpace` now also checks `dock.indoors()`.

Filmed by `node scripts/home-stations-shots.mjs --tag <before|after> --station projects --quality high --views "" --film --every 20 --size 800x450`, `main` at its tip and with the change, software GL (SwiftShader); nothing measured on a graphics chip.

| picture | the whole frame’s mean, before | after |
| --- | --- | --- |
| `hangar-runin-before.jpg`, `hangar-runin-after.jpg`: the ship at the mouth, the run in | 58, 73, 85 | 79, 87, 94 |
| `hangar-landing-before.jpg`, `hangar-landing-after.jpg`: the ship over pad 01 | 63, 61, 59 | 63, 61, 59 |

Over the pad the two are the same picture. In the run in through the station’s mouth they differ: before, the passage and the ship are washed in a cold blue (the space light’s probe at the sky’s level, which `scene.js` hands it while `inSpace` holds); after, they take the station’s own warm light and the plating’s browns show. The run in is where `dock.indoors()` is true and `dock.hides()` is not.
