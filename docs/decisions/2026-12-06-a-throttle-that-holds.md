# A throttle that holds is a choice, with Hold W as it comes

## Context

The ship’s throttle was the key as it was held: let go of W at cruise and it coasted to a stop in 0.28 s. Between the nearest two stations, 140 units apart, that is 42.9 s of W held; the median pair, 242 apart, about 74 s (11.4 s with the boost, which falls back to cruise within 17 units once let go). Flying the map by hand meant a finger on W the whole way. The coordinator asked for a throttle that holds, opt-in, with no new key: X is the ultimate power in flight and the swap on foot, and every other letter is taken on the map, on foot, in the menus or in the guide. The autopilot, a jump, the approach to a world and docking were to fly as they did.

## Decision

The settings gain a Throttle choice, Hold W (as it comes, as it always was) or Set it (`universe/controls.js`’s `THROTTLES`, `setThrottle`, `THROTTLE_SET`). In Set it, a tap of W sets a quarter of the cruise more and a tap of S a quarter less, to the next quarter from between them; held past 0.35 s either runs on at 0.8 a second. The ship holds what’s set with the keys let go. S at nothing, tapped there or held on once the set has run down to it (past 0.35 s more), is the reverse while it’s held, and let go the throttle is at nothing: S held past zero is how it’s zeroed, and no new key is used. The boost held with any of it set is all of it, as W with the boost always was. A controller’s left stick nudges it, up more and back less, 0.6 a second at full stick; its centre holds it (games/pad.js’s dead zone of 0.18 leaves a resting stick at nothing); pulled back at nothing past 0.35 s it’s the reverse as far as it’s pulled; its left trigger is S. A touch screen’s stick works the throttle directly, as ever.

What’s set is the step’s own throttle, so nothing that reads the throttle changes: the approach to a world lifts a held throttle only from ¾ up, so a set ¼ is never lifted (0.83 a second, the cruise’s quarter) and a set full is lifted all the way, to 9 a second, as W held was. The autopilot, a jump and docking fly on their own input, as before, and whatever takes the stick (the autopilot, a jump, the guns’ takeover) or the window losing the keys lets go of the set, so a trip never ends with the ship flying off on an old throttle. The HUD’s speed bar has a mark at the speed set (a DOM tick, `--set`, no draw in the 3D scene), and in Set it the bar is shown where it otherwise isn’t: on the quiet HUD’s strip and under a touch screen’s deflectors. The galaxy has it through the same settings and steering.

## Consequences

Hold W is unchanged to the byte: every row `scripts/map-flight-feel.mjs` measured before is the same. Measured on Set it (the probe’s `set`): a tap of W from still is at 90% of a quarter of the cruise in 0.22 s; S held from a set full at cruise stops it in 1.32 s and 2.05 units, where W let go coasted for 0.28 s; a set half is held hands off with no drift over 30 s. Frames of no time, no number and ten seconds leave the set and the throttle numbers within their range (`controls.throttle.test.js`). Whether Set it should be the default is the owner’s call.

## Revisit when

The owner makes Set it the default, players want a key to zero it at once, or the touch layout wants a throttle that holds.
