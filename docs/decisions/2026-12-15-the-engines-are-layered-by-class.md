# The engines are layered by class

## Context

The owner, 2026-12-14: “The speed rate of the various ships makes no sense and the sound needs to be improved”; then, of the recordings from the films and series, “accuracy is key”. Every flight sound the visitor's ship makes, and what was wrong with it:

| sound | before | what was wrong |
| --- | --- | --- |
| idle and thrust | one recording looped a ship (`sounds.js`'s `ENGINES`), its pitch, lowpass and level following the speed alone, to `FLAT_OUT` 12 map units a second | no change with the throttle: opening it did nothing till the ship moved; past 12 (a third of the way up a boost) every speed sounded the same; no low end under the films' engines |
| the boost | 0.04 more pitch and 15% more level, plus a one-off burst through the crew's panel (`boostSound`) | no afterburner held while it burns; the burst never played in the Curve, which has no crew's panel |
| braking | nothing | the retros were silent |
| winding down | every target eased in 0.15 s, up and down alike | no tail: letting go cut down as fast as it spooled up |
| super speed | the same as the top of the boost | nothing more |
| the RV | a car's idle pitched up to 1.45 times flat out | a chipmunk at speed |
| the cruiser and the RV | Kenney's `spaceEngine_000` and a car's idle off Myinstants | stand-ins, not the shows' (the shows' are not in the repository) |
| a ship going past | a TIE's and an Interceptor's own screams; for everything else one 1.1 s band of noise swept up | an X-wing, a freighter, a saucer and a car all went past as the same rush, though the X-wing's own pass from the films sat in the repository as its boost |

The recordings themselves measure clean (96 kb/s mono, peaks −6.4 to −8.7 dBFS, no clipped sample, the long runs' joins crossfaded), so none was remade.

## Decision

Every recording stays, as the owner's rule says (a new sound is added, never swapped). Under each ship's recording play three layers designed for its class of ship, made from what that class of engine is and labelled as matches: its body, its afterburner's burn and its retros. The classes are a starfighter's howl (the X-wing), a freighter's rumble (the Falcon), a small saucer's whine (Rick's cruiser), a big engine's idle (the RV) and a capital ship's drone (the Star Destroyer). They are rendered offline by `node scripts/ship-sounds.mjs` (`scripts/audio/engineDesigns.mjs`), on the one tool the Rick lane wrote for its sounds (`scripts/audio/synth.mjs`): seeded, the same files every run, nothing fetched and no key.

How much of each plays, and the recording's pitch, tone and level, is one pure rule, `engineMix.js`, read from what the picture reads: the throttle, the speed as a share of the cruise, and the speed feel's eased levels of the boost and of super speed (`lib/flight/speedFeel.js`), which `flightRig.js`'s `driveShip` hands every map's engine. So the same ship sounds the same in the universe map, its pockets, the galaxy and the Curve. Every level rises in 0.12 s and falls in 0.6 s, so an engine winds down with a tail. A ship going past with no recording of its own goes by with its class's designed pass; an X-wing with its own pass from the films. The Curve plays the boost's burst itself.

## Consequences

- The throttle is heard before the speed comes up, the boost's burn holds while it burns and goes on the boost's own curve, super speed lifts it further, and braking fires the retros.
- Twenty files, 1.3 MB, in `public/audio/engines/`; `engineSounds.test.js` holds that every flown ship has its recording and its three layers and that nothing with an engine passes as a bare rush.
- No session has heard them: they were set by their numbers (the classes' bands, the levels by RMS), not by ear. That is the owner's to judge, and a recording of the real thing replaces its match by one row.
- A capital ship's class, a sub-bass drone with a slow throb, sits under the Star Destroyer's engine (the Falcon's run played two fifths lower, the site having no capital ship's recording).

## Revisit when

The owner supplies a cleaner recording of a ship (the cruiser's, the RV's, a Y-wing's pass), or the one table of every hull's speeds lands, when each ship's engine reads its own speeds.
