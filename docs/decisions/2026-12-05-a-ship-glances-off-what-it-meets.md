# A ship glances off what it meets, and pressing into it is never a crash

## Context

Flown on a fixed clock (`scripts/map-flight-feel.mjs`’s `bump`; `docs/superpowers/evidence/map-flight/`), a ship meeting a world at cruise with the throttle held stuck to it: met 45° into its face it was told as a bump 197 times in five seconds (a thud, a pop and a shake each tenth of a second, the bump’s sound each half second), lay against it 3.3 s of the 5 and came to rest there, 0.05 a second. Each frame against it took its bounce off the speed again (to a third of it at 45°), and the ship only ever flies along its nose, so nothing turned it off the face. And a ship held pressed into a face, the throttle on, counted as hitting it at its full speed every frame, so it could crash from a standstill against it.

## Decision

`universe/handling.js`’s `glance`: met within 50° of the face, the nose is turned along it and a breath out from it, and the ship flies on at the share of its speed that was along it, less a scrape; steeper, it bounces back as it always did. Pressed against it after that, the face works the nose round along it at 2.5 radians a second. A bump is told once as it meets a solid (the ship keeps `touch`, what it’s up against); being pressed against one is neither a bump nor a crash. A crash is still coming in faster than 2.4 into the face. The scene shakes a little while it scrapes along.

## Consequences

Met at 20° or 45° at cruise it’s one bump and it flies on at 3.3, against it for a frame; at 70° and 1.5, two bumps and off it in half a second. The camera’s follow turns the view after a glance’s turn of the nose, so a glance reads as a deflection. A glance turns the nose at once by up to 50°: aim is lost for that moment, as a collision should. Big ships met on their own shapes (`shipHits.js`, `keepOut`) and the rocks (`rockHits.js`) keep their own rules; the galaxy’s planets and stations glance too, through the same step.

## Revisit when

A pilot finds a glance takes the nose too far, or the galaxy’s or the big ships’ collisions are made to match.
