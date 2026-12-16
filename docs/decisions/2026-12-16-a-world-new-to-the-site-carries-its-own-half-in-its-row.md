# A world new to the site carries its own half in its named row

## Context

The owner, 2026-12-16, with an atlas of 73 worlds: “Spawn sessions to convert these worlds and make therm detailed and make it with astra generation.” Most of those records name no world the site has, and the lanes were asked for original worlds of the same kinds, each with its own name, shapes, colours and landmarks. A named row ([the decision](2026-12-15-a-named-world-is-an-authored-astra-world.md)) rode on a hand-made row of `planetTables.js`'s `WORLDS`: its name, type, places, palette, clutter and landmarks came from there, and `namedSpec.test.js` refused a row without one. `WORLDS` is one shared table of 700 lines, with a hand-made ground (biomes, layers, paint) for every row and counts that other parts read (the home station's scope, the envoys, the Rick and Morty air). Two ways were open: give every new world a hand-made row there, or let a named row carry what it needs.

## Decision

A named row may carry a `site`: `{ name, type, pois, palette, clutter?, pits?, landmarks?, hero?, suns? }`, written as a `WORLDS` row writes them. `namedAstra.js`'s `namedSiteOf(id)` reads it and `planetSpec.js`'s `rowSpecOf` asks for it after `WORLDS`: the world is Astra's alone and has no hand-made ground. With its switch off the site has no such world (its id flies nothing); `?named=1`, or its switch, flies it. So a new world is one file under `src/lib/land/flight/named/`, with its test beside it, and no shared line is edited.

A hand-made row in `WORLDS` was not chosen: it would author a second ground nobody is to see, move the counts other parts read, and put every lane's worlds in one file.

## Consequences

- A world new to the site cannot be flown "the old way": it has no ground but Astra's, so its picture is Astra's picture or nothing.
- Its test holds what the table's test holds for the others, and more: `fixtures/ownWorld.js` checks the base's kind, climate and star, the spot and every place on gentle dry ground exactly where it was written, and every model's file and credit.
- It is not in `planetsOf`, the map, the market or the envoys: nothing lists it until it has a door ([what is left](../superpowers/left/universe/worlds-new-to-the-site-what-is-left.md)).
- The site's own ground cover for it (`clutter`) is dressed in the `site`'s palette, as a named world's is.

## Revisit when

A new world needs a hand-made ground after all (a level made by hand, as the walkable sites are), or the map's lists are made from the named rows, which would make `WORLDS` the special case.
