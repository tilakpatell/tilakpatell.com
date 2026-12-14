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

## One collision rule across the map (2026-12-06)

The same five seconds as above, the throttle held, against a belt’s rock (3 across, met as the scene’s `rockMeet` meets one) and a big ship’s hull (a 20-unit box through `lib/combat/keepOut.js`). Before is `main` at `17378ee2` with the script copied in (`before-bumps.json`; a rock “before” is the scene’s old rule written out in the script: smashed and flown through, a bump if over 2 a second); after, this branch (`after-bumps.json`).

| met into its face | rock: bumps, before → after | rock: flown through | hull: bumps, before → after | hull: speed after, before → after |
| --- | --- | --- | --- | --- |
| 20° at cruise | 1 → 1 | yes → no, glanced off | 66 → 1 | 1.77 → 3.3 |
| 45° at cruise | 1 → 1 | yes → no | 115 → 1 | 1.11 → 3.3 |
| 70° at 1.5 | 0 → 1 | yes → no | 91 → 1 | 0.89 → 1.5 |

Across the home belt at cruise (`belt`: 300 lines straight out through it, the throttle held, never steered), a rock the ship’s size or smaller (radius under 0.3, `ROCK_HIT.breaks`) breaks and a bigger one is glanced off: no glance at the median, one at the 90th percentile, two at the most (12 when every rock glanced, the small ones clumped), 0.02 broken a crossing, out at the cruise, 3.3; 299 of 300 crossed, the last nose-on against a boulder. Before, every rock in the way at cruise was smashed and flown through.

A world met the same ways is unchanged from the table above, but at 70° now one bump where it was two (the second was a soft nosing back in, now a press). The scrape has a rasp (`scrapeSound.js`), not heard here: the browser check runs muted. Pressing against a rock while mining it is held at its skin, under `cargo/rocks.js`’s reach, and told as at most one bump (`ship.handling.test.js`, “mining at a rock’s face”).

## The galaxy drawn black: a frame of no time (2026-12-06)

On `main` after #1644 the galaxy drew black: from its first frame the ship’s speed, rates and lean were NaN, and the camera with them, so the places’ labels piled at the corner and the HUD read “SPD NaN”. The cause was `handling.js`’s `slide`: with all of the assist its grip is Infinity, and a frame of no time (the galaxy steps its ship with a `dt` of 0 at times) made `exp(−Infinity × 0)`, no number, which the slide and the speed took on and never lost. Now all of the assist leaves no slide whatever the frame. `galaxy/space.test.js` (“the galaxy’s ship stays a number”) steps the galaxy’s ship on its own space through its arrival against the planet, frames of no time, idling, the throttle, the boost, the assist turned down and the autopilot to a park, and every number stays one (red on `main`, green here); `handling.test.js` holds a slide at a frame of 0. The HUD’s speed on either map shows 0 rather than a NaN. In a browser, `/galaxy/tatooine` at low, software GL, the X-wing: the ship and the camera numbers, Tatooine drawn, its labels in place, “SPD 0” (`galaxy-tatooine.png`).

## A controller flies the whole ship (2026-12-06)

`scripts/map-flight-check.mjs` with a standard pad put in the page (software GL, low, the X-wing), all ok: the sticks and the braked stop as before; Y picked the next weapon (blaster → spread); the HUD’s target card named RB and LB once the pad was flying; Start opened the menu (its dialog) and Start again shut it; on a trip on the autopilot at cruise to the Projects station, → opened the nav map over it, and the trip came off the autopilot at once the right stick moved; the menu’s chip said Start; its Help tab headed “The controller” with the pad’s buttons (`pad-help.png`); the HUD’s jump named ↑ with the pad flying (`pad-hints.png`); the glance off a station and no page errors (`pad.png`). `games/pad.js` now reads Back/View too (`back`, button 8), which PR B leaves free: C1’s jettison takes it, and K on the keyboard (C is the Hangar’s crew key), agreed between the lanes. In Node: `controls.test.js` (each press once on its press, none on X, the triggers or the sticks; every press has its cap; the sticks and not a button take a trip), `lib/padInUse.test.js`, and `menu/HelpTab.test.jsx` (the keys, and the controller’s buttons while one flies). An untouched pad still draws nothing: the timer reads it every 100 ms and calls for a frame only when it’s in use.

## The galaxy takes a controller (2026-12-06)

`scripts/galaxy-pad-check.mjs` on `/galaxy/tatooine` (software GL, low, the X-wing, a standard pad put in the page), all ok: an untouched pad was nothing to the ship (no pad input, speed 0); the left stick got it going; Y picked the next weapon (blaster → spread); the HUD named RB, LB, ↑ (the jump) and ↓ (Home) (`galaxy-pad-hints.png`); Start opened the menu, its Help tab headed “The controller” with the galaxy’s rows (`galaxy-pad-help.png`), and Start shut it; → opened the galaxy map; ↓ flew for the gate home on the autopilot and the right stick took that trip off it; no page errors. In Node: `galaxy/pad.test.js` (every press has a cap, none twice; ↓ the gate home, X what E does), `universe/controls.test.js` (a press read against a map’s own table), `menu/HelpTab.test.jsx` (the galaxy’s controller rows). The galaxy’s own states: a press is only heard in `fly()`, so a crash, a dive into a planet and a jump’s cover hear none, and `padDo` acts only where the keys do (flying, not frozen, no dialog over it); the surface is another page, whose scene disposal puts the hints back to the keys.

## Strafe (2026-12-06)

