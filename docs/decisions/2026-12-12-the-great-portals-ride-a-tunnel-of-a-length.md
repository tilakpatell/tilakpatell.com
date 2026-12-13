# The great portals ride a tunnel of a length, under real fire, both ways

## Context

The owner, 2026-12-12: “the portal once you enter the Star Wars universe is not like Rick and Morty in terms of letting us have a actual length of portal animation, also the actual blaster shots and ship as well as the deflector stuff sucks and is super limited in both tunnel animations. In the Rick and Morty portal once your inside tunnel the end of the tunnel is weird as it's the portal but 2D and doesn't look good. Also when you exit the portal to the Star Wars galaxy or Rick and Morty the portal to go back should be behind you as you came out from there and the portal back should also have a tunnel effect. The animation for going into the portal for Star Wars galaxy is also not great and is choppy.”

Through the Rift the tunnel held until the Gromflomites’ wave was done ([Rick’s portal crossing](2026-12-11-ricks-portal-crossing.md)); through the Star Wars gates nothing held it but the ride’s 2.2 s, so a warm galaxy cut the tunnel short. The bolts were two eight-sided cylinders, read end on as a thin stick; the deflector a plain rim; the ship rode still under fire ([the fire](2026-12-11-a-crossing-is-shot-at-and-parried.md)).

## Decision

**The gates hold for a wave of their own.** TIE fighters come through both Star Wars gates in pairs, a leader and its wingman, after the Star Destroyer has opened up (`crossingFire.js`’s `TIES`), fire their twin cannons and peel off past the camera, and the crossing holds its tunnel till their wave is done, on the encounter’s clock, as the Rift holds for its Gromflomites: about eight seconds. They are the map’s own TIE, built in code (`universe/trafficModels.js`, through `universe/shared/foes.js`, the Gromflomites’ way), so no new model is fetched.

**A bolt is a capsule of light on the screen.** Each end’s width is its world width at its own depth, so a bolt coming at the camera reads as a hot head in its glow; a white core in a coloured glow, its tail dimmer. Every shot flashes at its muzzle; strays go wide and whip past the camera, there to be seen and not parried. A bolt turned back blows a TIE out of its lane in a fireball, bursts on a Star Destroyer’s hull, or pops a Gromflomite in the show’s flat colour and ink.

**The deflector reads.** A shield with a lattice of hexagons, a pulse from the side a bolt comes from as it is raised, a ripple running out from where one meets it (the show’s in two bands of lime with an ink rim); a ring closing on the ship as a bolt comes in, white once a press would turn it; “Deflected! ×3” for bolts turned in a row.

**The ship answers the fire.** It weaves while the fire is on, banked into its slide, flicks its roll toward a bolt as the deflector goes up, and is knocked aside by one let through, on critically damped springs (`rideShip.js`’s `react` and `evade`); the fire aims where it is.

**The Rift’s tunnel ends in a portal, not a picture of one.** The flume runs on to a lip in depth, inked and cel-shaded, with the shared Rick portal’s face down a funnel inside it (`crossingRift.js`’s `exitView`, `riftExit.js`), so the end comes nearer as a mouth and not a flat disc; the way home through Rick’s portal rides the same flume.

**The way in is drawn before it is shown.** The gate’s choppiness was the chip’s first draw of each picture (the traffic coming on, the tunnel coming in, the galaxy opening, a fifth of a second each in software GL), not the overlay’s code (1 ms a frame). So a crossing draws each of its scenes once out of sight before its clock starts, while the map’s shot still holds (`hyperspace3d/scene.js`’s `warmed`); a hitch under a stall is shown as 2.5 frames and its time paid back over the next ones (`timeline.js`’s `ride`), not skipped; the gate’s mouth and the flyover’s clouds shade only where they show. Worst frames in software GL: the pull 250 → 67 ms, the galaxy opening 233 → 83 ms. The price: the overlay’s first frame comes some 550 ms later in software GL, the map’s shot holding still meanwhile.

**The way back is the way you came.** Out of a Rick portal into the Curve, the portal stays open behind the cruiser and is its portal home (`curve/emergeOut.js`’s `homeFrom`, `keepHome`): it takes nothing till the ship is clear of its mouth, stays open while the ship is within 120 units, and shuts as a left portal does past that, or when the gun or U opens another. Through it, a short goo tunnel runs away from its face (`curve/portalTunnel.js`), so it reads as a way in. Out of the gate into the galaxy, the gate home hangs straight behind the ship, the mouth it has just burst out of, with its own tunnel already in it (`galaxy/homeGate.js`’s `gateBehind`), where there is room; else in view, as before.

## Consequences

A gate crossing lasts as long as a Rift crossing whatever the galaxy’s load; a pilot may let every bolt through and still arrive. The foes’ module is now fetched as either great portal warms, not only the Rift. Come into the Curve, the portal home is behind the ship rather than ahead, so U still opens one ahead for a pilot who has flown on; come into the galaxy, the first gate home is behind you, and in view only in a system where the spot behind has no room.

## Revisit when

The eight seconds feel long on a supported tablet, or a bolt’s glow costs too much on the low tier.
