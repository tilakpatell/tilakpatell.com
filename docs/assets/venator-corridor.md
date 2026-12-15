# The corridor kit

The Star Destroyer’s deck you walk as Vader is built from one third-party kit, a set of corridor pieces from a Republic cruiser. The owner supplied it on 2026-12-14 for the ship’s inside. The deck keeps the artist’s paint scheme, lighting and floor polish. The bridge lobby and eight side rooms use copies of its pieces. The ship tour and the walk from flight share this deck.

## The kit

- **Model** “Star Wars: The Clone Wars: Venator Prefab” by ShineyFX: [the model on Sketchfab](https://sketchfab.com/3d-models/star-wars-the-clone-wars-venator-prefab-8a1e1760391c4ac6a50373c2bf5efa2e) · [the author](https://sketchfab.com/ShineyFX).
- **Licence** [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/): the credit is required, and is `venator-corridor` in `src/data/modelCredits.json`, shown with the universe map’s other credits and in `CREDITS.md`.
- **Changes** include WebP compression, geometry quantised and packed with meshoptimizer and a new 4,096 px colour finish on High and Ultra. Star Wars and the Venator’s design belong to Lucasfilm.
- **A Republic cruiser’s corridor, on an Imperial ship.** The Venator is the Star Destroyer’s forerunner and its corridors are close in style. The kit retains its cool grey paint and warm white light strips.

## The file

High and Ultra fetch `public/models/galaxy/kits/venator-corridor.glb` on the way below and release it on the way back up. The 7,231,848 byte kit has 294,322 triangles in 158 placed pieces of 59 meshes. Four materials cover the wall panels, the large door, the small door with its wall lights and the floor. Each has tangents, 4,096 × 4,096 colour and the artist’s 2,048 × 2,048 normal and metallic-roughness maps. The lights retain their 2,048 × 2,048 emission map and strength of 3.29. Mid and Low keep `venator-corridor.lo.glb`, the same meshes and 1,024 px maps in 2,731,952 bytes, listed in `src/lib/three/lighterCuts.js`.

## Making the colour maps

Run `node scripts/corridor-finish.mjs <source.glb>` from the repository root. Use a separate copy of the original 5,657,436 byte `venator-corridor.glb` from 2026-12-14. The script verifies its SHA-256 digest before replacing the High and Ultra file.

The original 2,048 px paint supplies the plating, markings and joints. The bake draws fine strokes at 4,096 px along the sheet metal, with their contrast following the original metal and roughness channels. It picks out chips on bright rims and draws groups of short drag marks across the floor, wrapping them at tile edges. The lighting mask keeps the brushwork off the diffusers. The nine data and light maps stay byte-identical, as do the decoded mesh attributes. The four larger colour maps add 1,574,412 bytes on the wire and an estimated 256 MiB with RGBA8 textures and mipmaps.

## The pieces

The set is laid out by its author as a preview, at a person’s scale, 31.2 by 2.8 by 15.7 m:

| piece | how many | what it is |
| --- | ---: | --- |
| `WallPanel…` | 61 of 37 meshes | a wall panel, 0.757 m wide and 2.58 m tall; six are thick ribs |
| `VenatorLights…` | 16 of 12 | a wall panel with a tall lit strip let into it |
| `VenatorLight…` | 50 of 2 | a roof bar across the passage, lit along its underside; one over every panel |
| `VenatorPipe` | 8 of 1 | a pipe up the wall |
| `Small_DoorFrame…`, `Venator_Door…` | 8 and 8 of 1 each | a small door’s frame, three panels wide, and its leaf |
| `LargeDoorFrame…`, `L_Door_Part…` | 5 and 10 of 1 and 2 | a bulkhead’s frame across the passage and its two leaves, four pairs drawn back and one shut |
| `LargeDoor_End…` | 3 of 1 | an end wall |
| `pPlane28`, `pPlane29` | 2 | the two decks |

## How the deck is made from it

`src/components/universe/aboard/destroyer.js` says it, and `kitScene.js` draws it ([the architecture entry](../architecture/universe-space.md)):

- The set as it came is the main passage, its three bulkheads, the junction and the passage off it, turned half round and stood on the floor.
- The turbolift’s lobby is the side passage’s first four panels a side and its roof, turned half round across the junction and stood twice over, with the set’s end wall as the lift’s door. The turbolift’s car is the lobby’s own walls again, shut in at both ends.
- A copy is a piece moved and turned by quarter turns, never mirrored or stretched. The lobby’s deck is the kit’s own floor material, its tiles carried on at their size.
- The floor is polished: its material is drawn at 0.42 of its own roughness map (`POLISH`) and reads the deck’s mirror, so the wall lights lie in it as streaks. No other value of the kit’s is changed.
- The eight small leaves rise above their frames. Each opens into a room made from the kit’s own panels and lit roof bars. A second frame finishes the back of the opening. The six rooms beside the main passage run seven panels deep. The two off the hangar passage fit three panels deep between their neighbours.
- The furniture is original. Its enamel and alloy share parts of the kit’s wall texture set. The door plates and console graphics share a sheet drawn at up to 4,096 × 2,048 pixels by `src/components/universe/aboard/compartmentDisplays.js`. The four illuminated headers at the junction use one more draw. Their numbers match the cabin plaques. Amber marks the way to a lift.
- The locations and sizes of the rooms follow the available kit. Their arrangement is an interpretation for the walk, with the paired slots and dark floors informed by the [Imperial interior artwork](https://www.starwars.com/series/star-wars-rebels/through-imperial-eyes-episode-guide).
