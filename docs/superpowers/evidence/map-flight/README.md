# Flying the ship on the universe map: the feel, measured

Lane F1, 2026-12-05. What was wrong with flying the ship in space, what changed, and the numbers before and after.

## How it was measured

On a fixed clock in Node, not in a browser: software GL here draws two or three frames a second, which says nothing about feel. `scripts/map-flight-feel.mjs` flies `universe/ship.js`’s `step` through each manoeuvre at a steady frame rate, the runtime’s frame cap applied as on a page (and, where it exists, the scene’s catch-up, `handling.js`’s `catchUp`), and the chase camera as `scene.js`’s `follow` turns it.

```
node scripts/map-flight-feel.mjs --fps 60 --json    # and --fps 20, --fps 10
```

`before-*.json` were made in a checkout of `main` at `1202ca53` with the script copied in; `after-*.json` on this branch. `table.md` is the two side by side:

| measure | before 60 | after 60 | before 20 | after 20 | before 10 | after 10 |
| --- | --- | --- | --- | --- | --- | --- |
| the nose past where a full swing was let go, ° | 11.8 | 2.72 | 10.08 | 1.22 | 9.97 | 1.22 |
| till the nose is still, s | 0.6 | 0.07 | 0.6 | 0.1 | 1.2 | 0.1 |
| pitch past where let go, ° | 14.04 | 3.55 | 12.21 | 2 | 11.73 | 0 |
| roll past where let go (self-levelling off), ° | 17.01 | 7.07 | 14.27 | 4.24 | 11.66 | 4.24 |
| self-levelling from 45°, s | 0.68 | 0.97 | 0.7 | 0.95 | 1.4 | 1 |
| a 100 ms tap of an arrow, ° | 2.54 | 0.95 | 2.53 | 1.19 | 1.17 | 1.12 |
| full swing at cruise, °/s | 114.58 | 114.58 | 114.58 | 114.58 | 113.32 | 114.58 |
| full swing at the boost, °/s | 68.75 | 68.75 | 68.75 | 68.75 | 68.58 | 68.75 |
| rest to cruise, s | 0.83 | 0.83 | 0.85 | 0.85 | 1.7 | 0.9 |
| coasting to a stop from cruise, s | 0.28 | 0.28 | 0.3 | 0.3 | 0.6 | 0.3 |
| braking from the boost, s | 1.93 | 1.93 | 1.85 | 1.85 | 3.7 | 1.9 |
| the view behind the nose in a full swing, ° | 26.37 | 18.6 | 28.38 | 20.65 | 26.71 | 23.97 |
| the view back in line after, s | 0.88 | 0.48 | 0.9 | 0.5 | 1.8 | 0.5 |
| room flown in 3 s of wall clock, of 60 fps | 1 | 1 | 1 | 1 | 0.54 | 0.99 |

(At twenty and ten frames a second the overshoot is read a frame at a time, so its small numbers are coarse.)

## What felt wrong, and what changed

- **A turn let go carried on.** Each turn’s rate eased to rest as slowly as it eased up (about a ninth of a second), so the nose swung 12° to 17° past where the stick was let go: aiming was a swing past and back. Now a turn coming to rest is braked as well (`handling.js`’s `easeRate`, `HANDLING.stop`): 3° to 7°, still in under a tenth of a second, its hardest frame under a third of the rate at sixty a second (`ship.test.js`’s “never snaps the nose round” holds).
- **The view trailed the nose by 26°.** The chase camera slerped after the ship at 4.5 a second; in a full swing the ship and its guns sat well off the view’s middle, and the view took most of a second to come back in line. Now 6.5 (`flight.js`’s `CAMERA_FOLLOW`, the Camera follow setting a share of it): 18.6°, back in line in half a second. The galaxy reads the same.
- **Under twenty frames a second the ship slowed with the frame rate**, while the worlds and the stations kept the wall clock (the universe’s hand-off: a chase from behind was harder on a slow device). At ten it flew 54 % of the room and turned half as far. Now `step` flies a long frame as steps of the cap (up to 0.15 s, `STEP`), and the scene gives the ship and the camera the wall clock’s time (`catchUp`): 99 %.
- **No way to let it slide.** The ship only ever flew along its nose and stopped the moment the throttle was let off (0.28 s from cruise). That stays as it comes; the settings’ new **Flight assist** turned down lets the speed it had slide on across the nose through a turn (swung back onto the nose at its grip, its speed kept), carries a turn on further and coasts it 2.5 to 4 times as far. The autopilot flies with all of it but the brake (its steering was tuned on the old easing: `stop: 0`). A slide into a world bumps off it like the ship’s own speed (`ship.handling.test.js`).
- **No controller.** A gamepad flies it now, the keys’ way round (`controls.js`’s `padAxes`): the left stick the throttle and the roll (or the turn, with A and D set to turn), the right stick the nose, the left bumper or A the boost, the left trigger the brakes, the right trigger the guns. A controller plugged in wakes a resting map.

## Not measured

Feel on a real chip and a real controller; a phone’s touch stick, which goes through the same step and so gets the same stop. The browser was not used for these numbers.

## Bumping into things (the second pull request, 2026-12-05)

`node scripts/map-flight-feel.mjs --json`’s `bump`: a world 3 across, met at cruise (1.5 at 70°) with the throttle held, five seconds. Before is `main` at `f5fe4aed`, the script copied in.

| met into its face | bumps told, before | after | against it, s, before | after | speed after, before | after |
| --- | --- | --- | --- | --- | --- | --- |
| 20° | 43 | 1 | 0.77 | 0.02 | 3.3 | 3.3 |
| 45° | 197 | 1 | 3.28 | 0.02 | 0.05 | 3.3 |
| 70° (at 1.5) | 99 | 2 | 1.67 | 0.52 | −0.02 | 1.5 |

Before, each frame against a face took the bounce off the speed again, and nothing turned the nose off it: it stuck and stopped dead, told as a bump (a thud, a pop, a shake) every tenth of a second. Now it glances off slantwise and bounces back steeper (`handling.js`’s `glance`), is told once, and pressed into a face it scrapes off it; pressing is never a crash ([the decision](../../../decisions/2026-12-05-a-ship-glances-off-what-it-meets.md)). In a browser, `scripts/map-flight-check.mjs` flies a ship slantwise at the Terminal station from its park with the controller’s throttle: it met it and was off it six seconds on at 1.42 (`glance.png`).

The touch stick goes through the same step: let go after a full swing, the nose stops under 4° on (`ship.handling.test.js`, “the touch stick”).

## The galaxy drawn black: a frame of no time (2026-12-06)

On `main` after #1644 the galaxy drew black: from its first frame the ship’s speed, rates and lean were NaN, and the camera with them, so the places’ labels piled at the corner and the HUD read “SPD NaN”. The cause was `handling.js`’s `slide`: with all of the assist its grip is Infinity, and a frame of no time (the galaxy steps its ship with a `dt` of 0 at times) made `exp(−Infinity × 0)`, no number, which the slide and the speed took on and never lost. Now all of the assist leaves no slide whatever the frame. `galaxy/space.test.js` (“the galaxy’s ship stays a number”) steps the galaxy’s ship on its own space through its arrival against the planet, frames of no time, idling, the throttle, the boost, the assist turned down and the autopilot to a park, and every number stays one (red on `main`, green here); `handling.test.js` holds a slide at a frame of 0. The HUD’s speed on either map shows 0 rather than a NaN. In a browser, `/galaxy/tatooine` at low, software GL, the X-wing: the ship and the camera numbers, Tatooine drawn, its labels in place, “SPD 0” (`galaxy-tatooine.png`).
