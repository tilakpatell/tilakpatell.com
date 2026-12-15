# Four more named worlds' rows, off: Geonosis, Mandalore, Naboo, Lothal

**Four more named worlds' rows, off: Geonosis, Mandalore, Naboo, Lothal** (2026-12-15, `claude/named-worlds-rows-2`; [the design](../../specs/2026-12-15-named-worlds-on-astras-ground-design.md)). Each a row in `src/lib/land/flight/namedAstra.js` with its switch off, so nothing a visitor sees changes; each base chosen from `scripts/named-astra-find.mjs`'s candidates (new: numbered systems searched by kind, radius, temperature, air, moons and star) by its numbers, not yet by eye. Only the ground would change; what is carried over exactly as made, by world:

| world | its base, and the planet's own radius | carried over |
| --- | --- | --- |
| Geonosis | `u1:mw:14150:1`, a desert planet of an F star (338 K, 0.78 bar, two moons); 5,685 km | the Petranaki arena, the droid foundry, the Stalgasin hive; its hives, rocks and debris; its sun |
| Mandalore | `u1:mw:28027:1`, a desert planet of a G star (298 K, 0.46 bar, two moons); 4,600 km | Sundari's dome, a camp; the mine mouth; its spires, debris and rocks; its sun |
| Naboo | `u1:mw:17546:1`, a temperate ocean world of a G star (300 K, 1.15 bar, three moons); 6,060 km | Theed, Varykino, the Gungan sacred place, the battle plain; its trees, rocks and spires; its sun |
| Lothal | `u1:mw:16656:4`, a temperate ocean world of a G star (296 K, 0.67 bar, two moons; 38 % land); 5,907 km | Capital City with its tower and dome, the Imperial factory, the old tower, the Jedi temple, the Lothal Depot; its spires, rocks and debris; its sun |

Held by `namedSpec.test.js`, which runs every row: its base is a real planet, off it is the hand-made spec, its origin stands on dry land within reach of its spot, and every place is on gentle dry ground no further from where it was than the search goes (34 tests with the scattered models'). Lothal's first spot was open sea with no land in reach and was moved to land. What each needs of Astra's picture before its switch can turn on is in its row's `needs` (rock rings and strata for Geonosis, glassed plains for Mandalore, grass that holds at eye level for Naboo and Lothal). Not seen in a browser.
