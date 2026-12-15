# Named worlds on Astra, what is left

The mechanism is in (`src/lib/land/flight/namedAstra.js`, `namedSpec.js`) with one row, Tatooine, off. [The design](../../specs/2026-12-15-named-worlds-on-astras-ground-design.md) has the order. Still to do:

- **Tatooine's picture.** Its sheet at 3,840 px on the owner's desktop (orbit, flight height, Mos Eisley; reference, old, new), through `?named=1`, and the judge's word. Known before any sheet: the site's own things are drawn near black in Astra's frame (seen at Low in software GL), the pit of Carkoon's mouth is not cut in Astra's pixels, and the base's ground was chosen by its numbers, not yet by eye: look at dunes against rock at the spot and choose another base or spot if it does not read as Tatooine.
- **Its second sun**: [the sky lane's file](../orbit-planets/a-second-sun-for-tatooine.md). The row's `host` and `moons` of the design are not in the table yet: the base's own star and moons stand in.
- **The style layer** (`worldStyles.js`): designed, not built. The Rick and Morty session's ten rows come in the table's shape; the first, Gazorpazorp proposed, proves the palette and the cover.
- **Builds on ground that is now sea or steep**: the design moves them to gentle dry land; today a build only takes its height again (`buildRules.js`'s `grounded`). Build the move before the first world with builds turns on.
- **A moon that is landed on** (Endor, Yavin 4): `n1:<world>` under a named giant; the table has no `parent` yet.
- **The other sixteen Star Wars rows**, a few a pull request, dry and temperate first; each one that needs lava, a storm sea, giant trees, marsh or a city cover waits on that lane with a file under `docs/superpowers/left/orbit-planets/`.
- **The map's view of a named world** still draws the hand-made look; from orbit it should be Astra's world too.
- **Middle-earth's geography** (an authored height map over Astra's ground) and **Hogwarts** (Earth's real ground): designs of their own, eventually, in the owner's word.
