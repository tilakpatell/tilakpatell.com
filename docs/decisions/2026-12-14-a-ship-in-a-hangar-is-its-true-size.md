# A ship in a station’s hangar is its true size, and the hangar is built for it

## Context

The owner, on the first picture of his station in the dock with the visitor’s ship on pad 01 (2026-12-14): “Scale the ship correctly in the hangars bruh figure out to scale these things properly.” The ship was drawn at the size the map draws it, 0.26 units long, which at the walk’s 0.027 units a metre is about ten metres: a Millennium Falcon smaller than the fuel cart beside it. It is 34.75 m long, 26 m across and 8 m tall. An X-wing is 13.4 m.

His hangar was drawn round a twelve-metre fighter: 44 by 60 m under a 16 m roof, a door 32 by 12 m, a pad of 7.5 m. A freighter its true size does not go through that door or stand on that pad. Two ways to make room were weighed. The whole room scaled up is a model blown up: its doors, rails, cones and consoles grow with it and a person beside them reads as a child. The room built longer, wider and taller from the same parts keeps everything a person uses the size a person uses it.

## Decision

A ship that lands in a station’s own hangar is drawn its true length, in the hangar’s metres: the dock grows the hull by its true length (by its kind: `places/hangarRun.js`’s `hullOf`, a stand-in for the ships’ own table) over its own measured box, never by a hand scale. The hangar’s ship volume is built for the largest hull it admits (`home/station/plan.js`’s `HANGAR`: 72 by 104 m under 24 m, a door 50 by 16 m): the same panels, ribs every 11 m, lamps and paint over more deck, nothing scaled, the wall the station joins on and the door’s wall where the reference’s stood. A bay has pads by class: pad 01 (21 m radius) takes the largest, and two of 9 m behind it take a fighter; a ship lands on the smallest pad that holds it, coming in on that pad’s line, and its landing’s slide, bounce and drift are by its own length. A hull no pad holds does not come in: it holds off outside and the dock says why.

## Consequences

- A person, a door, the fuel cart and the ship are in proportion in one picture ([the pictures](../superpowers/evidence/home-stations/README.md)).
- The hangar is no longer his room one for one: it is his room’s parts over a larger plan, and his other stations’ bays, drawn to the old measures, need the same rebuilding as they are brought in ([the recipe](../architecture/universe-home-stations.md#porting-a-station-onto-the-kit), step 6).
- The ship grows as the picture cuts into the station’s space, at the door’s field, since the map still draws it at the map’s size.
- A ship too large for any bay (a Star Destroyer, 1,600 m) cannot be walked from: there is no shuttle and no outer arm yet. Its page is still a key away.
- The lengths are typed in `hangarRun.js` until the ships’ own table lands; a kind with no row is drawn the size the map draws it.
- Only stations with a berth do this. The other five, and the traders’ docks, still stand a ten-metre ship on a pad and a lift built for one.

## Revisit when

The ships’ table lands (read it, drop the stand-in); the map draws ships their true size; a second station’s bay is brought in; or the owner wants a larger class admitted.
