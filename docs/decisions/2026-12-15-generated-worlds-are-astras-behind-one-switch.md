# Generated worlds are Astra’s, behind one switch

## Context

The owner, 2026-12-15: “move all the logic from astra and move it to tilakpatell. replace tilakpatells logic for astra for world generation completely”, “its much superior in astra and looks better”, and “every single old site generated gets regenerated next live with new astra world rendering so it has all of the different generation systems”. Astra is the site’s own code ([the decision](2026-12-15-astra-is-the-sites-own-code.md)). The site’s own generator makes two things: the world a visitor lands on (its kind, size, air, ground) and the map’s systems that draw it from space. An old address opens a different world in each: at `E:1,0:0:4` the map draws a rocky planet where Astra’s world is a giant.

## Decision

A generated world is Astra’s world at its address, read through one interface, `src/lib/space/world.js`, and an old generated id opens the Astra system the real-galaxy lane’s rule maps it to (`src/lib/space/oldIds.js`). The flight’s spec for it is made from that world alone (`src/lib/land/flight/astraSpec.js`), its ground is Astra’s height and Astra draws it. All of this sits behind one switch, `planetSpec.js`’s `ASTRA_WORLDS`, off until the map’s systems are Astra’s too (the real-galaxy lane’s part), and turned on in the same pull request as theirs: the planet seen from the map is always the world landed on. While it is off the live site is as it was, the site’s own drawing whole; the old generator and the tests that tested only it go in that pull request.

## Consequences

- The world half can be built, tested and merged before the map half, without the live site changing.
- `?astra=1` on a flight’s route shows Astra’s world before the switch, for the checks and the shots.
- An old id whose planet or moon index is past what Astra’s system holds wraps round its planets or moons, so every saved place still opens a world; an Astra address is taken as it is.
- When the switch turns on, everything stored from the old generator (tiles, maps, thumbnails, landmark caches, saved planet data) is versioned or cleared and remade from Astra, and a test walks old addresses and saves and checks that each opens an Astra world with no old generator module on the way.

## Revisit when

The switch is on: then it goes, with the old generator.
