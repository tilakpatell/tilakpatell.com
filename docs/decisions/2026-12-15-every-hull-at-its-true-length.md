# Every hull at its true length, in one metre

## Context

The owner, 2026-12-15: “when ships crash or land and your character gets out in the world the ship is not scaled right. Make sure scaling of ships is uniform. A Star destroyer is much much larger than a ship like space cruise or millennium falcon”; and “Also scaling of ships and NPCs when they come and their speeds with yours etc”.

Each place sized ships on its own. The crews’ four ships flew at one length, 0.26 map units (`scale.js`’s `LENGTH`), so a saucer, a fighter, a freighter and an RV were the same size, and on foot a hand table (`foot.js`’s `PARKED`) grew each to about its size against the people. The traffic (`traffic.js`), the wars (`wars.js`) and the director’s capital ship (`capitalRules.js`) each had their own lengths: a Star Destroyer was 11 units in the traffic, 16 when it jumped in and 38 in a war.

## Decision

One table, `src/data/hulls.js`: every hull that flies or is seen, its real length in metres with its source (an estimate says so, and why), and how it flies (cruise, boost, acceleration, braking, turn, roll; the bay it fits and its mass class follow from its length). One metre: `MAP_METRE`, 0.027 map units, the number the people on foot were already measured in (`foot.js`’s `METRE` is now it) and near what the wars’ fleets were built to. Every hull is drawn at its metres times that:

- the crews’ ships are measured as built (the longer side of their box across the deck) and scaled to their length, and a model mounted over one takes the stand-in’s measure (`shipModelsCore.js`); the chase camera, the pilot’s seat and the ship’s solid follow its size;
- on foot the ship is drawn as it flies, so `PARKED` is gone;
- the traffic’s sizes (`traffic.js`, through `sized`) and the director’s capital ships’ (`capitalRules.js`) are the table’s; a ship too big to bring down with a fighter’s guns, a solid to fly round, is one of 120 m or more (`solidHull`), where it was one over two map units;
- the wars’ fleets and fighters (`wars.js`) are the table’s too, and the fights were redesigned to fit them, every test’s rule kept (the orchestrator, 2026-12-15: “you change the game, never the test”). An escort is still over two units, 74 m: the Empire’s Gozanti (63.8 m) is a second light cruiser, the council’s gear ship (60 m) and saucer (6 m) are two 80 m haulers with the gear ship still its bomber, and Breaking Bad’s van and trucks are Madrigals. The Mon Cal’s reactor sits out on its stern’s tip (−0.47 of its length, from −0.44), where a run down the hull reaches it at 1,200 m. What shoots at you in your own dogfight, the fighters’ lasers and point-defence, lands the difficulty squared as hard under 1 (`battle.js`), so a struggling pilot is hurt less with a 1,600 m flagship’s batteries in reach; a dogfighter keeps its target 3 s at least (`battleTactics.js`’s `commit`, 2.5 before)
- the Star Destroyer you fly (main’s fifth ship, `scale.js`’s `SHIP_SIZE`) takes its size from the table too: one mechanism, no exception (the orchestrator, 2026-12-15). At 1,600 m, 166 ship lengths, it is longer than any home station is wide, so it docks at none and goes down no trench; the owner: “Star Destroyer should be scaled correctly, and if we can't dock we can't; we just linger outside”. It holds station outside (`holdOff.js`), with a line that says so. A world it does come down to, the owner again the same day: “Star destroyer can land on planet is just huge. Or stay in air and fly in tie fighter and land.” It hovers over the spot, its keel 300 m over the highest ground under it (`src/lib/land/flight/hover.js`), and its crew go down and back in a TIE from its belly (`footScene.js`). Done for the map’s named worlds; the Expanse’s generated worlds, flown on their own page, still hold it off, and flies on its row’s numbers: 60 m/s cruise, 110 boost, 0.08 rad/s of turn, the chase camera back by its size.

At true length three standing rules no longer held. The orchestrator ruled, 2026-12-15: a ship may out-size a small station, never the smallest world (`scale.test.js`); the war “capitals” that are small craft are re-roled and the slots take capital-class hulls; and the director’s Star Destroyer keeps its framing rule, its arrival spots, the reach of its guns and its bolts’ life grown with it from the 16 units they were tuned at (`capitalRules.js`’s `SPOT`), its drift its cruise from the table.

`hulls.sized.test.js` fails on a size set anywhere but the table for a crew’s ship, the traffic or a capital ship.

## Consequences

- A Star Destroyer is 43 units, 46 Falcons, in the traffic and when it jumps in (it was 11 and 16); the Falcon 0.94, the X-wing 0.36, a TIE 0.2, the cruiser 0.16, the RV 0.22. The Falcon flies at more than three times the size it did, the cruiser at about two thirds.
- The map’s places did not change size: a station is still bigger than a Star Destroyer (`scale.test.js`).
- A crew’s ship flies on the table’s speeds (`ship.js`’s step, through `hullFlight`): Rick’s cruiser fastest (333 m/s cruise, 890 boost), the X-wing (296, 700), the Falcon (260, 520), the RV (185, 370). Every cruise is under a landing’s limit through a world’s air (`entry.js`’s `ENTRY.fast`, 370 m/s), so each still lands at cruise; every brake is at least the map’s, which the autopilot plans its stops on. In the home system, flying at a station or the sun, the drive opens only to `HOME_PULSE` (70 map units a second, where it was the pulse drive’s 300; `ship.js`’s `homeAimed`), so a hop to the next station, parked, takes the Falcon about 20 s and the cruiser 15 s, and three along 30 to 44 s (it was about 9 and 17 s); heading out of the system the pulse drive is its own, for leaving is what it is for. The flight’s tests that timed trips through home at the old speeds were given the time the new ones take, their rules kept. The traffic’s speeds are still `traffic.js`’s own.
- The galaxy (`src/components/galaxy/`) keeps its own metres (`starfighter.js`’s `METRES`); it is not yet read from this table.

## Revisit when

- A published figure is found for a row that is an estimate.
- The map’s apparent-size law is written: it applies to every hull alike.
