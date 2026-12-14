# Rick’s space cruiser

The player’s ship supplies both the exterior and the [pilot’s view](../architecture/universe-flight.md#the-ship-in-flight). High and Ultra load `public/games/meshy/cruiser.glb` and its original 8K colour map, `public/games/meshy/cruiser-hq.webp`. Keep these two files together. The model uses a relative URI and the install packs use the `-hq` suffix to include that texture only at the levels that need it. Mid and Low load `public/games/meshy/cruiser.lo.glb` with the same geometry and smaller maps. Another pilot flying beside you is drawn only when near and wears the same files you do: `cruiser.glb` on High and Ultra, `cruiser.lo.glb` on Mid and Low. The simpler `public/games/meshy/saucer.glb` serves distant traffic. All other maps are embedded. No texture service is needed.

The [shared texture policy](../decisions/2026-12-14-native-texture-detail.md) determines which maps fit the device. The [asset measurements](../superpowers/evidence/crewed-ships/README.md#the-cruiser-and-its-crew-2026-12-14) distinguish file size, estimated memory and the first visit to a world.

The Curve install lists both crew members, the clips for sitting and facing forward, and the two reactions. Keep the list in `src/components/curve/pack.js` in step with `cruiser3dCore.js`. The loader lives outside the folders the pack checker scans. The C-137 install includes those files and the landing art. The service worker can answer requests for installed pictures under `/art/curve/` from the current pack.

## Materials

The ship uses three surfaces adapted from Poly Haven. Their [CC0 1.0 licence](https://polyhaven.com/license) covers the source textures. The model credits are in `public/games/credits.json`.

| Surface | Source | High and Ultra | Mid and Low | Traffic |
| --- | --- | --- | --- | --- |
| Weathered hull panels | [Green Metal Rust](https://polyhaven.com/a/green_metal_rust) | 8,192 / 4,096 | 1,024 / 1,024 | 512 / — |
| Seat upholstery | [Brown Leather](https://polyhaven.com/a/brown_leather) | 4,096 / 4,096 | 1,024 / 1,024 | 256 / — |
| Cabin floor | [Metal Plate](https://polyhaven.com/a/metal_plate) | 4,096 / 4,096 | 512 / 512 | — |

Each pair gives the colour and normal map widths in pixels before any device reduction. These are the WebP dimensions reported by `inspect` in `scripts/ai-e2e/assets/glb.mjs`. All three files use quantised geometry and meshopt compression. Keep the `Cabin_` mesh names on export. The [cockpit loader](../../src/components/cockpit/vehicles/cruiserDeck.js) uses them to recognise a ship with a fitted interior.

## Visual references

The [open door in The Whirly Dirly Conspiracy](https://www.tvmaze.com/episodes/1264543/rick-and-morty-3x05-the-whirly-dirly-conspiracy) shows the slope of the skirt, the round lamps, the tyres and the seat height relative to the canopy rim. [Keep Summer Safe](https://www.adultswim.com/videos/rick-and-morty/keep-summer-safe) shows the worn upholstery and salvaged door fittings close up. [Rick Potion #9](https://www.tvmaze.com/episodes/14313/rick-and-morty-1x06-rick-potion-9) shows the driver on the viewer’s right when looking at the nose. These stills served as references only.

## Exhaust and stills

The file `public/games/meshy/cruiser-plasma.bin` is the gallery’s original 2,087,232-byte Blender export. Each bell has its own outer sheath, core and 149 sparks. The white centre, cyan filaments and purple ends come from the original per-vertex radiance. The shader in `src/components/rickmorty/cruiserPlasma.js` moves hot spots along the flow, varies the filament positions and advances each spark as a unit. The plasma shortens at idle and widens on boost. Zero engine power hides the whole group.

Each of the six mesh records starts with three little-endian unsigned 32-bit values giving vertex count, index count and spark flag. A float32 gives the bell’s original horizontal position. Two float32 triples per vertex follow in separate arrays, first positions and then linear RGB radiance. Unsigned 16-bit triangle indices close each record. Keep values above one when exporting. The loader rebuilds the normals for the view-dependent brightness.

`shipExhaust.js` mounts the jets in the pivot’s local coordinates after fitting the hull. The map and Curve use the mounted ship’s positive Z stern. The page flight and the ship on the street use the original negative Z stern. When the six layers are ready the shared flame gives way to the sculpted ones. A failed load leaves the ordinary flight effect in place. Switching ships disposes the old layers and ignores late arrivals. At Ultra in Chromium the lit ship with both seated actors took 69 draws and 372,725 triangles. With the six exhaust meshes it took 75 draws and 486,597 triangles. These are isolated scene measurements.

The transparent landing cutout in `public/art/curve/ship-cruiser.webp` also covers the page while its 3D view starts. The rear view in `public/menu/ships/cruiser.webp` appears in the ship menu and loading card. Both use the same Blender scene. Preserve the forward direction of the cutout and the dark backing for the menu’s screen blend.
