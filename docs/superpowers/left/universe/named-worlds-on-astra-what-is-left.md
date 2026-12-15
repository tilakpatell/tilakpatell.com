# Named worlds on Astra, what is left

The mechanism is in (`src/lib/land/flight/namedAstra.js`, `namedSpec.js`) with one row, Tatooine, off. [The design](../../specs/2026-12-15-named-worlds-on-astras-ground-design.md) has the order. Still to do:

- **Tatooine's picture.** Its sheet at 3,840 px on the owner's desktop (orbit, flight height, Mos Eisley; reference, old, new), through `?named=1`, and the judge's word. Known before any sheet: the site's own things are drawn near black in Astra's frame (seen at Low in software GL), the pit of Carkoon's mouth is not cut in Astra's pixels, and the base's ground was chosen by its numbers, not yet by eye: look at dunes against rock at the spot and choose another base or spot if it does not read as Tatooine.
- **What Tatooine needs of Astra's own picture** (dunes, strata and talus, its own 4K materials, dust in the air, the site's things lit as the ground is): [the Astra lanes' file](../orbit-planets/tatooines-ground-as-a-photograph-of-a-real-desert.md). Its switch turns on when its one picture set, judged against that bar, is honestly a photograph.
- **The kit's scattered models on the new ground.** The spec carries Tatooine's rocks, debris and spires (`clutter`), but a hosted ground draws no kit clutter today (`components/expanse/flight/ground.js`). They are the owner's and must be drawn, seated on Astra's height, before the switch turns on.
- **Its second sun**: [the sky lane's file](../orbit-planets/a-second-sun-for-tatooine.md). The row's `host` and `moons` of the design are not in the table yet: the base's own star and moons stand in.
- **The style layer** (`worldStyles.js`): designed, not built. The Rick and Morty session's ten rows come in the table's shape; the first, Gazorpazorp proposed, proves the palette and the cover.
- **Builds on ground that is now sea or steep**: the design moves them to gentle dry land; today a build only takes its height again (`buildRules.js`'s `grounded`). Build the move before the first world with builds turns on.
- **A moon that is landed on** (Endor, Yavin 4): `n1:<world>` under a named giant; the table has no `parent` yet.
- **The other sixteen Star Wars rows**, a few a pull request, dry and temperate first; each one that needs lava, a storm sea, giant trees, marsh or a city cover waits on that lane with a file under `docs/superpowers/left/orbit-planets/`.
- **The map's view of a named world** still draws the hand-made look; from orbit it should be Astra's world too.
- **Middle-earth and Hogwarts**: [their own file](middle-earth-and-hogwarts-on-real-ground.md).
- **The `materials` block** (a world's own 4K ground, the design's section 5a): in the design, not in the table or the resolver yet; it waits on the cover reading its layers from a world's row.
