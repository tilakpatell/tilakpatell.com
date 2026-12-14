# The Citadel loads its models' top cuts on High

## Context

The Marvel world's design (the spec's §4.6, rule 5) gives its heroes a 4096 cut for High, and its §4.9 holds the Citadel's download to 30 MB or under. Both could not hold. Lane M4 (pull request #2308) found the first stretch's 22 Meshy models' top cuts come to 43 MB, so it loaded them on Ultra alone (`cutFor`, Hogwarts' rule) and kept High to the plain cuts, 26 MB in all, leaving the choice to the owner. The owner answered on 2026-12-13: “high should download max we aren't doing pre download loads anymore and only loading assets through the site”.

## Decision

On High and Ultra the Citadel loads every model's top cut (`.hq`: 4096 maps for a hero, 2048 for the rest); Mid the plain cut; Low the light one (`citadel/module.js`'s `cutFor`). The download cap of §4.9 gives way to rule 5: a model is fetched as the site needs it, not ahead in a pack the visitor waits for, so a world's size is no longer a wall before it opens. `WORLD_MB['/avengers/citadel']` says what High fetches, as every row of `worlds.js` does.

## Consequences

- High fetches about 45 MB for the first stretch (the top cuts 43, Spider-Man and his clips 1.6, the rock scan 0.6), Mid about 24, Low about 7.
- A wing that adds models adds its top cuts to High, fetched as it is reached (the manifest's `group`), not at the door.
- The texel rule of §4.6 holds on High: the doors, the dial and the front are sharp to stand against.

## Revisit when

The first timing on a real chip at High shows the top cuts cost frames or memory a High machine lacks, or the site goes back to installing a world whole before it opens.
