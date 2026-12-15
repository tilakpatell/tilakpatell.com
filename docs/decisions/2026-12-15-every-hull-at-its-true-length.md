# Every hull at its true length, in one metre

## Context

The owner, 2026-12-15: “when ships crash or land and your character gets out in the world the ship is not scaled right. Make sure scaling of ships is uniform. A Star destroyer is much much larger than a ship like space cruise or millennium falcon”; and “Also scaling of ships and NPCs when they come and their speeds with yours etc”.

Each place sized ships on its own. The crews’ four ships flew at one length, 0.26 map units (`scale.js`’s `LENGTH`), so a saucer, a fighter, a freighter and an RV were the same size, and on foot a hand table (`foot.js`’s `PARKED`) grew each to about its size against the people. The traffic (`traffic.js`), the wars (`wars.js`) and the director’s capital ship (`capitalRules.js`) each had their own lengths: a Star Destroyer was 11 units in the traffic, 16 when it jumped in and 38 in a war.

## Decision

One table, `src/data/hulls.js`: every hull that flies or is seen, its real length in metres with its source (an estimate says so, and why), and how it flies (cruise, boost, acceleration, braking, turn, roll; the bay it fits and its mass class follow from its length). One metre: `MAP_METRE`, 0.027 map units, the number the people on foot were already measured in (`foot.js`’s `METRE` is now it) and near what the wars’ fleets were built to. Every hull is drawn at its metres times that:

- the crews’ ships are measured as built (the longer side of their box across the deck) and scaled to their length, and a model mounted over one takes the stand-in’s measure (`shipModelsCore.js`); the chase camera, the pilot’s seat and the ship’s solid follow its size;
- on foot the ship is drawn as it flies, so `PARKED` is gone;
- the traffic’s, the wars’ and the capital ships’ sizes are to be read from the table (`sized`, `mapLength`) next: at their true lengths three standing rules no longer hold (a home station out-sizes every ship, a war’s capital is over two units, the director’s Star Destroyer framed at 16 units), and which gives way is a ruling asked for.

`hulls.sized.test.js` fails on a crew’s ship sized anywhere else.

## Consequences

- A Star Destroyer is to be 43 units, 46 Falcons; the Falcon 0.94, the X-wing 0.36, a TIE 0.2, the cruiser 0.16, the RV 0.22. The Falcon flies at more than three times the size it did, the cruiser at about two thirds.
- The map’s places did not change size: a station is still bigger than a Star Destroyer (`scale.test.js`).
- Speeds are the table’s too, written beside the lengths; the flight reads them in a change of its own.
- The galaxy (`src/components/galaxy/`) keeps its own metres (`starfighter.js`’s `METRES`); it is not yet read from this table.

## Revisit when

- A published figure is found for a row that is an estimate.
- The map’s apparent-size law is written: it applies to every hull alike.
