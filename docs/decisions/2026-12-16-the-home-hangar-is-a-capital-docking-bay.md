# The Home station's hangar is a capital ship's docking bay, half as large again as Projects'

## Context

The owner, 16 December: “why the hangar is so small and not scaled for the redesigned ones? it looks so wonky and weird”. Measured on `claude/home-system-perf-hangar`:

- **Inside, the bay fitted every flyable ship.** It was Projects' true-size bay, 72 by 104 m under 24, with a 50 by 16 m mouth ([a ship in a hangar is its true size](2026-12-14-a-ship-in-a-hangar-is-its-true-size.md)). The Falcon at its true 34.75 m is 24.8 m wide and 6.7 m high, so it cleared the mouth by 12.6 m a side and the roof by 17 m. No ship flown was remade on the 16th; the six remakes that day are hulls the player doesn't fly.
- **On the map it was small.** That morning the station became its hangar ([the hangar is the station](../superpowers/landed/home-insides/2026-12-16-the-hangar-is-the-station.md)), drawn at true size: about 86 by 145 m, three freighters long. It stood where a station 1.37 km across had stood, and its four neighbours round Earth are still that size.

The question went to the owner on the coordination issue (#3001, ASK 7785167152) and was not answered while the lane worked.

## Decision

Home's bay is `SCALE` (1.5) times its true-size reference (`REF`, Projects' bay): 108 by 156 m under 36, with a 75 by 24 m mouth. It is scaled whole in `home/station/home/plan.js`'s `HANGAR`: the room, the mouth, the pads and where they stand. Pad 01 takes a hull of up to 57 m. One true scale is kept: every ship is its true length and every fitting the size he made it. The station on the map grows with it, to about 140 by 200 m.

## Consequences

- The station reads half as large again on the map. Inside, the Falcon has the room round it that a capital ship's bay gives a freighter.
- The walk from pad 01 to the lobby is longer: 99 m against 66.
- Home's bay is no longer Projects'. Projects keeps `REF`; it is not this lane's.
- The owner's props stay where they stood relative to the walls, so the bigger walls hold no more than they did. The larger wall shows more of the same panels.

## Revisit when

The owner answers the ASK with another meaning of “the redesigned ones”. The other choices are a larger `SCALE`, or the true-size bay set into a full-size station hull on the map. Revisit too when a flyable ship longer than 57 m needs Home's bay.
