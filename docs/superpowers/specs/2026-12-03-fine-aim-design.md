# Fine aim: keys that nudge, a mouse that points, and an aim that holds

**Date:** 2026-12-03 · **Where:** `src/components/universe/controls.js`, `aim.js`, `scene.js`, `FlightSettings.jsx`, `src/components/galaxy/systems.js`, `scene.js`, `src/components/guide/pages.js` · **Research:** [how games do it](../../research/2026-12-03-fine-aim-with-keys-and-a-mouse.md)

## What the owner asked

“Since the arrow keys are fixed values for flying sometimes trying to aim the pointer at the place we want to jump is really annoying. Find a fix or drag or something to fix that and improve the flight controls.”

## Why it is annoying

An arrow key is the stick thrown all the way over: 2 rad/s of turn from the first frame. The aim is a cone 0.06 rad either side of the nose, and the nose has to rest in it for 0.4 s before the star is named. A 100 ms tap turns 0.2 rad, three cones wide, so the only way onto a star is past it and back. A mouse, the one precise thing on a desk, does nothing in flight. The numbers are in the research note.

## What changes

Three parts, each on both maps (`/universe` and `/galaxy` share `controls.js`), each small on its own.

### 1. The arrows nudge, then swing

A key that turns the nose (the arrows, and A and D when they turn) starts at a fifth of the stick and gets to all of it in a third of a second, on a curve that starts slow (`KEY_EASE`: `from` 0.2, `over` 0.35 s, squared). Let go and it is nothing at once; the ship’s own inertia rounds it off as it always did. Turning the other way starts again.

| key held | turned before | turned now |
| --- | --- | --- |
| 50 ms | 0.10 rad | 0.02 rad |
| 100 ms | 0.20 rad | 0.04 rad |
| 200 ms | 0.40 rad | 0.11 rad |
| 1 s | 2.0 rad | 1.6 rad |

So a tap is a nudge well inside the cone, and a held key in a fight loses a fifth of a second once. The roll and the throttle are as they were: neither is how a star is aimed at.

A slider in the flight settings, **Key easing** (0 to 2, 1 as it comes), stretches the third of a second; at 0, Off, a key is the whole stick at once, as it was.

Pure: `easeKeys(mem, axes, dt, c)` in `controls.js`, with `mem` the seconds each of the two has been held. The scene keeps one `mem` and clears it whenever the ship is not flown by hand.

### 2. A mouse drag points the nose

On a laptop or a desktop (`pointer: fine`), a drag with the mouse or the trackpad says how far the nose should go: drag right and it comes right by the angle the pointer moved on the screen, then stops. Drag the reticle’s distance to a star and the nose ends on the star. It is War Thunder’s mouse aim and Freelancer’s mouse flight in small: the mouse says where and the ship does the turning, at no more than its own rate.

- The scene keeps what is left to turn, `{ yaw, pitch }` in radians in the ship’s own frame. A pointer move adds to it (`pointBy`: the pixels times the camera’s radians a pixel times the Drag sensitivity setting; up is up unless inverted; held to 1.2 rad so a long drag doesn’t wind up).
- Each frame it asks the stick for a share of what is left (`pointInput`: `gain` 3 a radian, so the whole stick past a third of a radian and less and less as it closes, less again by `damp` 0.25 of the rate the nose is already coming round at, which is what stops it swinging past: flown through `ship.js`’s `step` it arrives without overshoot from Steering 50 % to 200 %), and takes off what the ship really turned (`pointStep`, from the ship’s `rate` and `tipRate`), so it ends where the pointer said whatever else had a hand on the nose. A 0.3 rad drag is nine tenths there in half a second at cruise.
- Let go and it finishes the turn, for 2.5 s at most; an arrow key takes its axis back at once.
- It is the hand’s flying only: no drag points the nose while the autopilot flies, a jump is under way or the whole map is in view, so a brush of the trackpad still ends no trip (why `dragSteers` kept the drag from laptops).
- A touch on such a device is not a drag that points; phones and tablets keep the stick as it is. Dragging up and down set to Throttle in the settings: the drag points left and right only.

### 3. The aim holds

A star once named stays named till the nose is 0.11 rad off it (`AIM_HOLD`), nearly twice the cone that got it, unless another star is in the cone, which takes it as before. The jump already comes round onto its star before it spools, so holding the name wider costs nothing, and a nudge too many no longer loses it. `starAhead` takes `hold`; `aimFrom` holds a generated star the same way.

## What was left out

- **Friction near a star** (Star Citizen’s ESP, Halo’s): the sky is full of stars, so the stick would be heavy everywhere.
- **A precision key** (Kerbal’s Caps Lock): one more key, for what the ramp does without one.
- **A wider cone to get the aim**: it would read out more of the sky on every sweep; the hold does the useful half.
- **Pointer lock in flight**: the pointer is wanted for the HUD, the targets and the places.

## Tests

`controls.test.js`: a tap’s push, the ramp’s end, the other way starting again, Off; a drag’s angle, its clamp, inverted and Throttle; and the ship flown through `ship.js`’s `step` by a drag of 0.3 rad ending within a hundredth of it, at the settings’ extremes too. `aim.test.js` and `systems.test.js`: the hold, and a star in the cone taking it. In a browser, `scripts/fine-aim-check.mjs` (`--galaxy` for a system): a tap’s turn eased and with Key easing off, the nose’s heading after a drag against the angle the pointer moved, and a drag under the autopilot ending no trip.

## Measured

In headless Chromium on software GL, 2026-12-03, on both maps: a 120 ms tap of → turned 0.02 rad eased (0.10 on the universe map and 0.20 in a galaxy system with Key easing off); a 180 px drag turned 0.183 rad of the 0.183 the pointer moved, level, and a 120 px drag up 0.122 of 0.122.