The baseline first, on `main` at `e395c53e` (after #1719 made the chase camera integrate its follow over the frame’s arc, which moved the probe’s camera row from 18.6° to 17.6° behind a full swing): every other row as in `after-bumps.json`. With strafe (`after-strafe.json`, `strafe`): from still and at cruise it reaches 1.32 a second (0.4 of the cruise), 90% of it in 0.57 s, and is still 0.08 s after it’s let go (the turn’s brake); at the boost it reaches 0.79. No other row moved. In a browser, with A and D on Strafe and a pad’s left stick pushed right, the ship slid sideways at 1.20 a second, its nose held to 0.00°, on the universe map (`map-flight-check.mjs`), and at 1.00 a second in the galaxy (`galaxy-pad-check.mjs`, the shared step). In Node: `ship.handling.test.js` (“strafing”: its reach and its stop, the marker’s way holding it, never the autopilot’s, frames of 0 and 0.25 s held, strafed into a world: stopped there, at most one bump, no crash), `handling.test.js` (`strafeStep`), `controls.test.js` (A and D and the left stick on Strafe).

## A throttle that holds (2026-12-06)

Measured before choosing it, on the strafe round’s branch: with W let go at cruise the ship coasts to a stop in 0.28 s, so the nearest two stations, 140 units apart, take 42.9 s of W held (the median pair, 242 apart, about 74 s; 11.4 s with the boost, which falls back to cruise within 17 units once let go). The fix is opt-in: the settings’ Throttle at Set it (`controls.js`’s `setThrottle`). Hold W, as it comes, is unchanged to the byte: every row of `map-flight-feel.mjs` is as in `after-strafe.json`. On Set it (`after-set.json`, `set`): a tap of W from still is at 90% of a quarter of the cruise in 0.22 s; S held from a set full at cruise stops it in 1.32 s and 2.05 units; a set half held hands off for 30 s is off by nothing; the approach to a world leaves a set ¼ at 0.825 (no lift) and lifts a set full to 9, as W held was. In a browser (`map-flight-check.mjs`), two taps of W set half the cruise and the ship held it hands off (1.815, the X-wing’s engines at 1.1 times the cruise), the HUD’s speed bar marked there ([`set-mark.png`](set-mark.png): the quiet HUD’s strip shows the bar for it); the left stick up nudged it on (1.81 → 2.47) and its centre held it (2.47 four seconds on); on a tablet (touch, 1180 × 820) the bar and its mark show under the deflectors, clear of the radar ([`set-tablet.png`](set-tablet.png)). In the galaxy (`galaxy-pad-check.mjs`), the left stick nudged a set of 0.30 that its centre held (0.99 → 0.99), the bar marked. In Node: `controls.throttle.test.js` (the quarters, the ramp, S past nothing, the boost, the stick and its dead zone, the left trigger, let go of, frames of nothing, no number and ten seconds; the ship holding ±2% for 30 s, the step and the stop pinned, the approach at ¼ and full), `flightHud.test.js` (the mark only while one’s set).

## The fight on the ship’s clock (2026-12-06)

`scripts/fight-clock.mjs` flies a pack of four (createHunt) and a wing of two at a ship going straight on at cruise, twelve seeded fights of 60 s each, its frames as the map’s runtime gives them: per wall second, as a share of 60 a second’s ([`fight-clock.json`](fight-clock.json)).

| frames a second | hunters’ way, before → after | their shots | the wing’s shots |
| --- | --- | --- | --- |
| 20 | 0.994 → 0.994 | 0.986 → 0.986 | 0.972 → 0.972 |
| 15 | 0.788 → 0.998 | 0.674 → 0.973 | 0.717 → 1.020 |
| 10 | 0.608 → 0.996 | 0.499 → 0.971 | 0.418 → 0.995 |

`--cost`: one step of the fight’s rules (six hunters and an ace, a wing of three, a skirmish) is 0.043 ms at the middle, 0.092 ms at the 95th in a hundred, on this container’s 2.1 GHz processor. In a browser in software GL at mid (6 to 10 frames a second, so three steps), with a pack of six and an ace, a wing of three and a skirmish on, `main` against this branch: a hunters’ call 0.2 ms (0.4 at the 95th) drawn every time, against 0.1 ms (0.2) undrawn on all but the last step; the skirmish’s the same; the frames, 100 to 183 ms at the middle on both, too spread from run to run to show a difference that small. `map-flight-feel.mjs`’s rows are byte for byte as in `after-strafe.json`. In Node: `handling.test.js` (`fightSteps`: one step at full speed, the wall clock’s in steps no longer than the ship’s, at most three, frames of no time and no number; a pack at 15 a second flying and firing as at 60), `hunters.test.js` (stepped and not drawn), `playFar.test.js` (the skirmish’s steps, drawn on the last). After a week of `main` (the galaxy now on the universe’s rig, the hunters dropping out of hyperspace), the galaxy steps its hunters, escort, bolts and rounds the same way, and a hunter’s drop-in animation ages by the steps not drawn as well (`hunters.test.js`: settled in the same seconds in one step or two).

## A controller inside the flight menu (2026-12-13)

The page’s controller focus (`games/PadNavigation.jsx`) already took the pad in any dialog, the flight menu’s too, so the D-pad moved focus and A pressed. Walked with a pad on today’s `main`, it fell short in five ways:
- the bumpers did nothing;
- right from a Hangar chip went down to the foot’s Back to flying, and right from a full-width line went up to a tab;
- down passed a row’s right-hand chip for one further down in the same column;
- B from a Hangar page shut the whole menu, the scenes’ own poll shutting it under the page’s Escape;
- a control a press took away left focus outside the dialog.

`scripts/menu-pad-check.mjs`, at a desktop’s size (960 × 600) and a tablet’s by touch (1180 × 820 and 1024 × 768 on its side, 744 × 1133 upright), docked at home with its exchange’s order known, now passes 14 of 14 at each:
- Start opens the menu; RB and LB change tab, round the ends.
- The D-pad walks down the Cargo tab, past the fold on the tablet, to the order’s Take, in view, and A takes it (a delivery now).
- The D-pad and A open a Hangar page, and B backs out to the overview, the menu still open.
- On Settings, the D-pad lands on a slider and turns it a step.
- B shuts the menu, the keys work after, and there are no page errors.

The focus ring on a tab, a chip and a slider: [desktop tab](menu-pad-desktop-tab.jpg), [chip](menu-pad-desktop-chip.jpg), [slider](menu-pad-desktop-slider.jpg); [tablet tab](menu-pad-tablet-tab.jpg), [chip](menu-pad-tablet-chip.jpg), [slider](menu-pad-tablet-slider.jpg); [1024 × 768 tab](menu-pad-tablet-1024-tab.jpg), [chip](menu-pad-tablet-1024-chip.jpg), [slider](menu-pad-tablet-1024-slider.jpg); [744 × 1133 tab](menu-pad-tablet-portrait-tab.jpg), [chip](menu-pad-tablet-portrait-chip.jpg), [slider](menu-pad-tablet-portrait-slider.jpg). On a Classic page, the projects page’s foot at 1440 × 900: right from the end of its grid’s row (Résumé, the row to x 1053) reaches the column of Email, GitHub and LinkedIn beside it (Email at x 1156), as it did on `main`, and left comes back into the grid; at a row’s end a control wholly past its edge within 45° comes before going round the row, so a page’s side column is kept. `galaxy-pad-check.mjs` adds RB inside the menu and B shutting it (14 of 14), `map-flight-check.mjs` B shutting it from its top level (22 of 22). The shell’s own checks of the page’s controller focus pass as they are: `invincible-pad-check.mjs` (focus, activation and the issue slider) and `minecraft-pad-check.mjs` (the gate, the title, the inventory’s navigation, split, place and close). A first press seemingly lost after the menu opened was the check’s own: a 300 ms press while the menu’s first draw held the page’s thread longer than that, so its 50 ms poll never saw the button down; held till heard, no press was lost in any run, and nothing in the code changed for it. In Node, `padFocusNavigation.test.js` covers:
- rows, a grid, ragged rows, round a row, up into the tabs;
- down to the next row’s right-hand chip, and one alone in its row taken only to a column wholly past it;
- past the fold;
- the bumpers’ step and the way back by B.

Its earlier tests keep passing.

## A dock’s Market in the flight menu (2026-12-13)

Parked at a station with a market, the flight menu’s Cargo tab opens on Trade here, the side panel’s own Market for that station, where a controller walks it. `scripts/menu-pad-check.mjs`, docked at home with three iron aboard and no money, at a desktop’s size and the tablet’s three, checks that:
- Trade here is first in the tab;
- the D-pad reaches the iron’s Sell and A sells one (iron 3 → 2);
- every Buy is disabled with no money, the Market’s own no, and the walk never stands on one;
- on touch, every press of it is 44 px or taller and none of it is clipped across the tab;
- B shuts the menu;
- by the keys, I opens Cargo on the same Trade here, and the side panel’s Market is there as it was (on a tablet, shown from its chip).

The walks to a control are steered each press (`walkTo`: down while above it, up past it, along its row), since a press held till heard can outlast the walker’s repeat on a slow frame. A press is held till the page shows it heard it, and pressed once more if it did not (`pressTill`): a slow frame of software GL can swallow a short press. So that a swallowed press stays seen, each step heard only on the second press is said on a `note` line, and the run ends with the count for each size. On the merged head, the machine otherwise idle, the whole check passes 88 of 88, with presses heard only on the second: Classic 0, desktop 0, tablet 1 (an LB), 1024 × 768 1 (a DOWN), portrait 0. A DOWN from the tab strip heard late lands on the menu’s foot (Classic site), the Cargo tab’s body not yet drawn, and the walk steers back up. Run while the unit tests shared the machine, it passed 87 of 88: 8 presses heard only on the second (desktop 2, tablet 3, 1024 × 768 1, portrait 2), and at 1180 × 820 A on the order’s Take was heard by neither press; run again at that size alone, it took the order with no second press. Earlier, before the Settings tab’s slider was waited for, the portrait slider’s first miss was that lazily loaded tab. The pictures: [portrait](menu-pad-tablet-portrait-market.jpg), [1024 × 768](menu-pad-tablet-1024-market.jpg), [desktop](menu-pad-desktop-market.jpg). In Node, `CargoTab.test.jsx` checks that:
- Trade here is first when docked;
- there is none when not docked, or with no ship;
- the ground menu’s CargoBody has none.

## Flying by touch, the design’s mock-ups (2026-12-13)

Drawn into the real HUD in the browser, on the touch screen’s quiet grid, with the Throttle at Set it and A and D at Strafe (`tp-universe-controls`), before any code: [1024 × 768](touch-flight-mock-1024.jpg), [744 × 1133 upright](touch-flight-mock-744.jpg). The new part is the slide rocker (◀ ▶, each held, 56 × 52 px, at the dashed line), in a row of its own beside the nose’s rocker and over Fire; the yellow tags are the mock-up’s, not the HUD’s. The throttle set by the stick has nothing new to draw: its mark is the speed bar’s, under the shields (34 × 4 px at 1024).

## Flying by touch, built (2026-12-13)

A tablet’s thumbs fly level with the keys ([the decision](../../../decisions/2026-12-13-flying-by-touch-is-level-with-the-keys.md)): a slide rocker beside the nose’s while A and D is Strafe, and at the Throttle’s Set it the stick’s up nudging the speed set, held once the thumb lifts. `scripts/touch-flight-check.mjs`, with real touch events at 1024 × 768 and 744 × 1133 upright and in the galaxy at 1024, passed 57 of 57 (and 42 of 42 at the two sizes again after the rocker took the corner role, `--r-btn`). It checks that:
- at Roll there is no rocker, and the quiet grid keeps its three rows and its `--thumbs-h` (196 px at both sizes, the same as on `main` at `3a33a5eb`);
- at Strafe the rocker’s halves are 56 × 52 px, in a row of its own the grid grows by (256 px), over nothing, with the jump button and the prompt line clear of the grid;
- at Set it the readout says the speed set while the thumb moves it (SET and the figure, 12 px, in the shields’ number’s place, so the box keeps its height and runs into nothing), the bar and its mark 8 px, all inside the box; once the thumb lifts the readout goes and the speed holds (2.49 → 2.49 over three seconds at 1024);
- ▶ and ◀ held slide the ship right and left (its side 1.20 and −1.20), its nose held (0.000 rad);
- at Hold W the stick is the throttle while held (up to 3.63) and the ship coasts down once let go, the readout never SET.

On the way, the pictures showed SET overflowing the shields’ block upright (a fixed 44 px) and, where the block grew upward at 1024, running into the hold’s card; the block now grows down at Set it upright (`thumbs.css`), and SET takes the shields’ number’s line, so the check holds the readout and the bar inside the box and the box clear of the card. One galaxy run missed its first drag; the thumb had landed on a system’s label, so the check now starts each drag where the map’s own canvas is under the thumb, and every run since passed. Felt in software GL on an emulated tablet only.

The pictures: Set it with SET showing at [1024](touch-flight-1024-set.jpg), [744 upright](touch-flight-744-set.jpg) and [in the galaxy](touch-flight-galaxy-1024-set.jpg); Roll, the grid as it was, at [1024](touch-flight-1024-roll.jpg) and [744 upright](touch-flight-744-roll.jpg). The two mock-ups above are the design’s, drawn before the build.

## The lead on the frame it is drawn (2026-12-13)

Lane 2’s slice 2 ([the design](../../specs/2026-12-13-lane-2-targeting-and-weapons-design.md)). Both scenes run the sight inside `fly()` before `adventure()` steps the targets, so the lead pip led where a hunter was, and the next frame’s shot and the nose’s nudge two steps behind the bracket. `sight.js` now leads the lock from where this frame’s fight will carry it (`ahead`), the frame’s fight steps worked out before `fly()` from the loop’s own dt; the loop’s order is unchanged.

**In Node, against a real pack** (`components/universe/sight.lead.test.js`: four TIEs from `hunterRules`’ own step, seeded, the pip against the lead from the hunter’s real post-step place and way):

| | mean miss | worst miss |
| --- | --- | --- |
| 60 fps, before | 0.092 | 0.133 |
| 60 fps, now | 0.014 | 0.059 |
| 15 fps catch-up, before | 0.367 | 0.471 |
| 15 fps catch-up, now | 0.061 | 0.261 |

In the map’s units (a TIE is about 0.6 across); the worst is a hunter turning inside the frame, which a straight line ahead can’t know. The test holds the mean under 0.025 and 0.1, the worst under 0.1 and 0.35, and the old lead at least four times further off.

**In the browser** (`node scripts/flight-probe.mjs lead` and `galaxy-lead`, software GL, frames of about half a second): the pip measured against the locked TIE’s way from where the bracket draws it, frame after frame.

| | `main` at `b2e3108f` | this branch |
| --- | --- | --- |
| universe map, mean miss a frame | 0.765 (its move 0.755: the whole of it) | 0.177, 0.193, 0.195 (moves 0.76 to 0.78) |
| galaxy, mean miss a frame | 0.852 (its move 0.849: the whole of it) | 0.196 (move 0.712) |

The probe passes under half the move (`main` was run with this branch’s probe, which opens the galaxy). The galaxy’s scenarios had all timed out since the galaxy’s page stopped showing the ship button their opener waited for; the probe now opens the galaxy straight into a system, as `galaxy-pad-check.mjs` does, and `galaxy-bolt` and `unique-pilots` pass again. `galaxy-capital` now runs to its first line and fails there (no destroyer at Tatooine): left as it is, it isn’t this slice’s.

**Frame time**, `perf-probe.mjs` at 1280 × 720, low, software GL, each pair on the same machine, the main thread’s ms a frame (the part this changes): universe 33.6 and 28.3 here against 30.6 and 32.5 on `main`; galaxy 3.5 against 3.4. Within the runs’ noise: the change is a multiply-add a frame.

## A side on every target (2026-12-13)

Lane 2’s slice 3 ([the design](../../specs/2026-12-13-lane-2-targeting-and-weapons-design.md)). Every target has a side to you, and the guns, the help and the HUD follow it:

- **Foe**, as every target was: picked up and cycled to as before, all the help, the four corners.
- **Neutral**: a pack after someone else (a skirmish’s, a distress call’s), another pilot’s hunters, a rock, a mine. Picked up only when no foe is as near the nose (`AIM.neutral`, 0.6 of the pick-up score). A grey dashed square on the screen and a grey ring on the radar.
- **Friend**: an ally pilot, your wing, and in the galaxy your side of the battle (`friends.js`). Never picked up nor cycled to; locked only by a tap, to read its card. Its bracket is round and green, there is no lead pip, no help bends a shot or the nose onto it, and no torpedo homes on it. A green diamond on the radar.
- **On the card**: the side (Law for a police unit, the law’s own: no target carries a bounty or a wanted mark today, so “Wanted” waits for lane 4), and On you while it is after you, never for a friend. An arrow at the screen’s edge keeps the side’s shape (a ring or a dashed square at its base).

In the quiet HUD the card is the lock’s own labels, so the side there is the bracket’s shape and colour; the card’s words show where the cluster does.

**Checked** in the browser (`node scripts/flight-probe.mjs sides` and `galaxy-sides`, software GL), all four lines on both maps:

- a wing called up, one of it squarely ahead, and a TIE wider of the nose: the guns pick the TIE, never the wingman (six frames);
- the TIE’s card says Foe and On you, its bracket the four corners;
- the wingman locked by hand: round, Friend, no lead pip;
- a TIE after something else, locked: a dashed square, Neutral.

In Node: `targeting.test.js` (the side read, never a friend picked, a foe before a nearer neutral, the cycle never to a friend, a friend kept by hand), `sight.fixes.test.js` (no help onto a friend), `friends.test.js`, `K/frame.test.js` (the side on the bracket and the card, On you never of a friend, Law, no lead for a friend), `K/flightHud.test.js` (the card’s words and marks), `K/radarDraw.test.js` (a glyph a side).

The pictures: the foe, the friend and the neutral on the universe map ([foe](sides-foe.jpg), [friend](sides-friend.jpg), [neutral](sides-neutral.jpg)) and in the galaxy ([foe](galaxy-sides-foe.jpg), [friend](galaxy-sides-friend.jpg), [neutral](galaxy-sides-neutral.jpg)).

**Frame time**, `perf-probe.mjs` at 1280 × 720, low, software GL, alternating with `main` at `67ccd0dc` on the same machine, the main thread’s ms a frame: universe 32.2 and 34.1 here against 32.4 and 30.5 on `main`; galaxy 3.3 and 3.6 against 2.8 and 3.3. Within the runs’ spread (`main`’s own galaxy runs differ by 0.5): a field a target, a loop over the friends there are, and a shape a radar contact.

## One target button in every hand (2026-12-13)

Lane 2’s slice 4 ([the design](../../specs/2026-12-13-lane-2-targeting-and-weapons-design.md)). A tap of the target button is the next target round the nose; held about 0.35 s it is what’s on you, the nearest foe after you wherever it is (`targeting.js`’s `onYou`), never a friend or a neutral. T on the keys, RB on a pad, and by touch a Target button beside Fire.

**Checked** in the browser (`node scripts/touch-flight-check.mjs`, real touch events, software GL), 74 of 74 at 1024 × 768, 744 × 1133 upright and in the galaxy at 1024. For the Target leg, three TIEs are held still and marked on you, two ahead in the guns’ cone and one close behind, with the ship at rest:

- the button is 52 × 52 px, and over nothing: the rocker, the shields’ box and the powers’ tiles, faded or not;
- at Roll the Target button’s cell is its own, the planet power’s tile beside it;
- a tap is the next target round the nose (1 → 2);
- held, it is what’s on you: the one behind (3).

This machine’s page draws a frame in about 0.42 s, and a finger’s down and up reach it a frame or more apart, past the hold’s 0.35 s. So the tap is the button’s own down and up at once, and the hold is a finger’s, held for 0.8 s. The button goes by its events’ own times, not by when the page gets round to them. Two things the check turned up on the way:

- a long frame made a tap look like a hold;
- the planet power’s tile (B), which had the cell left of Fire, sat on the Target button, its uses count on Target’s corner. It now has a cell of its own in every grid.

In Node: `targeting.test.js` (what’s on you: the nearest after you even behind, never a friend or a neutral, the lock kept with none), `controls.target.test.js` (the pad’s RB a tap or a hold, frame by frame; the key’s and the button’s, by their times, a slow frame’s included; RB no longer a press), `FlightHud.test.jsx` (the card’s key hints by keys, none by touch; the button by touch).

**Frame time**, `perf-probe.mjs` at 1280 × 720, low, software GL, the main thread’s ms a frame. Each pair was run on one fresh dev server, its checkout switched between this branch and `main` at `d6cf69c0`: universe 24.4, 30.1 and 27.1 here against 26.8, 27.4 and 34.0 on `main`, within the runs’ spread. The galaxy has no clean figure. On a fresh server its journey seldom reached the system: 20 or so draws and 0.1 to 0.2 ms, alike on both sides (79 or 80 programs each). On two long-running servers the branch’s drew more (55 draws against 30, 84 programs against 79), so its 4.2 and 4.3 against 2.8 and 3.4 compare different scenes. The same branch on `main`’s server drew 80 programs: the gap is the server, not the code. The change a frame is one `holdTap` call and a button in the grid.

The pictures: the fight with the Target button at [1024](touch-target-1024.jpg), [744 upright](touch-target-744.jpg) and [in the galaxy](touch-target-galaxy-1024.jpg).

## A missile lock, and dumb-fire without one (2026-12-13)

Lane 2’s slice 5 ([the design](../../specs/2026-12-13-lane-2-targeting-and-weapons-design.md)). The heavy line homes only on its own lock, gathered on the guns’ target while it sits within about 11° of the nose (`ORDNANCE.cone`) over the weapon’s acquire time, held 0.6 s off the cone, broken past it. Without a full lock a round flies straight (`ORDNANCE.dumb`), where it used to home at once on whatever the guns held.

**Acquire times** (`lib/arms/ship.js`’s `acquire`, [on a capital’s part, on a fighter]), within the ranges the coordinator set (missiles 0.6 to 1.0 s, torpedoes 1.2 to 1.5):

| round | class | capital’s part | fighter |
| --- | --- | --- | --- |
| `heavy`, every ship’s stock rack | torpedo | 1.2 s | 1.4 s |
| `missiles` | missile | 0.6 s | 0.8 s |
| `mk2` | torpedo | 1.2 s | 1.5 s |
| `crystal`, the Blue sky cluster | missile | 0.6 s | 0.9 s |
| `seismic` | dropped, never homes | none | none |

The stock rack goes by its numbers, not its name: the Falcon calls it Concussion missiles, and it takes a torpedo’s time like everyone’s.

**Checked** in the browser (`node scripts/flight-probe.mjs missile` and `galaxy-missile`, software GL), all seven lines on both maps. The heavy line is in hand, a TIE held still on the nose, the ship at rest:

- the ring fills as the lock gathers, frame by frame, never back (19 frames on the map, 39 in the galaxy, at this machine’s frame rate);
- then locked, the ring whole and white;
- a torpedo fired on the full lock homes on the TIE (its round’s target is the TIE’s id) and takes it;
- a second TIE locked, then put about 29° off the nose (inside the guns’ hold, outside the launcher’s cone): the lock breaks, the guns still on it;
- a round fired then flies straight;
- no page errors.

In Node: `ordnance.test.js` (acquire, the cone narrower than the guns’, starting over on slipping out, the grace and the break, re-lock, a dead target, a new target, nothing for a friend or a round that doesn’t home, dumb-fire, the acquire times’ ranges, the tone rising and held), `K/frame.test.js` (the ring’s fill, whole once locked, in quarters with motion reduced, nothing for another target), `K/flightHud.test.js` (the ring written and cleared).

**Pacing** (`ships/pacing.js`, the 3× rule): the model’s combat a minute is its assumed kill rate times the pay (`PLAY`, `EARN`); it reads no weapon, homing or ordnance, so this slice moves none of its numbers, and its test is unchanged and green. A heavy round fired without a lock now flies straight, which asks a little more aim of the heavy line in play; the model’s kill rates were guesses to check against real play before this, and still are.

**Frame time**, `perf-probe.mjs universe` at 1280 × 720, low, software GL, the main thread’s ms a frame. Each pair was run on one dev server, its checkout switched between this branch and `main` at `a7259fb7`, each measured run after a warm one: 30.8, 29.5 and 25.7 here against 28.6, 28.6 and 27.5 on `main`, within the runs’ spread. The change a frame is one lock stepped (a dot product and an arc-cosine), with no allocation. The galaxy has no figure: its journey seldom reaches the system on a fresh server here (slice 4’s section above).

The pictures: on the universe map, [acquiring](missile-acquiring.jpg), [locked](missile-locked.jpg) and [broken](missile-broken.jpg); in the galaxy, [acquiring](galaxy-missile-acquiring.jpg), [locked](galaxy-missile-locked.jpg) and [broken](galaxy-missile-broken.jpg).

## A missile on you (2026-12-13)

Lane 2’s slice 6 ([the design](../../specs/2026-12-13-lane-2-targeting-and-weapons-design.md)). A missile after you shows MISSILE under the reticle, with what to do about it now, and the nearest one’s mark (an arrow at the edge off the screen) with its range. A warble quickens as it closes. This is on both maps; the galaxy had no warning at all. An enemy seeker keeps to your 0.6 s grace: out of its sight longer, it has lost you for good. The galaxy’s laser lands as the map’s does now (`universe/struck.js`).

**What the warning says to do.** The coordinator asked that the warning come with what the player can do, since a warning someone can’t act on is noise. The first words were “Break hard across it”; flying the hunters’ own fights in Node said otherwise. Each case is 20 seeded one-minute fights against a missile boat, the ship at the map’s own speeds (cruise 3.3, boost 12, turn 2 rad/s, less at the boost), against its missiles (13.2, turning 3 rad/s, out at 7.5 s):

| the pilot | missiles before the grace (blind as long as you like) | with the grace |
| --- | --- | --- |
| cruising round, paying no mind | 160 fired, 150 landed | 160 fired, 150 landed |
| boosting away, along its way, from the moment it’s on you | 140 fired, 2 landed | 140 fired, 2 landed |
| breaking hard across it, from 4 units off | 171 fired, 159 landed | 171 fired, 161 landed, 6 shaken |
| breaking hard across it, from 2 units off | 159 fired, 131 landed | 159 fired, 131 landed, 21 shaken |

So the warning says “Boost away: it burns out”. The grace makes a late, hard break throw a few for good, and the HUD says “Missile shaken off” when one does, but it isn’t what to tell a pilot first.

**The galaxy, before and after.** Its laser was a bare hurt; it now goes through the map’s bucket (a pack’s bolts in one breath cost the biggest of them), with the hull’s mark, the shake, the ion hold and who hit you. The spec expected that to make the galaxy a little harder; measured, it is a little easier. Each faction is 12 seeded one-minute fights, a pack of four, the ship circling at cruise; damage in shield points, before the map’s difficulty:

| faction | hits | before (each in full) | after (the bucket) | after / before | ion hits | missile hits |
| --- | --- | --- | --- | --- | --- | --- |
| empire | 485 | 6648 | 6402 | 96% | 0 | 36 |
| separatists | 442 | 5304 | 5304 | 100% | 0 | 0 |
| remnant | 439 | 5268 | 5268 | 100% | 0 | 0 |
| rebellion | 492 | 6354 | 6222 | 98% | 0 | 0 |
| rebelnavy | 494 | 6846 | 6630 | 97% | 0 | 0 |
| newrepublic | 441 | 5292 | 5292 | 100% | 0 | 0 |
| republic | 460 | 5520 | 5520 | 100% | 0 | 0 |
| republicnavy | 454 | 5448 | 5448 | 100% | 0 | 0 |
| navy | 472 | 6696 | 6360 | 95% | 0 | 38 |
| fett | 445 | 5340 | 5340 | 100% | 0 | 0 |
| ig88 | 456 | 5472 | 5472 | 100% | 0 | 0 |
| bossk | 470 | 5640 | 5628 | 100% | 0 | 0 |
| dengar | 448 | 5376 | 5376 | 100% | 0 | 0 |
| weequay | 411 | 4932 | 4932 | 100% | 0 | 0 |

No galaxy faction flies an ion ship, so the ion hold changes nothing there today. The missiles’ warning, and the grace, make the two factions with missile boats (the empire’s and the navy’s) easier to fly against, by as much as the pilot boosts away. The shake and the mark change how a hit feels, not what it takes.

**Checked** as a player sees it (`node scripts/incoming-check.mjs`, software GL), 25 of 25: the universe map at 1280 × 720, the galaxy at 1440 × 900, and the universe map on a tablet at 1024 × 768 with touch and its controls showing. A missile boat’s pack comes after a ship at rest. Once its missile is on you the fight is held still (the hunters’ clock stopped) and the missile is put ahead (its mark on the screen) or, on the tablet, behind (its arrow at the edge). “Seen” means a box inside the screen, shown (display, visibility, opacity down the tree), and what’s on top at its middle (`elementFromPoint`, the HUD let take touches for the asking). On each:

- the warning is seen, under the reticle wherever the map has it, with what to do (“MISSILE Boost away: it burns out”);
- the missile’s mark is seen (on the tablet, the arrow at the edge), and its range: 9.4 on the map and in the galaxy, 9.8 on the tablet;
- on the tablet: the controls are showing, and neither the warning nor the arrow and its range lie over any of them or the HUD’s panels;
- the fight let go and the missile turned away from the ship: past its grace it has lost you, still flying, and the scene was told (5 frames on the map and the tablet, 9 in the galaxy);
- “Missile shaken off” is seen, in the warning’s place, and its picture is taken while it’s up;
- the pack gone, its missiles with it: the missile’s warning and its mark go;
- no page errors.

The review found the first round’s map picture showed no warning: the missile had landed between the probe reading `data-on` and the picture, which is why the check now holds the fight still and asks what is seen, not what is marked. It found two more on the way. “Missile shaken off” was a note on the prompt line, where a place’s word covered it; it is now the warning’s own place for 2 s (`SHAKEN_FOR`). And the old probe’s “lost you” moved the ship through the missile, which hit it, and read its reused slot as shaken. The range of an arrow by the bottom edge now sits above it (`data-low`), not cut off. jsdom has no layout, so what’s seen is this script’s; what the HUD writes (the mark, the arrow, `data-low`, the warning at the reticle, the shaken word) is `K/flightHud.test.js`’s.

In Node: `incoming.test.js` (the seeker’s grace, yours; back on you inside it, lost for good past it; the nearest; the warning’s beat), `hunterRules.missile.test.js` (a missile boat’s missile in `incoming` and its launch event; turned out of its sight past the grace, shaken once, out of `incoming`, flying straight; inside the grace, back on you), `struck.test.js` (the bucket, the difficulty’s scale, who hit you, the shake and none with motion reduced, the ion hold), `K/frame.test.js` and `K/flightHud.test.js` (the mark, the arrow, the range and the warning).

On the way, the galaxy stopped drawing: its scene made `struck` before its `state` was declared, which the runtime caught as a failed world and showed as “3D is off here”, with no page error. Today’s `main` opened, the branch didn’t; moved after the sight’s, it opens.

**Frame time**, `perf-probe.mjs universe` at 1280 × 720, low, software GL, the main thread’s ms a frame. Five pairs were run on one dev server, its checkout switched between this branch and `main` at `35543eee`, each measured run after a warm one. With the branch first in a pair: 30.3, 31.8 and 29.8 here against 28.9, 27.7 and 30.8. With `main` first: 27.7 and 30.6 here against 31.3 and 32.4. That makes 30.0 against 30.2 on average, the second of a pair the slower whichever it is. The change a frame is a pass over the hunters’ shots (28) for the missiles after you, the nearest of a handful, and two of the HUD’s marks. The galaxy has no figure (slice 4’s section).

The pictures: the warning and the mark on [the universe map](incoming-universe-warn.jpg) and [in the galaxy](incoming-galaxy-warn.jpg), and on [a tablet](incoming-tablet-warn.jpg) with the arrow at the edge and the controls showing; “Missile shaken off” on [the map](incoming-universe-shaken.jpg), [in the galaxy](incoming-galaxy-shaken.jpg) and [on the tablet](incoming-tablet-shaken.jpg).

## Where a hit came from, and the kill marks (2026-12-14)

Lane 2’s slice 7 ([the design](../../specs/2026-12-13-lane-2-targeting-and-weapons-design.md)). A hit shows a red quarter-ring round the reticle on the side it came from, for 1.2 s, fading. Its side is in the ship’s own frame: ahead at the top, clockwise, level, the heading (`incoming.js`’s `hitAngle`). The arc is turned once a hit: one transform. Every hit says where it met you:

- a hunter’s bolt (`struck.js`, both maps);
- another pilot’s shot or ram (their position);
- a character’s bolt;
- a capital’s turbolaser (`capitalRules`’ `hit` now carries it);
- a rock and a mine;
- in the galaxy, the war’s fire (`battle.js`’s `hurt` carries it; `warfront.js` hands back `hurtFrom`).

The galaxy’s `hurt` takes the source now as the map’s does.

The reticle’s kill mark comes for every kill of yours. It came for hunters before. It now comes for traffic, a pilot you down (the galaxy already had this), a capital’s shield part or bridge, and the Citadel when it’s yours. The galaxy’s busy-frame list now holds the marks, the arc and the shaken word, so none of them can hang on a resting map.

**Checked** in the browser (`node scripts/flight-probe.mjs arc`, `galaxy-arc` and `tablet-arc`, software GL), on the map at 1280 × 720, in the galaxy at 1440 × 900 and on a tablet at 1024 × 768 with touch and its controls showing. A real TIE is kept on the ship’s left, facing it, free to fire, until one of its bolts lands (21 frames on the map, 20 in the galaxy, 22 on the tablet). Then, on each:

- the arc is on and turned to the left (−1.570 rad);
- its red in the picture lies left of the reticle (371 px centred 58 px left on the map and the tablet, 401 px 58 px left in the galaxy, level within a pixel): seen, by what’s drawn;
- on the tablet, its controls showing, the arc lies over none of them nor the HUD’s panels.

In Node:

- `incoming.test.js` (`hitAngle`: ahead, right, left, behind; turning with the ship; from straight above);
- `K/frame.test.js` (the arc on the hit’s side in the ship’s frame while fresh, none when old, on foot or off);
- `K/flightHud.test.js` (drawn at the reticle and turned once, nothing written again until it changes);
- `capitalRules.test.js` and `battle.test.js` (their hits carry where they met you);
- `struck.test.js` (the bucket hands the hit’s point on).

The kill marks are not checked in a browser. Each is the one line `state.killMark = 1` at the kill, as the hunters’ is.

**Frame time**, `perf-probe.mjs universe` at 1280 × 720, low, software GL, the main thread’s ms a frame, three warmed pairs on one dev server with its checkout switched against `main` at `1592b44c`. With the branch first: 32.3 and 33.3 here against 29.3 and 32.7. With `main` first: 29.1 here against 31.1. That makes 31.6 against 31.0 on average, and the first of a pair was the slower each time. The first pair ran beside the tablet check. The change a frame is a few numbers for the HUD, and one transform a hit.

The pictures: [the universe map](hit-arc.jpg), [the galaxy](hit-galaxy-arc.jpg) and [a tablet](hit-tablet-arc.jpg).

## A clock per weapon line, and a unique part dormant after a reset (2026-12-14)

Lane 2’s slice 8 ([the design](../../specs/2026-12-13-lane-2-targeting-and-weapons-design.md)).

**A clock per line.** The armoury keeps each line’s last shot, so a switch doesn’t take on the wait of the line just fired. Each line also turns its own mouths (`weapons.js`’s `nextBarrel`). Before, one clock served all three lines, and one barrel count did on both maps: the universe map shared it as the galaxy did.

`node scripts/flight-probe.mjs switch` and `galaxy-switch` fire the blaster, pick the heavy line, and require its round to be away on the scene’s next tick:

| | this branch | `main` |
| --- | --- | --- |
| universe map | away, 343 ms on | held back (344 ms on) |
| galaxy | away, 238 ms on | held back (247 ms on) |

**A unique part dormant after a reset** (the decision in the design, and the coordinator’s on power). A unique part stays fitted. It is live only with its skill taken and room on the reactor for it after everything else fitted (`outfit.js`’s `uniquesOf`). Otherwise it is dormant:

- it draws no power, in the readout, the Shipyard’s check and `fits`;
- it is worth the stock rack;
- it fires stock from the stock mouths;
- its row says “Needs its skill”, or “Needs power” when the skill is retaken without room;
- the Shipyard won’t fit a unique you could fire but can’t power;
- its sale and refund are its catalogue price’s, unchanged.

`scripts/dormant-check.mjs`, 16 of 16. In flight, on both maps (the map’s Falcon, the galaxy’s X-wing), the Blue sky cluster is fitted with the rest of the loadout filling the reactor to within less than its 1 MW:

- with no skill, it is dormant and the line is the stock rack’s;
- with the skill retaken and no room, it is still dormant, and a round fired is the stock one;
- with the Reactor at Mk II, it is live.

In the Shipyard, on a desk at 1280 × 720 and a tablet at 1024 × 768 by touch, the cluster is bought with its skill not taken. Its row in the Ordnance says “Needs its skill”, and it is seen: a box inside the screen, shown, on top at its middle.

In Node: `weapons.test.js` (a switch fires at once, each line its own pace; the barrels a line at a time); `outfit.dormant.test.js`:

- no draw in all three places;
- worth stock while dormant;
- live with room, dormant without (a tight loadout found by searching every mix of the other parts);
- the Shipyard refuses one you could fire but can’t power;
- across every ship, every unique and every other part: no loadout that fits draws past its reactor with a unique live, and the armoury fires a unique only when it’s live.

Also `yardRows.test.js` (the row’s word). The model keeps its launcher’s look while dormant, as decided: the part stays fitted.

**Frame time**, `perf-probe.mjs universe` at 1280 × 720, low, software GL, the main thread’s ms a frame. Five warmed pairs were run on one dev server, its checkout switched against `main` at `da488a41`, the order alternating: 28.8, 28.1, 26.5, 27.6 and 31.0 here against 26.5, 25.6, 26.8, 30.7 and 26.0 on `main`. That makes 28.4 against 27.1 on average, inside each side’s spread of 4 to 5 ms; the branch was the slower in four of the five. Nothing in this slice runs a frame: the armoury’s clock is read as it fires, and the live skills are worked out on a refit. The branch also carries slice 7 (#2347), not yet on `main` when these ran.

The pictures: the Shipyard [on a desk](dormant-yard.jpg) and [on a tablet](dormant-tablet.jpg).

## The dormant unique said on the weapon line (2026-12-14)

Lane 2’s slice 9, the first of the coordinator’s order after slice 8. With a unique part dormant, the weapon line names what fires, the stock weapon, and beside it a dimmed mark names the part and why, in the Shipyard’s words from one place (`outfit.js`’s `DORMANT`).

**The guard**, `weapons.dormant.test.js`, covers every ship and every unique, beside every other part with no skills and with all of them, plus a loadout per ship and unique that fills its reactor but for the unique. Every line is selected in turn: the name shown is the weapon the armoury fires, and a dormant unique’s mark is its part’s name and `DORMANT[why]`. All three states are met: live, dormant for its skill, dormant for power. On #2350’s head (0e7c9f32, slice 8) it fails on the mark (`expected [ undefined, undefined ] to deeply equal [ '', '' ]`, and no `DORMANT`); the name already matched what fires there, since `linesOf` falls back to the crew’s stock name. `cluster.test.js` and `flightHud.test.js` cover the two writers.

**Found on the way: the quiet HUD’s guns and powers, cut away on a desk.** With a HUD skin on (`frames.css`, since 2026-12-07), the instruments’ strip wore its frame as a `clip-path` and a `mask` on the strip itself. The guns and the powers come out beside it for a fight, outside its box (the arms at 126–413 px, the strip at 422–858 px at 1280 wide), so they were clipped away. The fight’s data was right (`data-fight` set), but nothing was drawn. The frame is now a layer behind the strip (`::before`), the strip looking as it did; the pictures below show the guns and powers out beside it. The galaxy wears no skin and was not affected. Once drawn, the guns sat over the hold’s panel on a desk: at 1280 × 800 they ran 142–429 px against the hold’s 16–184; at 1024 × 768, 22–301. Their key hints, beside the name, made them that wide, mark or no mark; at 1440 × 900 they cleared it, from 222. The coordinator asked for that fixed here rather than shipped. The keys now go a row under the name, so the block is as wide as its name or its mark (about 190 px). Narrower than 1260 there is no room beside both the strip and the hold, so the block comes out over the hold at the screen’s left edge instead.

`node scripts/dormant-check.mjs strip`, the guns in a fight with the mark in (their widest), is clear of the hold, the strip and the powers, and inside the screen:

| desk | before | after |
| --- | --- | --- |
| 1280 × 800 | over the hold (142–429) | clear, beside the strip (238–429) |
| 1440 × 900 | clear (222–509) | clear (318–509) |
| 1024 × 768 | over the hold (22–301) | clear, over the hold’s top at the left edge (16–199 × 547–651, the hold from 686) |

Before, 2 of 18 failed; after, 18 of 18. The galaxy, which has no hold, comes out at the same left edge under 1260 (16–172 at 1024 wide, seen in a picture). Pictures at 1280: [before](guns-desk-before.jpg), [after](guns-desk-after.jpg); [after at 1024](guns-desk-1024.jpg).

**In a browser**, `node scripts/dormant-check.mjs hud galaxy-hud hud-tablet hud-portrait galaxy-hud-tablet` against a dev server at low, in software GL. Each run uses the tight loadout on the ordnance line, dormant first for its skill, then for power. On a desk a hit brings the quiet HUD’s guns out (the five runs re-run after the guns moved: 22 of 22 on the desks); by touch the rocker is out (A and D at Strafe):

| run | the line’s name | the mark | seen | clear of |
| --- | --- | --- | --- | --- |
| universe, 1280 × 720 | Concussion missiles | Blue sky cluster · Needs its skill / · Needs power | yes, both | the reticle’s ring |
| galaxy, 1280 × 720 | Proton torpedoes | the same | yes, both | the reticle’s ring |
| universe, 1024 × 768, touch | Concussion missiles | the same | yes, both | the ring, the rocker, every button |
| universe, 744 × 1133, touch | Concussion missiles | the same | yes, both | the ring, the rocker, every button |
| galaxy, 1024 × 768, touch | Proton torpedoes | the same | yes, both | the ring, the rocker, every button |

That is 67 of 67, no page errors. “Seen” is a box inside the screen, displayed and visible, opacity above 0.3 down its parents, and on top at its middle by `elementFromPoint`. Before `width: max-content` the touch mark wrapped a word a line; the pictures are after.

**Frame time**, `perf-probe.mjs universe` at 1280 × 720, low, software GL, the main thread’s ms a frame, on one dev server with its checkout switched against `main` at `a939da79`. Five alternated pairs first: 28.0, 26.5, 27.9, 27.0 and 30.0 here against 25.8, 24.7, 26.6, 25.4 and 26.9 on `main`, slower in all five. A cost was suspected in the strip’s frame, which now lies on a layer behind the strip and repaints with it each frame, so a round robin of four rounds followed, its order turned: `main`, this branch, and this branch with `frames.css` put back as on `main`. It gave 30.0, 26.1, 24.8 and 24.9 for `main` (26.5 on average); 27.8, 30.7, 24.8 and 24.3 for the branch (26.9); 25.7, 28.7, 26.5 and 26.3 for the branch without the frame’s move (26.8). The three are inside each other’s spread, and the slowest run follows the order and the machine’s drift, not the version.

What carries to a real graphics chip is what is painted, so 300 frames were traced on each (Chromium’s timeline), calm and in a fight (a hit every 60 frames):

| 300 frames | paints | paint ms | layer updates | raster tasks | raster ms |
| --- | --- | --- | --- | --- | --- |
| `main`, calm (two runs) | 602, 602 | 42.6, 42.4 | 1801, 1801 | 300, 300 | 127.6, 125.1 |
| branch, calm (two runs) | 602, 602 | 45.0, 43.9 | 1501, 1501 | 300, 300 | 132.0, 143.1 |
| `main`, in a fight | 698 | 84.5 | 1980 | 494 | 320.1 |
| branch, in a fight | 707 | 88.5 | 1675 | 528 | 367.4 |

Calm, the paints are the same and the paint time within 3 ms over 300 frames; the branch updates fewer layers. In a fight the branch paints 9 more times over the 300 frames, and rasters 0.16 ms a frame more: those are the guns and the powers, drawn now, which on `main` were laid out and clipped away.

The pictures: [a desk, for its skill](mark-desk-skill.jpg), [a desk, for power](mark-desk-power.jpg), [a tablet, for its skill](mark-tablet-skill.jpg), [a tablet, for power](mark-tablet-power.jpg), [a tablet upright](mark-portrait-skill.jpg), [the galaxy on a tablet](mark-galaxy-tablet-power.jpg).

## A hit’s side from the ship’s whole orientation (2026-12-14)

Lane 2’s slice 10, the coordinator’s note on #2347: the arc round the reticle read where a hit came from by the ship’s heading alone, so a hit while the ship was banked or pitched showed the side it would have been on level. `incoming.js`’s `hitAngle` now takes the hit’s direction in the ship’s own frame, from its heading, pitch and bank (`lib/flight/orient.js`’s `fromAngles`, the nose and the right turned by it). Level flight gives the same numbers as before.

**The tests**, `incoming.test.js`:

- banked 90° to the right, a hit from the world’s above is at the ship’s left (−π/2), and banked to the left, at its right, whichever way it faces;
- pitched 60° up, a hit from below and a little ahead on the map is behind (π), and one from above and a little behind is ahead (0), the opposite of what the heading alone said, while its right is still its right;
- level, at 17 headings and five points about the ship, the numbers equal the old heading-only rule to nine places.

**In a browser**, `node scripts/flight-probe.mjs banked-arc`: the ship is held rolled 90° to its right, and a TIE is kept straight over it on the map until a bolt lands. The arc is turned to −1.570 rad, and its red in the picture is centred 58 px left of the reticle, level with it. On slice 9’s head (4a1e279d) the same run fails: the arc is at −0.323 rad, its red 18 px left and 54 px up, near the top, where the heading alone puts a hit from overhead. `arc`, `galaxy-arc` and `tablet-arc` (level, from the left) still pass, the tablet’s arc over no control or panel.

**Frame time**, `perf-probe.mjs universe` at 1280 × 720, low, software GL, against `main` at `6a45730f`, three alternated pairs: 28.1, 25.4 and 27.0 here against 26.5, 25.6 and 29.6 on `main`, so 26.8 against 27.2 ms on average, inside the spread. `hitAngle` runs only while a hit’s arc shows (`HIT_ARC`, 1.2 s after a hit), once a frame.

The pictures: [banked, after](arc-banked.jpg), [banked, before](arc-banked-before.jpg).

## A body’s air crossed between two frames (2026-12-14)

E2’s find, passed on by the coordinator: at the boost, the ship crossed a small moon’s thin air (0.2 of its radius) between two frames and struck the moon itself, the map’s crash, not the dive. Two things made it:

- `entry.js`’s `entering()` asked only where the ship was at the frame’s end, not the segment it flew.
- `scene.js` handled the step’s crash before it asked the air at all. In the same frame the step had stopped the ship against the solid, at its radius plus the ship’s, which is inside the air; but the crash had already begun.

**The fix:**

- `entering(s, planets, prev)` takes the segment from the ship a frame before. Where the segment meets the air’s top from outside (`crossing`), that is where it went in, at the speed it came in at (prev’s, not the stop against the solid).
- `sceneLanding.js`’s `gather` takes a body whose air the segment reached.
- A frame whose step met a solid at a crash’s speed asks the air with that segment first (`landing.air(state.ship, before)`). A body that takes the ship takes it there; anything else crashes as before (too fast into a body the flight doesn’t land, a fandom planet’s hot entry outside `LIVE_CRASH`).

**The tests**, `entry.segment.test.js`:

- a ship at the boost through a moon of radius 1, air and solid both in one frame, is going in, hot, where it crossed the air’s top (the point alone: nothing);
- stopped against the solid of Clecaecal III’s size by the step, it goes in at the speed it came in at;
- at the cruise, the same crossing is a landing;
- a segment wide of the air, or coming out of it, is not going in;
- with no segment, or one already inside the air, it is the point’s answer as before.

The three crossing cases fail on `main`.

**In a browser**, `node scripts/air-crossing-check.mjs`, at Clecaecal III (E:1,0:256:3:2, an icy moon of a giant: radius 7.6, its air 1.5 deep), reached by hyperspace. The ship is put just short of its air, flying at its middle with the throttle held. In software GL the first frame is long enough for the step to cross the air and meet the solid.

| run | `main` (01f3ae9b) | this branch |
| --- | --- | --- |
| boost | FAIL: the map’s crash into the moon, after 1 frame | the dive (the rough one, too fast to land), after 1 frame |
| cruise | — | the dive, after 3 frames, as before |

**Frame time**, `perf-probe.mjs universe` at 1280 × 720, low, software GL, against `main` at `b928d802`, three alternated pairs (the machine slower this hour): 38.1, 31.1 and 29.1 here against 37.9, 31.4 and 35.6 on `main`, so 32.8 against 35.0 ms, inside the spread. A frame adds one look through the step’s events, which is most frames an empty list; the segment is asked only in a frame that met a solid at a crash’s speed.

No page errors. Pictures: [after](air-crossing-after.jpg), the dive’s white-out into the moon’s deck; [before](air-crossing-before.jpg), the crash beside it.

## The tablet HUD’s overlaps, measured before any fix (2026-12-14)

The coordinator’s item 2: the flight HUD on a supported tablet, every state, for what overlaps what. This was the report, before anything was fixed; the fixes follow in the next section.

`node scripts/hud-overlap-check.mjs [--strafe]` flies the universe map and the galaxy by touch, at 1024 × 768, 744 × 1133 and 1133 × 744, in three states: calm, a fight (a hit) and a missile on you (a missile boat’s, held still ahead). `--strafe` flies at Strafe and Set it, with the slide rocker out. In each state it fails on two things:

- any control or panel that meets the circle the hit’s arc and the lock’s ring are drawn on, 68 px round the reticle;
- any two controls overlapping by more than 1 px.

Against `main` 166f605c it failed 30 of 60 findings, both without `--strafe` and with it. Grouped by what overlaps what:

| what | where | what it does |
| --- | --- | --- |
| the nose’s two buttons, Nose up and Nose down, 4 px | every size, both maps, every state | the quiet grid joins them as one pill (`quiet.css`, `gap: 0`), each 56 px tall in a 52 px row, so the lower one’s top 4 px lies over the upper one’s foot: a thumb at the join presses Nose down. [Picture](fix-nose-before.jpg) |
| the missile warning on the reticle’s ring | every size, both maps | `flight.css` puts it 40 px under the reticle’s middle, inside the 66 px ring: a hit’s arc or the lock’s ring at the foot is drawn under it. On the universe at 1024 × 768, 415–609 × 218–247 with the reticle at 512, 206. [Picture, the ring dashed](fix-warn-before.jpg) |
| the galaxy’s touch Home button (the gate home) on the ring | the galaxy at 1024 × 768 and 1133 × 744 | the galaxy’s reticle sits high (512, 178), the button over it at 473–551 × 76–120, its foot 58 px from the reticle. [Picture, the ring dashed](fix-home-before.jpg) |
| the crew’s line on the ring | once, the galaxy at 744 × 1133 in a fight, while Luke spoke | not met again in the run after; a line that comes and goes |

The rest of the failures are the galaxy’s names on the sky (`universe-label`, `galaxy-star`: Tatooine, A comet, Kessel, Eadu): buttons placed in the scene that move with the view. They cross one another and, as the view has it, the jump button and the slide rocker. [Picture](overlap-sky-labels.jpg), at 1133 × 744 with Strafe, Kessel under ◀. They are the scene’s, not the HUD’s layout, and the check counts them as controls; whether a sky name should yield to the HUD is the coordinator’s call.

## The tablet HUD’s overlaps fixed: the nose, the warning, the way home (2026-12-14)

The coordinator’s picks from the report above, the first of three changes:

- **The nose’s two buttons stand apart**, 8 px between them (the touch rule: 44 × 44, 8 px between targets), each a row tall (`quiet.css`). They are no longer one pill whose lower half lay over the upper one’s foot.
- **The missile’s warning sits 76 px under the reticle** (`flight.css`), clear of the 66 px ring that a hit’s arc and the lock’s ring are drawn on, and of every control, at all three sizes.
- **The way home by touch is a pill beside the top row, its glyph and its word**, with the other ways out: 44 px tall, as wide as the word, 8 px after the row and level with it, “Home” from the start (the long label, “Home · back to the universe”, is the desk’s alone). `FlightHud.jsx` measures the row and sets `--home-x` and `--home-y` on it, and `quiet.css` places it there. It is not over the galaxy’s reticle, which stays where it was (the aim and the feel of the flight are the reticle’s), and not in the thumbs’ grid, where a thumb mid-fight would find it. Its accessible name is tested (`FlightHud.test.jsx`, its `aria-label`).
  - Measured in the galaxy in its first moments, 2 s on, and 25 s on: at every size “Home”, 77 × 44 at 315–392 × 16–60, 8 px after the row (to 307), meeting nothing, as wide with the war’s line up as without it.
  - (A first version was the glyph alone at every size; the coordinator asked that it keep its word, a bare glyph being a guess for someone who hasn’t seen it. The next kept the word but went to its glyph alone beside the war’s line on a tablet on its side under 1100 px wide; the long line met even the glyph, so the line moved instead, below.)
- **The galaxy’s war line starts after the way home on a tablet, either way up** (`galaxy.css`, by a coarse pointer and only while the page holds the touch Home button, `:has(.fc-home-touch)`): 8 px after the pill (`--home-end`, which `FlightHud.jsx` sets), 14 px from the top, no wider than 26 rem or the room left, its words wrapping. On `main` the line is centred at (W + 112) / 2 and as wide as its stage’s words, so a long stage reached back over Home on its side, and upright it stood on the reticle’s ring (the phone rule, `top: nav-h + 180`). Phones never reach the galaxy (the Classic site), so the rule is a tablet’s. A browser without `:has()` keeps the line where it is on `main`. The Starfighter line (`[data-sf]`) is left where it was.
  - The check writes the longest line and stage the war’s tables can make (`battles.js`, `battlePlans.js`, `warText.js`, `sides.js`, `systems.js`): “The New Republic won at Outer Rim Territories · next battle in 12:00” over “Stage 10 of 10 · 10 of 10 the Death Star’s main reactors opens in 10:00 · Their reserve squadron in 10:00”. At 1024 × 768 it sits at 400–816 × 14–80, at 1133 × 744 at 400–816 × 14–79, upright at 400–732 × 14–111 (three lines and three), meeting nothing, inside the screen and off the ring.
  - Upright before, in the ambush: 223–520 × 237–286 with the reticle at 372, 263, on the ring. [Before](fix-warline-portrait-before.jpg), [after](fix-warline-portrait-after.jpg).
- **The crew’s line by touch keeps left of the ring** (`thumbs.css`, a coarse pointer, either map: no wider than min(440 px, 50 vw − 92 px)). The galaxy at 744 × 1133 once showed R2-D2’s line at 16–436 × 112–199 over the reticle at 372, 263; in natural runs the line came up and met the ring 2 times in 6. The same rule is in the next change, word for word.

`hud-overlap-check.mjs` now also measures the nose’s gap, and it leaves the names on the sky out. They are the scene’s, and a name under a control giving way is the next change.

| run (six each: the universe and the galaxy at 1024 × 768, 744 × 1133, 1133 × 744) | `main` 166f605c | this branch |
| --- | --- | --- |
| as it comes | 46 of 78 fail | 78 of 78 |
| Strafe and Set it, the rocker out | 46 of 78 fail | 78 of 78 |

On `main` the failures are the nose’s overlap (18 states a run, its gap −4 px), the warning on the ring (6 states) and the galaxy’s way home on the ring (6). On the branch the nose’s gap reads 8 px in all 18 states of each run. The names on the sky are left out on both, so the two are counted the same.

The pictures, the ring dashed where it is drawn:

| | before | after |
| --- | --- | --- |
| the nose, 1024 × 768 | [before](fix-nose-before.jpg) | [after](fix-nose-after.jpg) |
| the warning, 1024 × 768 | [before](fix-warn-before.jpg) | [after](fix-warn-after.jpg) |
| the warning, 744 × 1133 | [before](fix-portrait-before.jpg) | [after](fix-portrait-after.jpg) |
| the way home, the galaxy | [before, 1024 × 768](fix-home-before.jpg) | [after, 1133 × 744](fix-home-after.jpg); [1024 × 768, the war’s line after it](fix-home-after-1024.jpg) |
| the war’s line, the galaxy at 744 × 1133 | [before](fix-warline-portrait-before.jpg) | [after](fix-warline-portrait-after.jpg) |
