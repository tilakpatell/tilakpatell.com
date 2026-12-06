# One collision rule across the map: rocks and big ships glance as worlds do

## Context

Since [a ship glances off what it meets](2026-12-05-a-ship-glances-off-what-it-meets.md), a world, a station or a wonder met in the step is glanced off slantwise, bounced off steeper, told as a bump once and never a crash for being pressed against. The rest of what a ship meets kept older rules. A rock of the belts and the debris (`rockHits.js`) under 2 a second was flown through, and at the boost or under was smashed and flown through, gone for a minute. A big ship’s hull (`lib/combat/keepOut.js`: the capitals, the sector fleet, the big traffic) was a bump every frame against it, each taking up to 0.3 of the speed: met at cruise 45° into a 20-unit hull, 115 bumps in five seconds and down to 1.11 (`scripts/map-flight-feel.mjs`’s `bumpHull`). And a pilot mining parks against a field’s rocks (C1’s `cargo/`), where pressing must cost nothing and keep the ship within reach of the rock.

## Decision

Both come onto `handling.js`’s rule through one pure function, `glanceShip` (a ship met on a face: the glance, the bounce or the press, and how fast it closed). `keepOut` takes it as `meet` from the universe, keeps `touch` on the ship and says a bump once as it meets a hull; a ship up against a hull the frame before still counts as pressed within 0.03 more of its radius, since one resting on a flat face is a hair in or out frame to frame. A rock at the boost or under bigger than the ship (its radius 0.3 or more, `ROCK_HIT.breaks`) is a solid the ship is put against and glanced off (the scene’s `rockMeet`), whole; a smaller one breaks with a bump as every rock once did, so a belt is threaded, not walled; past the boost a rock does damage and smashes as before. Mined chips and loose cargo are no solids, and never glance. Below `GLANCE.soft` (1.2 a second into the face) a steep contact is a press, not a bounce, so a ship nosing back into what it bounced off settles against it; below `GLANCE.quiet` (0.3, the hit law’s own quiet) a touch is no bump. Scraping along anything has a rasp (`scrapeSound.js`, the site’s own audio). The galaxy’s `keepOut` keeps its old way (it passes no `meet`), and the fighters’ rams and knocks are as [decided](2026-10-09-ram-knocks-and-the-wire.md).

## Consequences

A big rock at cruise is now a thing to fly round, not through. Flown straight out across the home belt at cruise, the throttle held and never steered (300 lines, `scripts/map-flight-feel.mjs`’s `belt`): no glance at the median, one at the 90th percentile, two at the most, 0.02 small rocks broken a crossing, out at 3.3, the cruise; 299 of 300 crossed, the one left pressed nose-on against a boulder no pilot would hold. (Glancing off every rock, small ones too, the most was 12: a pinball through a clump of the small ones.) Pressed against a rock while mining it costs nothing and holds the ship at its skin, inside the reach to mine it (`ship.handling.test.js`). A ship sliding down a flat hull’s face nearly along it stays against it a while (2.9 s in five, met at 70°), scraping, the rasp going.

## Revisit when

The galaxy’s hulls are to match, or a pilot misses smashing rocks with the hull at low speed.
