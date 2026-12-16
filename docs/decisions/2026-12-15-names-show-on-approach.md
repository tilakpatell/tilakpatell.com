# A place's name shows on approach, not because it is drawn as itself

## Context

The owner, 2026-12-15, of a 4K Ultra frame on main: name tags over the flight view on the home worlds and stations ("Projects", "Travel", "Home", "Terminal", "Experience", "Résumé"), the Sun and a great portal, with their distances; his rule since the morning: "I dont like how the current sky highlights our custom planets ... If we want to go there we will see the name or open the map". #2656 and #2657 took the beacons and glows away, but a name still showed for every place `farStars.js`'s `kOf` counted as itself (under 1), which is everything within 20 of its reaches: from the home system, all of them at once.

## Decision

In flight a name shows on approach (`aim.js`'s `nameNear`: within `NAME_NEAR`, 8, of its reach, the galaxy's own number), aimed at (the nose within `NAME_CONE` with nothing else aimed), picked or gone to, or with the whole map in view. Being drawn as itself no longer names a place. A place with no reach known is on approach only once it is wholly itself (`kOf` 0).

## Consequences

- From the home system's middle no home world or station is named until the ship closes to eight of its reaches, aims at it, or picks it; the map names everything as before.
- On foot the same distance from the parked ship holds, so the world you stand on and its station keep their names.
- `aim.test.js`'s guard fails if a world or station drawn as itself, off the nose and not picked, is named in flight beyond `NAME_NEAR`.

## Revisit when

The owner asks for a name sooner or later on approach, or a place's reach is wrong for how big it looks.
