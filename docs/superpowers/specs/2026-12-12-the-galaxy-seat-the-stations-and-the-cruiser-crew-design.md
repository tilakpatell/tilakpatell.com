# The galaxy’s seat, the gun stations and the cruiser’s crew

The owner asked, on 2026-12-12: “The galaxy’s cockpit and the four gunner stations don’t have live reflections yet. They’re listed in the hand-off. The gunner’s side of a cruiser crew is still deferred, because it needs a change to the crew link / Do this”. Both were left in [the crewed ships’ hand-off](../HANDOFF-crewed-ships.md). The first follows [the seat reflects the sky](2026-12-12-the-seat-reflects-the-sky-design.md); the second follows [two to a ship](2026-12-09-ship-interiors-and-crewed-ships-design.md), B1 and B2.

## What is wrong today

- The universe map’s seat reads a live cube of the cabin and the map’s sky (`universe/seatProbe.js`). The galaxy’s seat prepares its cabin through the same `cockpit/flightCabin.js` but passes no `live`, so its metal and glass reflect a sphere painted once, as the cockpit is built. The star in the window moves; the glint on the dash does not.
- The four gun stations (`universe/ride/`) reflect their own painted sphere (`cockpit/cabin.js`’s `cabinEnvironment`), whatever the ridden ship faces.
- The pilot’s cockpit seats who is aboard a cruiser (`universe/cabs.js`’s `cabCrew`: Morty driving with Rick beside him, or two Ricks when the gunner flies a cruiser of their own). The gunner’s side knows neither. Its HUD and lines name the ship’s pair, Rick at the wheel and Morty in the bubble, whoever the two played on foot. The pilot only guesses the gunner from their ship’s kind, so a gunner who boarded their own cruiser as Morty sits beside the pilot as Rick.

## The design

### The galaxy’s seat

- The galaxy imports the universe only through `universe/shared/` (its pinned list, `shared/shared.test.js`). `shared/rig.js` gains `createSeatProbe`, `createSeatSky` and `seatProbeLevel`.
- `galaxy/scene.js` builds its cabin with `live`, as the map does: the level for its tier (none on low or the node renderer; `window.__tpNoLive` keeps the painted sphere in development), and an outside of the galaxy’s own environment turned by its ship (`createSeatSky`). The galaxy sets no `environmentRotation`, so the ship’s turn alone takes the sky into the cabin’s frame.
- `cabFrame` steps the probe a face a frame, with the key from the same `shipLight` that lights the cabin.
- The galaxy’s key is the light’s position, not a unit direction. `createSeatProbe` now takes a key of any length and reads only its way, so the 0.1 rad turn that takes the cube again means the same on either map.

### The gun stations

- `ride.js` gets the map’s environment from the scene (`env`). From mid up (a tablet’s high is mid, as the station’s own detail already is), a station gets a `createLiveProbe` boxed about its eye, its pictures sharpened to the level’s anisotropy. The first cube is of the sky alone, the station fitted to it, before its first frame, as the seat’s is.
- Each frame steps the probe in the ridden ship’s frame, with the key the station is lit by. Letting the station go frees the probe and its generator.
- Low and the node renderer keep the painted sphere.

### Who is who in a cruiser (`ride/pairs.js`, the crew link)

- `pairs.js` gains the rule both sides read. `crewWho(v)` is Rick, Morty or no one. `crewOf(kind, { pilot, gunner, gunnerKind })` is the cruiser’s two: at the wheel whoever the pilot played on foot; at the gun whoever the gunner did, or, where the gunner says no one, a second Rick when they fly a cruiser of their own, else the other of the two. `pairFor(kind, crew)` is the ship’s pair with those two names and faces in it. Every other ship’s pair is the same whoever is aboard.
- `cabCrew` becomes `crewOf` with the gunner’s word (`gunnerWho`) put before the guess from their ship.
- The crew link’s words carry an optional `w`, `'rick'` or `'morty'`: who the one saying it is in a cruiser of their own, from the kit the scene gives the pack (`who`: whoever you played on foot in the ship you fly). The pilot’s `offer` and `seat` carry the pilot’s. The gunner’s `ask`, `yes` and `aim` carry the gunner’s. A no or a bye carries none. The pilot knows the gunner’s at seating, from the yes or the ask, and the gunner the pilot’s from the first beacon. A change of who is said at once by the pilot (a beacon) and with the next aim by the gunner. A change of seats keeps each side’s word: the one who flew it sits at the gun as whoever they said they were.
- It is a label. It moves no ship and lands no hit, and a lie only renames a face. Anything but the two is read as no one. A client from before it sends none, and is guessed for as before.
- The HUD draws every face once in each place (eight in all), keyed by the face it is rather than the ship. `ride.js` writes the face to show into each place, so a cruiser can show Rick or Morty in either seat. The lines, the panel and the invite name the crew by `pairFor`.

## What is tested and how it is checked

- `seatProbe.test.js`: the key read by its way, whatever its length. `shared.test.js`: the rig’s new names.
- `ride.test.js`: a station gets its probe from mid up, takes the sky alone, is fitted once, steps a face a frame and frees it all on leaving. The kit carries `who`; the pilot’s side reads the gunner’s word; the HUD’s faces are written by seat.
- `pairs.test.js` and `cabs.test.js`: `crewWho`, `crewOf` and `pairFor`, and the cockpit seated from the gunner’s word over the guess.
- `crew/rules.test.js`: `w` read on each word and junk turned away; Morty at the wheel so Rick at the gun; two Ricks and two Mortys; an ask; a change of who; a change of seats; a client from before it.
- `GunnerHud.test.jsx`: each face drawn once in each place.
- Draw calls: the galaxy’s seat and a station add the probe’s face a frame, one background draw and the cabin’s draws within it, as the map’s seat does. The frame’s own draws do not change.

## Not in scope

- Figures in the gun stations: they have none, so the gunner’s side is names and faces.
- A real GPU’s measure of the probe, as for the map’s seat (the hand-off).
- The galaxy’s ships other than the four that have cockpits.
