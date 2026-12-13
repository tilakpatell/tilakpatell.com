# A home station’s bay takes a ship in and out by how fast it goes, and its hull is solid

## Context

The six home stations’ bays ([the decision](2026-12-11-a-home-station-lands-in-a-bay-and-walks-to-its-page.md)) ran every ship in the same way: the dock’s run in at its own pace whatever speed the ship came at, stopping half a unit inside the mouth, floating at the tunnel’s middle, and out again from still at a taxi. The bay’s model was drawn and not met, so a ship flown at it off the mouth went through its walls. The owner, 2026-12-12: “Improve the animation for crashing, entering, leaving, crashing into and out of hangar, going/leaving fast into and out of hangar, and going slow in and out of hangar for the home sector.”

## Decision

The speed the ship has as the run in begins picks one of three ways in (`places/bayEntry.js`): under 4 it glides in and sets down on the bay’s deck; from 4 it keeps its speed to the mouth, hits the retros and skids on the deck, sparks under it; from 9, boosting, it crash-lands: slams onto the deck, bounces, slews round and skids most of the way to the back wall, the bay’s alarm going. Out, the boost decides: a taxi off the deck from still, a launch at the boost’s pace, or, held while the doors are still opening, out between them, clipping them. The bay’s hull is a box with its tunnel cut through it (`homeBays.js`’s `bayMeets`): flown into off the mouth, or on into the tunnel’s walls, a ship bumps off it, or past the crash’s speed crashes into the station at the wall.

## Consequences

- Nothing a visitor does is lost: every way in still lands, every way out still leaves; the speed changes how it looks and sounds, not where it ends.
- The camera follows a ship that runs deep into the bay through the mouth, films the doors shutting from inside it, and films the way out from behind the ship, where it once stood on the doorstep and saw the ship half a unit in.
- A trader’s bay keeps its slow run in as it was (it has no deck the code knows of); its fast and hot ways stop deeper in its goo.
- The hull’s box is read off the model by eye and by the tunnel’s measure (`homeBay.js`’s `TUNNEL`); a new bay model needs its numbers measured again.

## Revisit when

- The bay model changes, or gets a collision mesh of its own.
- Visitors find the hot way in a punishment rather than a show: then the hull wears, or does not.
- A real chip shows the sparks or the follow-in camera costing frames at the mouth.
