# A generated station’s inside: its room graph

2026-12-10, docks lane 3b ([the plan](../../plans/2026-12-10-docks-lane-3.md)), after [the rooms library](../../../architecture/shared.md) moved down.

`plans.svg`: the universe’s own, the cartoon and the weathered families, each at the three sizes (a small frontier post, a middle mining station, a big research station), all from seed 4242, as `universe/places/interior.js`’s `interiorOf` makes them (`node scripts/interior-plans.mjs`). The rooms are coloured by kind and named, the doors are yellow, your ship’s pad is the red dot, and the bay’s open side, out to space, is at the bottom of each.

Every inside is the same skeleton at its size: the hangar bay, the lift lobby north of it through a 4 m door, the concourse north of that, and the rest along the concourse’s far wall, the big station’s observation deck at one of its ends. The seed orders the rooms on the concourse and draws each room’s size between its bounds on the 4 m grid; the family makes its rooms a step wider (the cartoon family) or deeper (the weathered) and its halls higher or lower. The rooms are the design’s: a small station a bar corner and a workshop on its concourse; a middle one the exchange and its type’s room too (an ore hall for mining, a foundry floor, a greenhouse, a lab, a briefing room, a patched market, a den, a salvage yard); a big one the observation deck as well.

The tests beside `interior.js` hold, over every family, type and size and forty seeds of each (2,880 insides, 0.24 s): the rooms library’s validator finds nothing wrong (`src/lib/rooms/layout.js`, with the station’s own room `kinds`); the bay is always there with your pad and both starts in it; every room is on the grid; every room is walked to from the pad by the library’s paths; nothing stands past the bay’s open side; the same seed makes the same graph.

Not yet: anything drawn. The kit inside, the lift and walking come in lane 3’s next pull requests.
