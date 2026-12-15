# Eight more named worlds' rows, off

**Eight more named worlds' rows, off** (2026-12-15, `claude/named-worlds-rows-3`; [the design](../../specs/2026-12-15-named-worlds-on-astras-ground-design.md)). Fifteen of the seventeen Star Wars planets now have a row in `src/lib/land/flight/namedAstra.js`, every switch off, so nothing a visitor sees changes. Each base was chosen by its numbers from `scripts/named-astra-find.mjs`'s candidates, not yet by eye; each row's `needs` says what Astra cannot draw for it yet. Only the ground would change: every place, pit, landmark, hero and scattered model in the world's row of `planetTables.js` is carried exactly as made (`namedSpec.test.js` holds that for every row).

| world | its base | the planet's own radius | what it waits on |
| --- | --- | --- | --- |
| Hoth | `u1:mw:27563:2`, a frozen ocean world of a G star (200 K, 0.69 bar, three moons) | 3,600 km | snow and glacier ice of its own; and the multiplayer fly check flies it: the orchestrator is told before it turns |
| Sorgan | `u1:mw:23030:2`, a temperate ocean world of an F star (285 K) | 4,500 km | forest and reed ponds as cover |
| Scarif | `u1:mw:13333:3`, a temperate ocean world of a G star (311 K) | 4,500 km | a shallow clear sea over sand and reef; palms |
| Kashyyyk | `u1:mw:13216:7`, a temperate ocean world of a K star (302 K, three moons) | 6,382 km | trees hundreds of metres tall |
| Dagobah | `u1:mw:18311:4`, a temperate ocean world of an M star (297 K, 1.76 bar) | 4,450 km | marsh, standing water, mist in the hollows |
| Kamino | `u1:mw:16672:2`, an ocean super-Earth of a K star (283 K) | 9,744 km | a storm sea; and its platforms stand over open water, where a row's places are moved to dry land today |
| Mustafar | `u1:mw:17801:0`, a lava world of a K star (1,584 K, airless; 2,777 km) | 2,100 km | lava rivers on basalt, lit air; and a thin ash air its airless base has not |
| Nevarro | `u1:mw:10419:3`, a desert planet of a G star (370 K, two moons) | 4,000 km | cooled black flows, crust plates, steam |

A world with no ground keeps its hand-made spec whole: `namedAstraSpecOf` answers null for a base that is a giant, where it used to answer a bare deck with no places (tested on Bespin: Cloud City and the gas platform stay). Bespin and Coruscant have no row yet ([what is left](../../left/universe/named-worlds-on-astra-what-is-left.md)). The table's test over fifteen rows found one wrong belief of its own: Astra makes a system again once enough others have been read, so a base looked up later is an equal one and not the same object; a named world keeps the one it was made on, whole with its star and moons, and the test now says so. Not seen in a browser.
