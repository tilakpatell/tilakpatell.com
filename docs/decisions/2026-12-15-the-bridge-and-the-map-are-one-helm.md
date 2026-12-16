# The bridge and the map are one helm

## Context

Two things the owner asked for the same day met in the Star Destroyer. The capital-ship brief asks for a bridge helm with true inertia, “turns of a few degrees a second, minutes to reach full speed” (`src/lib/capital/helm.js`: 3° a second, 150 s to 220 m/s). [The capital ship builds speed slowly](2026-12-15-the-capital-ship-builds-speed-slowly.md) gives the same hull, flown on the map, about 109 map units a second in 16.4 s. Read as one number they disagree by a factor of nine.

They are not one number. The map’s unit is a travel unit: a world is drawn thousands of times nearer than it is, and 109 units a second is the drive that crosses a system. The bridge’s views are a fight at true scale, the hull 1,600 m long and its enemy a few kilometres off, in metres. `src/components/universe/ships/capitalHelm.js` had already said so for the turns: “a speed in metres a second has no map unit to go into”.

## Decision

One helm, two scales of distance.

- **The turn is one law everywhere**: `helm.js`’s, at the hull’s true length. The map steps its yaw and pitch with it (`capitalHelm.js`), and so does the bridge (`src/runtime/imperial/capital/`).
- **What the helm orders is a course**: a wheel and a throttle from 0 to 1 (`orders.js`’s `course`), the same order whoever gives it and wherever the ship is drawn. It is the ship’s state, held once a hull (`src/lib/capital/flown.js`).
- **Each space answers the throttle with its own drive.** In the stations’ views, in metres, the speed is `helm.js`’s: minutes to full, as the brief asks, which is what makes a battle at a few kilometres a matter of position. On the map the same throttle opens the map’s drive, which stays `ship.js`’s. Neither scene carries a second speed law of its own.

## Consequences

A course set on the bridge is the hull’s course outside once the map reads the one ship (left: `docs/superpowers/left/universe/capital-stations-on-the-maps-deck-and-the-flown-hull.md`). The heavy feel on the bridge comes from the turn and from the speed in metres; the map keeps the times its decision measured. `helm.js` is unchanged.

## Revisit when

The map is drawn at true distances, or a battle is fought in the map’s own space: then the two speeds meet in one frame and one of them goes.
