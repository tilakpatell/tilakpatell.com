# The Star Wars gate reels you in on its beam, then its gravity swirls you into its eye; a trip to it stops out past the beam, and the flyover’s galaxy is in depth

## Context

The owner, 2026-12-10, after [a crossing became one cutscene](2026-12-10-a-crossing-is-one-cutscene.md): “I want you to make the gravitational pull for Star Wars portal and make it even better. Also I don’t like how the galaxy is 2D and then the ship flys there. Also spawn the ships further away when we jump to the portals”. Asked how the gate should pull, “Beam, then gravity”: the beam catches you far out and drags you in, and near the gate its gravity takes over and swirls you down into the eye. Asked which ships, “My ship, jumping to the gate”.

The gate’s pull (`universe/pull.js`) was a tractor beam only: a cone at 6% opacity, hard to see, and the ship reeled straight in along it. The flyover (`hyperspace3d/crossingFlyover.js`) skimmed the galaxy miniature’s painted disc, a flat sheet seen from ten units over it. A hyper jump to the gate parked the ship 222 units from its middle, inside its 218-unit ring and deep in the beam, so a jump there was over before you saw the gate.

## Decision

- **Beam, then gravity.** The beam catches you as before and is now seen (`universe/gravityWell.js`): a cone of light from the gate’s mouth to the ship with rings running down it toward the gate, and motes of light streaming down it from round the ship, rushing on ahead to the gate. Where it used to lock you to the gate’s axis, the gate’s gravity takes over: the ship falls on a spiral round the line from the gate through it, out past the mouth’s rim half way in and back on that line at the eye, about two turns always the one way, streaks of light falling into the eye round it, the camera riding close behind the ship and looking past it into the eye, so the gate and the sky turn round the eye as you go round, and shaking harder as the ship nears it. The words on the HUD say so: “Caught in the gate’s gravity: it’s taking you down”.
- **A trip to the gate stops out past its beam**, 1.25 of the beam’s reach from it (`nav.js`’s `GATE_OUT`), facing it, so you fly into the beam yourself. A trip that goes on through the gate (a galaxy system’s, `via: 'starwars'`) still parks at its mouth.
- **The flyover’s galaxy is in depth** (`hyperspace3d/flyoverGalaxy.js`): clouds and stars of the miniature’s own arm rule, thick above and below the disc, fly past the ship as it skims; the painted gas is turned down to three tenths as it nears, so the disc is seen as a sheet only from far.

## Consequences

- The pull takes as long from the lock to the eye as it did (the spiral rides on the same haul along its axis); boosting still breaks free only while the beam has you, and the Rift’s grab is as it was.
- 800 streaks, 480 motes and a beam are drawn only while the gate has you; nothing is added to the frame loop.
- The framing shot that stood back to fit the whole gate is no longer used at the gate (the Rift keeps it): a ship swirled out past the rim would be a speck from there, lost among the streaks.
- A jump to the gate stops about 5,600 units from it, 1,100 short of the beam’s reach: you fly the rest yourself, and the beam takes you from there.
- The flyover draws about 11,600 more points through the crossing’s four seconds of galaxy, on the overlay’s own canvas.

## Revisit when

- The owner asks for the pull, the park or the flyover changed.
- The beam’s reach changes (the park follows it through `GATE_OUT`), or another portal is given a beam.
- The galaxy miniature’s arm rule changes (`flyoverGalaxy.js` follows `galaxy/shared/gateway.js`’s).
