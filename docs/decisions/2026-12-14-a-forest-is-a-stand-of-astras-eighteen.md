# A generated forest is a stand of Astra’s eighteen trees, on every tier

## Context

The owner asked for what stands on a generated planet to match Astra, his other repository, and go past it: “Astra is baseline we want it tobe even better ventually”, “Give low everything too just make it work … just increase performance or lower draw distance etc”, “I dont want it low poly slop i want it so it looks high definition”.

Astra plants eighteen tree forms and picks each tree’s species where it stands, by its climate (`woodland.js`’s `woodlandSpecies` and `marshForm`). The flight had all eighteen baked ([the asset page](../assets/astra-woodland.md)) but drew two of them a world, squeezed into one kit tree’s height and spread, with a colour and a normal map for bark and nothing else, on High and Ultra desktops only. Mid, Low and every tablet drew the kit’s low-polygon trees, and Low drew code-built cones.

## Decision

A generated forest is a stand. `woodlandRules.js` keeps Astra’s rule line for line and feeds it from the flight’s own ground: the place’s biome, warmth and moisture from the planet’s sphere (`woodlandClimate.js`), its height in the planet’s relief, its height over the sea, and the world’s mean temperature where Astra has a latitude. Each tree is drawn at its own form’s height and spread, and is solid at that size.

Every tier draws the same trees. What changes with the tier is how far each level of detail reaches (`kitClutter.js`’s `STANDS`), whether the near trees cast shadows, and the cut of the bark’s maps: the 4096 masters on High and Ultra, 2048 on Mid, 1024 on Low. The crowns sway by one clock.

The owner then asked for the generated planets “1:1 to astra first then we will differentiate”. So every tree wears Astra’s one bark, Bark Brown 01’s colour and normal pair. A bark scan for each form, with the scan’s occlusion and roughness, is committed and wired behind `astraTrees.js`’s `OWN_BARK`, which is off.

Two things are known to differ from Astra, and wait on the choice of how the planets are drawn. The flight’s trees stand some four times life, as its ground and ships are scaled: a stand’s scale is the planet’s tree height over the forms’ mean, so the forms keep their proportions to each other. And the rule’s inputs are the flight’s: the world’s mean temperature where Astra reads a latitude, the height in the planet’s relief where Astra reads kilometres, the flight’s biome ids where Astra reads its own.

## Consequences

- A wood is mixed: shore pines by the sea, firs toward the top of the relief, cypress in a swamp, cedar and white pine in the tall woods, spruce, birch and aspen on a cold world.
- A world loads the one bark pair it always did on High and Ultra (9.0 MB at 4096), 3.8 MB of it at 2048 on Mid and 1.0 MB at 1024 on Low. With `OWN_BARK` on it would load up to four scans of three maps each.
- Low no longer fetches nothing for a forest: it fetches the forms it stands (about 110 KB each) and the 1024 bark.
- A tree’s reach ends where the terrain stops planting rows (its depth-4 leaves on High and Ultra, depth-5 below). Astra’s 5.12 km outer band needs stands of the flight’s own past those rows; that is left, and written in the hand-off.
- A form that will not load leaves its trees with the code-built shapes: no kit tree stands in at another size.

## Revisit when

A real graphics chip shows the far crowns cost more than a frame can give on Mid or Low, or the terrain plants trees on more than forest worlds.
