# Hand-off: two to a ship, and the interiors’ light

A lane of the universe map: two visitors online in one ship, one flying and one on the guns, each as the crew’s pair (Rick and Morty, Han and Chewie, Luke and Artoo, Walt and Jesse), and every interior lit by the star you see through its glass. It plays end to end with the dev preview: a gunner seated in each of the four gun stations, riding the pilot’s ship, aiming, firing, venting, the first-person HUD over it, and the four cockpits in flight lit from the map’s star, red with the shields low. Two browsers on the real relays have not yet been seated together (“Left”). Open work in the universe as a whole is in [its hand-off](HANDOFF-universe.md); this lane’s is here.

## The designs

- `specs/2026-12-09-ship-interiors-and-crewed-ships-design.md`: what was asked, the cabin rig (A1), the detail at each distance (A2), the instruments (A3), the cost (A4), the pairs and the crew pack (B1, B2), the ride (B3), the turret (B4), the stations (B5), the gunner’s HUD (B6), the pilot’s side (B7), a fight, the edges and trust (B8 to B10), the maths, the files and the owner’s questions.
- `evidence/crewed-ships/README.md`: how smooth the ride is against the map’s line, the four stations from the seat, the four cockpits’ light.
- [Cockpit light and materials](../research/2026-12-11-cockpit-light-and-materials.md) compares the BF2 web port and engine with the view from the seat.
- `specs/2026-12-12-the-seat-reflects-the-sky-design.md`: the seat’s live reflections, a cube of the cabin and the map’s own sky box-projected the way Battlefront II lights a room, taken again as the light turns.

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “two to a ship” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Two browsers seated on the real relays.** The crew pack is tested on one bus with two links (`crew/rules.test.js`), and the seat is seen through the dev preview (`__universeDebug.gunner`); no two browsers have yet seated each other over Nostr. Do it as `scripts/online-check.mjs` does for the party, with the pilot flying a circle and the gunner firing at a hunter: the hit should land as the pilot’s (`hhit`), the pilot should see the bracket on it, and a swap should leave the ship flying on.
- **On a supported tablet**, by the owner: drag to aim, the Fire, Zoom and Target buttons, and the swap.
- **The gunner’s side of a cruiser crew.** The pilot’s cockpit now seats who is aboard (Morty driving with Rick beside him, or two Ricks when the gunner flies a cruiser of their own: `universe/cabs.js`’s `cabCrew`); the gunner’s station and HUD still show the ship’s pair as Morty in the bubble and Rick at the wheel (`ride/pairs.js`), whoever they are. The other ships seat their pair whoever you are.
- **The seat in flight on a real GPU.** The cover pass’s gain is measured in software GL ([the numbers](evidence/crewed-ships/README.md#the-seat-in-flight)), where a cockpit’s shading is dear and draws are cheap; on a GPU the extra draws could outweigh it. Measure with `seat.mjs` on one, and turn `post.cover.on` off by tier if so. The live reflections’ cost is measured there too ([the numbers](evidence/crewed-ships/README.md#the-seat-reflects-the-sky-2026-12-12)): `NOLIVE=1` against without, and if a retake’s face shows as a hitch, lower `seatProbe.js`’s `SEAT_PROBE.size` for that tier rather than take the probe away.
- **Live reflections in the galaxy’s seat and the gunner’s stations.** The universe map’s seat reads a live cube (`seatProbe.js`); the galaxy’s seat prepares its cabin through the same `cockpit/flightCabin.js` but passes no `live`, so it keeps the painted sphere, and the four gun stations (`ride/`) keep theirs. Each needs its own sky (the galaxy’s environment, turned by its ship) and a `createSeatProbe` stepped in its frame.

## Checks

- `npx vitest run src/lib/flight/ride.test.js src/lib/flight/turret.test.js src/components/universe/online/expansions/crew src/components/universe/ride src/components/cockpit/rig.test.js src/components/cockpit/rigLights.test.js src/components/cockpit/stations`: the ride (its ends, its continuity, the delay, the snap, the camera at 4,000 u/s with jittered arrivals), the turret (arcs, slew, heat’s latch and how long a held trigger takes to lock and vent), the crew pack (each lie turned away, two links seated on one bus), the seat controller (the kit, the station, cadence and heat, the keys, the pilot’s turret), the HUD, the rig (the key into the ship’s frame, the glass, the tiers, the alarm, every light a real number) and the stations’ budgets.
- `npx vitest run src/components/cockpit/vehicles/cruiserHands.test.js src/components/cockpit/vehicles/cruiserMate.test.js src/components/universe/cabs.test.js src/lib/three/depthMask.test.js src/components/universe/post.test.js`: the cruiser’s arms (the grip round the bar, the cuff at the wrist, the wrist within 16° on the rim as the wheel turns, the elbow below the shoulder), who sits where, and the cover’s mask.
- `npx vitest run src/components/universe/seatProbe.test.js src/components/cockpit/flightCabin.test.js src/components/cockpit/liveProbe.test.js`: the seat’s live reflections (when the cube is taken again, the levels, the sky turned into the ship’s frame, the probe taken and fitted before the warm, the cruiser left out, a vehicle’s own sky cleared, the cover still taking what is boxed).
- `node docs/superpowers/evidence/crewed-ships/seat.mjs <kind> high` with the dev server up: the seat in flight with the cover on and off; `NOLIVE=1` with the painted sphere in place of the live reflections.
- `cd proofs && lake build`: `Proofs/Crew.lean`, clean, no warnings.
- `npx jiti docs/superpowers/evidence/crewed-ships/measure.mjs`: the ride against the map’s line, the evidence’s table.
- `node scripts/crew-shots.mjs <out> high` with the dev server up: each station from the seat at three aims, no errors, and a frame’s draws and triangles; its pictures looked at.

## The owner’s rules

- 2026-12-09, the design’s two questions, left by the owner to the second pass (“Fix all of these”) and decided there: a seat swap mid-flight, yes; Artoo keeps his dome guns, the torpedoes left to the pilot. The owner may overrule either.
- 2026-12-09: “Fix all of these and make it amazing and performant also the hands on the wheels and animations make them perfect” (of the first pass’s left list).
- 2026-12-09: “I want you to outline specs to make the interiors of all of the ships perfectly detailed and lighting is perfect. I also want you to allow a mechanic where people can share a ship and one can be rick and the other morty (same with other characters) where one can fly and the other can shoot and has a ui in first person adn stuff. Make it super amazing and speced.”
