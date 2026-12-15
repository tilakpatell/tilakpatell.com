# The Falcon is walked inside at its true size, its rooms laid to fit the hull

## Context

The owner, of the Falcon flown from its seat: “we can't tour the ship”, and “accuracy is key”. Before this, nothing aboard could be walked. The Shipyard explorer (`src/components/falcon/`) has a modelled cabin with four seats and a main hold built in code from CC0 scans, but you only look round them from fixed stations. Its hold is a 7.5 m square, with a 7.4 m curved passage off its forward door. The YT-1300's hull is 34.75 m long and its disc is 25.6 m across. With the ring corridor round the core, a 7.5 m hold won't fit between the ring and the hull's edge. The film sets are known not to fit the model they stand for.

## Decision

The inside is a rooms-library station in the ship's own frame, in metres (`src/components/universe/aboard/falcon.js`), laid out as the deck plans have it and fitted inside the hull's outline (`inHull`, tested):

- the core with the gun wells' ladder, and the dorsal and ventral wells over and under it
- the ring corridor round the core, its corners cut round
- the main hold (6.4 × 5.8 m) forward and to starboard of the ring, with two doors onto it, and the bunk room beside it
- the cockpit's tunnel out to starboard and on forward to the cockpit
- the ramp's bay aft of the tunnel

It is drawn in the explorer's own kit and scans (`falconBuild.js`): the same plating, padding and lamps, the explorer's dejarik table, engineering station and modelled cabin, and new corridors, wells, ladder and ramp. It is walked in the universe page through the dock's face (`falconWalk.js`, `walkRoute.js`), so the station walk's look, keys, thumbs and prompts serve it.

## Consequences

- The hold is smaller than the explorer's and than the film set's. The explorer's own hold, with its two passages, stays as it is in the Shipyard.
- The cockpit tunnel leaves the ring, as on screen, rather than the hold's forward door, as in the explorer.
- The hull's size is `falcon.js`'s `HULL`, the published figures, until the ships lane's table of true sizes lands. Then `HULL` reads from it.
- The explorer's `asset()` leaves a path already under `/falcon/` alone, and its cockpit's finishes are `buildCabin()`, so its parts load from another page.
- The ship holds still while you are aboard: standing up stops it.
- It walks beside [a ship's decks walked by the dock](2026-12-14-a-ships-decks-are-a-station-the-dock-walks.md), not yet inside it. That path boards by the dock's turbolift and builds from the Venator kit. The Falcon starts from its seat and is drawn in the explorer's kit. Folding it in, as a row of `DECKS`, waits for the dock to board a ship at a spot with no lift and to take a builder per ship. The walk's rooms (`falcon.js`) and builder (`falconBuild.js`) are made to move over as they are.

## Revisit when

The ships lane's table gives the Falcon another size; the owner asks for the explorer's hold as it is; or the dock can board a ship at a spot, which folds this walk into the decks' path.
