# Rick’s space cruiser

The player’s ship supplies both the exterior and the [pilot’s view](../architecture/universe-flight.md#the-ship-in-flight). High and Ultra load `public/games/meshy/cruiser.glb`. Mid and Low load `public/games/meshy/cruiser.lo.glb` with the same geometry and smaller maps. The simpler `public/games/meshy/saucer.glb` serves traffic and other pilots. The game reads the maps from the GLBs and makes no requests to a texture service.

The [shared texture policy](../decisions/2026-12-14-native-texture-detail.md) determines which maps fit the device. The [asset measurements](../superpowers/evidence/crewed-ships/README.md#the-cruiser-and-its-crew-2026-12-14) distinguish file size, estimated memory and the first visit to a world.

## Materials

The ship uses three surfaces adapted from Poly Haven. Their [CC0 1.0 licence](https://polyhaven.com/license) covers the source textures. The model credits are in `public/games/credits.json`.

| Surface | Source | High and Ultra | Mid and Low | Traffic |
| --- | --- | --- | --- | --- |
| Weathered hull panels | [Green Metal Rust](https://polyhaven.com/a/green_metal_rust) | 8,192 / 4,096 | 1,024 / 1,024 | 512 / — |
| Seat upholstery | [Brown Leather](https://polyhaven.com/a/brown_leather) | 4,096 / 4,096 | 1,024 / 1,024 | 256 / — |
| Cabin floor | [Metal Plate](https://polyhaven.com/a/metal_plate) | 4,096 / 4,096 | 512 / 512 | — |

Each pair gives the colour and normal map widths in pixels before any device reduction. These are the embedded WebP dimensions reported by `inspect` in `scripts/ai-e2e/assets/glb.mjs`. All three files use quantised geometry and meshopt compression. Keep the `Cabin_` mesh names on export. The [cockpit loader](../../src/components/cockpit/vehicles/cruiserDeck.js) uses them to recognise a ship with a fitted interior.

## Visual references

The [open door in The Whirly Dirly Conspiracy](https://www.tvmaze.com/episodes/1264543/rick-and-morty-3x05-the-whirly-dirly-conspiracy) shows the slope of the skirt, the round lamps, the tyres and the seat height relative to the canopy rim. [Keep Summer Safe](https://www.adultswim.com/videos/rick-and-morty/keep-summer-safe) shows the worn upholstery and salvaged door fittings close up. [Rick Potion #9](https://www.tvmaze.com/episodes/14313/rick-and-morty-1x06-rick-potion-9) shows the driver on the viewer’s right when looking at the nose. These stills served as references only.
