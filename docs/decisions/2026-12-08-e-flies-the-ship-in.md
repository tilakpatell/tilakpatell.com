# E at a planet flies the ship in, slowly or into the ground, by how fast it was going

**Date:** 2026-12-08 · **Status:** accepted · **Where:** `src/components/universe/landing/approach.js` (tested), `src/components/universe/scene.js` (`goIn`, `fly`), `src/components/universe/words.js` (`LAND_WORDS`), `scripts/approach-check.mjs`

## Context

The owner’s ask: “fix the animation where we press e and go into a planet instead we have the planet slowly fly or crash in really fast depending on the speed”, with the physics worked out properly.

What E did, read from the code on `main` at `6fd09f9b`: at a planet (`state.at`), E called the page’s way in (`Universe.jsx`’s `go`), which played the scene’s camera dive (`scene.js`’s `dive`, `flight.js`’s `DIVE_MS`, 0.6 s): the camera zoomed onto the planet on a cubic ease while the ship’s model drifted a quarter of the way toward its middle, then the page went. Speed made no difference. Flying in by hand already had both endings ([every planet’s way down or its crash](2026-12-05-every-planet-has-its-way-down-or-its-crash.md)): at a speed a landing allows (`entry.js`’s `ENTRY.fast`, 10) the air takes the ship down through its cloud and on into the world; faster, it carries on into the ground and crashes, and the crash takes the page on into the world.

## Decision

E flies the ship in under its own physics, and hands the end to what flying in by hand meets. How fast it was going as E was pressed (`entry.js`’s `velocityOf`, by `ENTRY.fast`) says which:

- **At that or under, the glide.** The ship comes round onto a line down into the air a little ahead of under it, gathers speed to the approach’s cruise (`SHIP.approach`, 9) and brakes so it meets the air’s top at `APPROACH.entry` (6), braking where `v² = entry² + 2·brake·d` says it must. There the air takes it as one flown in: the dive, the cloud deck, the world.
- **Over it, the plunge.** The ship comes round onto the planet’s middle and the engines go flat out on top of its pull: through the air too fast for it to take (its line said) and into the ground, where `approachStep` says a crash as the step does, and the scene’s crash takes the page on into the world.

The physics: a planet pulls as a mass does, μ/r² toward its middle, μ set by `APPROACH.gravity` at its ground. The ship is a point flown nose first: its speed changes by the pull and the engines along the nose, and its nose turns by the pull across it, over its speed, and by the pilot, within a turn rate. So ½v² − μ/r changes by the engines’ work alone (the tests hold it to a ten-thousandth of μ/r at the ground). The motion is worked out in steps of 1/240 s whatever the frame rate, reading the gravity half a step on (good to the step’s square). Gliding, the engines hold the ship against the pull’s sideways part and never give more than `APPROACH.thrust`.

It is E’s and Enter’s alone (and the touch prompt’s, which presses E), in flight, in either seat. A station, the gate, the whole map’s view, less motion and a planet the NX-5 removed go the page’s way as before, as do the panel’s button and the nav map’s “straight in”. The stick takes the ship back (`takeover`); a glide the air didn’t take gives up and goes the page’s way.

## Consequences

- From where a ship parks at a big world, still, the glide takes about six seconds of the scene’s clock to the air, then the dive’s 2.1 s; at a Rick and Morty moon, about two. At the boost the plunge hits a big world at about 37 map units a second in about two seconds, a moon at about 20 in under one.
- A plunge is a crash like any other: the hold goes to a pod where it went down.
- The old camera dive still plays for the panel’s button and the nav map, so E and the button now differ.

## Revisit when

The owner wants the panel’s button to fly in too, or a speed in between (a slow plunge, a hard landing) to be its own ending.
