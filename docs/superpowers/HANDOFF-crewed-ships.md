# Hand-off: two to a ship, and the interiors’ light

A lane of the universe map: two visitors online in one ship, one flying and one on the guns, each as the crew’s pair (Rick and Morty, Han and Chewie, Luke and Artoo, Walt and Jesse), and every interior lit by the star you see through its glass. It plays end to end with the dev preview: a gunner seated in each of the four gun stations, riding the pilot’s ship, aiming, firing, venting, the first-person HUD over it, and the four cockpits in flight lit from the map’s star, red with the shields low. Two browsers on the real relays have not yet been seated together (“Left”). Open work in the universe as a whole is in [its hand-off](HANDOFF-universe.md); this lane’s is here.

## The designs

- `specs/2026-12-09-ship-interiors-and-crewed-ships-design.md`: what was asked, the cabin rig (A1), the detail at each distance (A2), the instruments (A3), the cost (A4), the pairs and the crew pack (B1, B2), the ride (B3), the turret (B4), the stations (B5), the gunner’s HUD (B6), the pilot’s side (B7), a fight, the edges and trust (B8 to B10), the maths, the files and the owner’s questions.
- `evidence/crewed-ships/README.md`: how smooth the ride is against the map’s line, the four stations from the seat, the four cockpits’ light.

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “two to a ship” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Two browsers seated on the real relays.** The crew pack is tested on one bus with two links (`crew/rules.test.js`), and the seat is seen through the dev preview (`__universeDebug.gunner`); no two browsers have yet seated each other over Nostr. Do it as `scripts/online-check.mjs` does for the party, with the pilot flying a circle and the gunner firing at a hunter: the hit should land as the pilot’s (`hhit`).
- **On a supported tablet**, by the owner: drag to aim, the Fire, Zoom and Target buttons.
- **The pilot’s side, the rest of B7.** The turret turns on the pilot’s ship and the HUD names the gunner; the gunner’s target bracketed in the gunner’s colour, and the Falcon’s quad-gun power withheld with a gunner aboard, are not done.
- **The gunner’s HUD, the rest of B6:** the pilot’s face beside the callsign (`pairs.js` has `pilotFace`), and the warning when something closes from behind.
- **The cabin probe (A1, the fill).** The flight still lights a cockpit that brings no environment with the RoomEnvironment probe; `cockpit/cabin.js`’s `cabinEnvironment`, made once per cockpit from its look and tinted by the region’s sky, should replace it.
- **The Falcon’s intro key.** `vehicles/falcon.js` sets its key from the suns and overwrites it on the next line (603 to 604). In flight the rig now turns the key every frame, so only the intro still has the fixed one; fixing it changes the intro’s framed shot, so look at it first (`scripts/cockpit-shots.mjs falcon`).
- **The cockpits’ detail pass (A2, A3),** a lane each: within an arm, the cabin, through the glass; the screens reading the flight. The X-wing’s Artoo is still not drawn behind the pilot’s head.
- **The owner’s questions** (the design’s last part): a seat swap mid-flight; Artoo’s guns or the torpedoes’ guidance.

## Checks

- `npx vitest run src/lib/flight/ride.test.js src/lib/flight/turret.test.js src/components/universe/online/expansions/crew src/components/universe/ride src/components/cockpit/rig.test.js src/components/cockpit/rigLights.test.js src/components/cockpit/stations`: the ride (its ends, its continuity, the delay, the snap, the camera at 4,000 u/s with jittered arrivals), the turret (arcs, slew, heat’s latch and how long a held trigger takes to lock and vent), the crew pack (each lie turned away, two links seated on one bus), the seat controller (the kit, the station, cadence and heat, the keys, the pilot’s turret), the HUD, the rig (the key into the ship’s frame, the glass, the tiers, the alarm, every light a real number) and the stations’ budgets.
- `cd proofs && lake build`: `Proofs/Crew.lean`, clean, no warnings.
- `npx jiti docs/superpowers/evidence/crewed-ships/measure.mjs`: the ride against the map’s line, the evidence’s table.
- `node scripts/crew-shots.mjs <out> high` with the dev server up: each station from the seat at three aims, no errors, and a frame’s draws and triangles; its pictures looked at.

## The owner’s rules

- 2026-12-09: “I want you to outline specs to make the interiors of all of the ships perfectly detailed and lighting is perfect. I also want you to allow a mechanic where people can share a ship and one can be rick and the other morty (same with other characters) where one can fly and the other can shoot and has a ui in first person adn stuff. Make it super amazing and speced.”
