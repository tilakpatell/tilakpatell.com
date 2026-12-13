# A generated planet is arrived at by one seeded flight, smooth or crashed

## Context

This extends [2026-12-12’s “arrivals are flown, not filmed”](2026-12-12-arrivals-are-flown-not-filmed.md) from the three hand-made worlds that bring a ship down themselves (Hogwarts, Hobbiton, Dot Matrix) to every generated planet. The owner, 2026-12-13: “add the flying animation like hogwarts into the generated worlds maybe have the same kind with crash and non crash since generated you don't need it to be super custom like hogwarts”.

Until now, a ship dived into a generated planet’s air and the flight page (`/fly/<id>?at=…`) came up under the cloud’s colour (`.fly-cover`). The cover then lifted on a ship already flying level 320 m up (`lib/land/flight/arrival.js`’s `ARRIVE`), with nothing shown between the cloud and the flight. A hot entry never reached the flight at all: the ship struck the planet on the map, left a crater and came back out beside it. The design, with what each part of the code does today, is [the generated arrivals design](../superpowers/specs/2026-12-13-generated-arrivals-design.md).

## Decision

One arrival serves every generated planet, flown live in the flight’s own scene and seeded by the planet and the spot, so the same dive always comes down the same way. It is not made by hand for each world. There are two kinds:

- **Smooth:** the ship comes out of the cloud steeply about 900 m up, pulls out onto the track it dove along, and levels onto exactly `ARRIVE`. The flight then goes on from there, the player’s own, under the flight’s chase camera throughout.
- **Crash (from a hot entry):** `lib/landing.js`’s crash runs on the flight’s own ground: a falling body, a strike on a dry spot ahead, a bounce, a plough and a slew to rest. The camera comes round onto the flight’s view of the parked wreck, and the flight goes on with the ship down.

The pure parts are in `src/components/expanse/flight/arrive/`. The flight’s cover holds while the arrival is readied. Every step it waits on (the ground under the strike, the plan, the hull) shares one time, `WITHIN` (4 s). If that runs out, a step fails, or the world is let go, the arrival is given up, and the flight starts at `ARRIVE` as before.

The owner’s six calls were set by the coordinator as defaults, from the owner’s “you don't need it to be super custom”. They are the owner’s to change:

1. A crash ends as a parked, smoking wreck. G gets out and walks, R lifts off, T climbs to orbit.
2. There is no lasting damage, apart from a 20 s smoke trail on lift-off.
3. On water or lava, the dry strike is looked for further off: the plough’s length plus a kilometre round the aim. Only where nothing is dry does the ship skim the surface and pull up into flight. It never ditches and respawns.
4. A hot entry into a landable generated planet dives into its flight as a crash. Giants and pocket universes keep the map’s plunge.
5. There is no Skip, as at Hogwarts. Once the wreck is at rest, any input hands over at once, so a crash is about 9 s without the stick. A skim is the crash’s kind on a wet world and keeps the same bound: any input hands over once it is level along the surface, about 5 s in, and it pulls up onto `ARRIVE` by itself only if there is none. No kind keeps the stick past `HANDS_BY` (9.6 s).
6. Every hull comes down this way, garage builds included: the flight already flies any hull.

## Consequences

- Every generated planet gets an arrival with nothing made for it. What differs between planets is seeded: the side it turns from, the aim and the strike, the speed, the colours (`look.js`: the deck dived through, the ground’s paint, the water’s).
- The smooth arrival starts about 580 m higher than the flight used to, so the ground streams in finer as the ship comes down. Holes in the ground on the way down are measured, not assumed away.
- A crash’s strike and plough need real leaves under them before the cover lifts, not the coarser covers streamed first. Planning on drawn heights is what keeps the wreck on the ground it is seen on.
- A hot dive into a generated planet no longer leaves a crater on the map.
- What is drawn is the flight’s own ship, plus one instanced mesh of puffs and one furrow, drawn in three’s own look (`lib/three/landingClassic.js`). The cost is the smoke’s overdraw, near the camera and only while it lasts.
- With motion calmed there is no smooth arrival. A crash starts parked where the wreck came to rest, smoking, with no fall.

## Revisit when

- The owner wants a planet, or a kind of planet, to come down its own way.
- Holes in the descent or the smoke’s cost cannot be brought under the flight’s budgets.
- A ship the flight flies is too unlike the Falcon for its crash to look right.
