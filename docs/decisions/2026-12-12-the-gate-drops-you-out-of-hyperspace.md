# The gate drops you out of hyperspace into the galaxy, as the films do, and the galaxy takes it from there

## Context

The owner, 2026-12-12: “the flying animation to the galaxy after exiting the portal looks weird and I don’t like it”. That was the flyover ([a crossing is one cutscene](2026-12-10-a-crossing-is-one-cutscene.md), [its galaxy in depth](2026-12-10-the-gate-pulls-with-its-beam-then-its-gravity.md)): after the gate crossing’s tunnel (`hyperspace3d/crossingFlyover.js`, `flyoverGalaxy.js`), the tunnel’s far end opened onto the whole galaxy from high over its disc, the ship dived at it, skimmed the arms, swept round the heart toward the system and blasted on into a white, about four seconds of flight and a second of white, and then the galaxy page played its own arrival. Since [the tunnel of a length](2026-12-12-the-great-portals-ride-a-tunnel-of-a-length.md) the tunnel already holds for a TIE wave and for the galaxy’s load (`timeline.js`’s holds, `galaxy/GalaxyView.jsx` letting go once the galaxy has drawn), so the flyover no longer had a load to hide.

## Decision

**The films’ reversion, played by the overlay.** At the tunnel’s end, after its hold, the gate’s crossing drops out of lightspeed (`hyperspace3d/reversion.js`, pure, its curves the smoothstep fall, rise and bump proved in `proofs/Proofs/Emerge.lean`): the streaks snap back to points in 190 ms, the ship jolts toward the camera as it brakes and the view shakes (settled in 200 ms), a blue-white flash peaks at 210 ms and is gone at 540, the tunnel lifts off the page only under it, and the overlay is done at 560 ms. No long white.

**One arrival, the page’s ship continuous.** The galaxy is told as the reversion begins (`lib/emerge.js`’s `emerge`), puts its first ship where its chase camera has it, the gate home straight behind it (`galaxy/homeGate.js`’s `gateBehind`), and plays no drop out of its own: no lens kick (`state.jump.crossed`), only the ship easing off its rush. The ride ship is held at the chase view’s place through the reversion (`crossing.js`’s `CHASE_VIEW`, which a test holds to the page’s chase camera), jolted, and faded under the flash onto the page’s own in the same place, gone by the flash’s peak.

**The page waits for the overlay however slow it runs.** Every crossing’s word to its page now times out 30 s after the overlay’s last drawn frame, not 30 s from a gate’s start: in software GL a gate with its TIE wave ran past 30 s and the galaxy brought its ship out under the tunnel.

**Gone with the flyover**: `crossingFlyover.js`, `flyoverGalaxy.js`, the galaxy’s face for it (`galaxy/shared/gateway.js`), `lastSystem.js`’s `openingMark`, and their proofs in `Emerge.lean` (the log spiral, its bend, its height, its gas and its distance flown). The galaxy no longer `tell`s the overlay its system; `lib/emerge.js` keeps `tell` and `emergeWhere` for an overlay that wants it.

## Consequences

A gate crossing is about five seconds shorter, its tunnel the films’ end to end. The overlay draws no second scene (no galaxy of 11,600 points, no clouds), so nothing is warmed for it before its clock starts. Under reduced motion nothing changes: no crossing plays, the jump is the site’s crossfade and the galaxy opens with its ship still. The Lean for the new curves was written without a toolchain to hand (`lake build` is owed on a machine that has one).

## Revisit when

The owner asks for a different way in to the galaxy, or the reversion reads too quick or too slight at 60 frames on a real chip or a supported tablet (`REVERSION`’s numbers), or the galaxy’s chase camera changes (`CHASE_VIEW` follows it by its test).
