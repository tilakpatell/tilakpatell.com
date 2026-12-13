# The concourse grows sideways, under an orrery hung over the way

## Context

The Home station’s lane (H1 of [the home stations’ design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md)) asks for a hall at least twice the atrium’s floor, wings, a dome with the sun in it and an orrery in the hall’s middle, and for the walk from the ship to the screen to stay straight ahead and no longer than it was. The spine runs down x = 0: a deeper hall lengthens the walk, and anything standing in the hall’s middle stands in the way. The rooms library draws a room as a box with a flat ceiling at its height, so a dome is not a room’s shape. Meshy was the second choice for new models after the repository; in this session the owner’s key could not be written to `.env.local` (the session’s permission check refused the write), so no Meshy model was made.

## Decision

The hall keeps its 16 m depth and grows to 48 m across, with the cantina and the garden through its west and east walls and the observation gallery beside the screen room. The orrery hangs from the dome, its lowest part above 3.8 m, over the way rather than in it, with the system drawn on the floor beneath. The dome is drawn by the station’s scene inside a taller box: the hall is 13 m tall, a false ceiling at 8.5 m hides the slab, and the dome’s cap rises through the gap, its sky one shader. The furniture is CC0 from Poly Haven (`scripts/home-home-models.mjs`), in three cuts, and what moves or glows is built in code.

## Consequences

- The walk to the screen is the same 60 m and nothing stands on it (`home/home.test.js` holds both); the floor went from 384 to 1,680 m².
- The plan, the kit and the walker needed no change: `places/homePlan.js`, `places/homeDress.js` and `places/dockScene.js` are untouched.
- The hall’s own lamp strips and upper wall are drawn above the false ceiling and never seen: a few draws spent for a ceiling the kit could not make.
- The orrery turns at the map’s pace (a year of about 25 minutes), so what a visitor sees move is its armillary rings and its pods; the stations’ places are true, and slow.
- Poly Haven’s models are scans of ordinary things (wood, leather, clay): the wings read as lived-in rather than as one more metal room, and none is a thing only this station has. The pieces a visitor would stop at for their own sake (the orrery’s frame, the bar’s back, a statue of the station’s own) are still code or kit, and are Meshy’s to make in part two, once a session can hold the key.

## Revisit when

- A session can store the Meshy key: the lane’s 900 credits are unspent.
- The rooms library learns a vaulted or domed room: the false ceiling goes.
- The frame on a real chip says the wings cost more than the counts suggest (trees and plants are alpha-tested leaves).
