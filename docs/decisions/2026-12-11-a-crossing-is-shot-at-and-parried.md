# A great portal’s crossing is shot at, and a timed press turns the bolts back

## Context

The owner, 2026-12-11: “I don’t like how laggy the animation for the Star Wars portal is and I can’t see the characters in then3d ship and stuff. Also make the Star destroyer shoot at us and we can deflect it it in the animation. Same with Rick and Morty but with gromfolimites for that tunnel and it’s random etc.”

The crossings (`src/components/hyperspace3d/crossing.js` and its kin, [the decision](2026-12-10-a-crossing-is-one-cutscene.md)) were a cutscene with nothing to do: the Star Destroyer came out of the gate and passed over, and nothing came at the ship through the Rift. Three things were wrong under them:

- The ride ship’s copy (`shipCopy.js`) left Rick and Morty bound to the page’s skeleton, so they were drawn back at the page’s ship, and every part of the copy made see-through, so the dome was sorted over them.
- The films’ tunnel shader drew the whole screen through the whole gate crossing, before the jump and under the galaxy flyover. The glow and flash passes drew at nothing. The overlay held its pixel ratio of 1.5 however slow its frames came.
- On the map, the gate fleet’s instanced ships made their shaders in the frame they first showed (133 ms in software GL).

## Decision

The ship is shot at while it is inside and at its place: the traffic’s Star Destroyer fires turbolaser bolts in the Star Wars gates, and 3 to 5 Gromflomites come at random in the Rift and home through Rick’s portal (`crossingFire.js`’s `FIRE`, `FOES`, `foesOf`). Each Gromflomite swoops out of the goo, hangs in sight while it fires, then streaks past. A press of Space, a click or a tap raises the deflector for 0.35 s (`GUARD`). A bolt that meets the raised deflector is turned back at whoever fired it, and a Gromflomite it strikes tumbles away. A press that turns nothing leaves the deflector cooling for 0.55 s, so holding the key down does not keep it up: each bolt must be timed, as a parry is. A bolt let through splashes on the shields: the ship takes no damage, because this is a cutscene that leads to the next page, not a fight that can be lost.

The ship copy binds its figures to bones of its own and draws what the page drew solid before its glass (`ownBones`, `GLASS`). A pass that shows nothing is not drawn (`pace.js`’s `shows`). A crossing whose frames come slow lowers its pixel ratio in 0.25 steps, down to 0.75 at the least (`createPace`). The gate fleet shows its instances only once their shaders are made.

## Consequences

- The crossing has something to do for the 2 to 5 s it lasts.
- The fire runs on the crossing’s own clock, its numbers pure and tested. Its drawing is one more group in the crossing’s frame.
- The Gromflomite model is taken from the map’s `trafficModels.js` through `universe/shared/foes.js`, by `import()` as the crossing warms. A Rift crossing whose model did not arrive has no fire.
- The prompt is a DOM pill over the overlay (`deflect.js`). It takes Space only while it is up, and a pointer press anywhere.
- A slow crossing is softer for the rest of its run: the pixel ratio never steps back up.
- Each extra pass and model costs some GPU time, and the fire and pacing have not been seen on a real chip or a tablet.

## Revisit when

- The owner wants the ship to take damage, or a score that carries past the crossing.
- A real chip shows the bolts too faint, or shows the pacing stepping down on a crossing that was smooth.
- Pausing the page’s own drawing under the cover proves safe, which would make the pacing unneeded.
