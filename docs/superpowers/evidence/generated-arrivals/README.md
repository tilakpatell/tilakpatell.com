# Generated planets’ arrivals, seen

A generated planet’s way in, flown in the planet flight ([the design](../../specs/2026-12-13-generated-arrivals-design.md), [the decision](../../../decisions/2026-12-13-a-generated-planet-is-arrived-at-by-one-seeded-flight.md)).

Measured in this container: Chromium in software GL (SwiftShader through ANGLE), the Vite dev server, `quality=mid`. Software GL is slow, so the times are long but comparable with each other. A reading on a real chip is still to come: `scripts/fly-arrival-check.mjs` run on a machine with a graphics chip.

## Part 2: the flight draws it (2026-12-13)

Each run opened `#/fly/e:-14,-18:1:0?at=10,20,0&arrival=<kind>` (Qaiquio, a dry rocky planet), the development-only way a check asks for an arrival. It read `window.__FLIGHT__.landing.arriving()` every 150 to 200 ms and took a picture at each new beat. The scripts were throw-away probes, not committed; part 4’s check is the one to run.

**The crash (`part2-crash-*.webp`, 1024 × 768):**
- the page on after 14 to 16 s, the arrival readied, with none given up;
- the strike at 3.99 to 4.08 s, 3 to 5 m over the ground drawn, the finest leaf under the ship (depth 6);
- at rest at 9.15 to 9.33 s. Since the review it is `down` from that moment, parked, its camera’s glide playing on behind the wreck’s buttons;
- the climb shown through the fall, −38 to −52 m/s (it read 0 before the review);
- no console error, and no shader made mid-frame once the puffs and the furrow were compiled under the cover.

| picture | what it shows |
| --- | --- |
| `part2-crash-out.webp` | out of the cloud, smoking: a grey trail (it was a black blot that read as a hole in the sand) |
| `part2-crash-fall.webp` | the fall, the chase falling behind |
| `part2-crash-strike.webp` | the strike: dust in the ground’s own colour, the furrow begun |
| `part2-crash-plough.webp` | the plough and the slew |
| `part2-crash-after.webp` | the wreck parked after the hand-over: G, S and T offered, its smoke behind it |

**The smooth arrival (`part2-smooth-*.webp`):**
- out of the cloud 931 m up at 229 m/s, and level at 4.5 s;
- the flight’s own start at 6 s: 110 m/s and 286 m over the ground;
- no console error.

| picture | what it shows |
| --- | --- |
| `part2-smooth-out.webp` | its first frames, the ground whole to the hills |
| `part2-smooth-dive.webp` | the pull-out, banked onto the track |
| `part2-smooth-after.webp` | flying, the stick handed over: L offered |

**Holes in the descent.** A smooth arrival, `groundCore`’s `stats()` read every 100 ms through the whole descent, in software GL while the full test suite ran beside it:

| planet | screen | samples | with a hole (`holes` over 0) | most holes | the finest leaf under the ship not yet drawn (`under` false) |
| --- | --- | --- | --- | --- | --- |
| Qaiquio (`e:-14,-18:1:0`), dry | 1024 × 768 | 20 | 0 | 0 | 3 |
| Qaiquio | 1440 × 900 | 14 | 0 | 0 | 4 |
| Aimim (`e:-14,-18:5:0`), with a sea | 1024 × 768 | 21 | 0 | 0 | 11 |

No sky showed through the ground at any sample. Where `under` was false, a coarser real leaf stood under the ship while its finest came in: the ground was there, only less fine.

**By touch (`part2-touch-*.webp`):**
- No thumbs show while the arrival flies.
- They come with the stick: at a crash’s rest and at a smooth arrival’s hand-over.
- The stick is 116 px, and the throttle’s two buttons are 52 px each.

The crash, after the review, at both sizes (`part2-touch-1024x768-crash-rest.webp`, `part2-touch-744x1133-crash-rest.webp`):

| step | what happened |
| --- | --- |
| at rest | `down` at 9.27 to 9.33 s, with Get out, Rise and Take off offered and no HOVER |
| a tap on the stick | still `down` |
| Take off | `lift` |

The first touch picture, before the review, caught the arrival still flying at its rest: HOVER showing and no wreck buttons. Hence the change to hand a crash over the moment it is at rest. The smooth one is `part2-touch-744x1133-smooth-handover.webp`.

These later runs served the page from a second checkout, a git worktree whose `node_modules` is a link to the first. Its dev server refused, with 403, the fonts and the basis transcoder that live behind that link: an artefact of the setup, not of the page.

## What the probes found and part 2 fixed

- **The arrival’s clock started in `prepare`.** In software GL that was about 12 s before the first frame, so the first frame shown was already the rest. The clock now starts with the arrival’s first step.
- **Holes from 900 m up.** The first ground was streamed round the flight’s old start, 830 m ahead of where the smooth arrival begins, so its first frames looked through holes to the sky. The arrival is now readied first, and its first pose’s ground is waited for, with none missing (`holes` 0).
- **A chase that fell behind.** The arrival flies on the wall clock, but the chase eased by the frame’s capped seconds, so at software GL’s pace it fell 80 to 135 m behind and the ship was a speck. It now eases by the arrival’s own seconds.
- **The wreck’s smoke filled the parked chase.** The parked chase sits behind the wreck, inside its smoke. The planet-coloured puffs now thin out within 4 to 26 m of the eye.
- **The review (2026-12-13).** A crash now hands over parked the moment it is at rest, so touch has the wreck’s buttons at once. The crash’s climb reaches the HUD. The smoke is a grey with a little of the sky in it, its foot not far under its top. The puffs and the furrow are let go 100 s after the hand-over, or once the ship is 5 km off.

## Part 3: a hot dive from the map (2026-12-14)

The map at `quality=mid`, the ship taken to generated space E:1,0 (`__universeDebug.teleport`), the nearest rocky body found as `scripts/descent-check.mjs` finds it, and the ship put just off its air at the boost (`landing.diveAt(id, 20)`, W and Shift held). It was a throw-away probe, not committed; `descent-check.mjs`’s third step checks the same, without the pictures.

**On desktop, 1280 × 800** (`part3-1280x800-*.webp`):
- Into Biamiale (`E:1,0:256:2`), the line was “Too fast to land: going into Biamiale hard”.
- The dive was out of hand, with `roughFx`’s burn, then the white-out, and no crash on the map.
- `#/fly/…` came up with `history.state.usr` `{ arrival: 'crash', from: 'universe' }`.
- In the flight, the crash was readied with nothing given up. The fall came at 1.24 s, the strike at 4.02 s and the plough at 6.09 s, and it was `down` at 9.37 s with Get out, Rise and Take off.
- No console error.

**By touch, 1024 × 768** (`part3-1024x768-touch-*.webp`): the same body.
- The flight was `down` at 9.80 s, with the wreck’s three buttons and the thumbs.
- No console error.

| step | pictures |
| --- | --- |
| the map, just off the planet | `*-1-map` |
| the entry: the burn, the line said | `*-2-entry-burn` |
| the white-out | `*-3-entry-cloud` |
| the flight: out of the cloud, the fall | `*-4-flight-*` |
| the strike and the plough | `*-5-*`, `*-6-*` |
| the rest, parked | `*-7-flight-down` |

Seen and left for later, both since fixed (below):
- The furrow is always the earth’s brown, even on a snow world.
- On a slope the ground cuts through it (`part3-1024x768-touch-7-flight-down.webp`).

**`scripts/descent-check.mjs`, before and after the Middle-earth fix** (2026-12-14, the dev server, software GL):

| run | step 1, Middle-earth’s page | E:1,0 loaded |
| --- | --- | --- |
| this branch, before the fix, `quality=mid` | FAIL: `/middle-earth/shire`, want `/middle-earth` | FAIL |
| this branch, after the fix, `quality=mid` | ok: `/middle-earth/shire`, want `/middle-earth/shire` | FAIL |
| this branch, after the fix, `--quality low` | ok | FAIL |
| `main` at `3afa8a38`, `--quality low` | FAIL: `/middle-earth/shire`, want `/middle-earth` | FAIL |

In every full run, E:1,0 did not load. The script waits 600 s for it, after Middle-earth’s world had come up in the same page, and the whole run stopped at its 2,700 s limit. It does so on `main` too, so it is not this branch’s; steps 2 and 3 never ran in a full run here.

The third step alone (the same steps on a fresh page, `quality=low`) loaded E:1,0 and passed every check:
- the dive into Liasero (`E:1,0:256:0`) out of hand, with no crash on the map;
- `#/fly/…` with `{ arrival: 'crash', from: 'universe' }`;
- no console error.

## The furrow: its ground’s colour, and no notches (2026-12-14)

Flown at 1,024 × 768 by touch on the dev server, software GL, `?arrival=crash`. The probe read the drawn ground (`groundUnder`) under points on each of the furrow’s triangles, and its depth, at the strike, at rest and 1, 5 and 30 s after the hand-over. The numbers are in [the record](../../landed/entry-cutscenes.md).

| picture | what it shows |
| --- | --- |
| `furrow-before-strike.webp` | Biamiale, `at=35.1124,-93.3909,22.8764`, two vertices across: the ground cuts the furrow into rectangular notches |
| `furrow-after-strike.webp` | the same moment, nine across: one unbroken furrow along the slope, in the snow’s own grey |
| `furrow-snow-rest.webp` | the same, at rest after the hand-over |
| `furrow-temperate-plus5.webp` | Biadi (`e:1,0:82:0`), 5 s after the hand-over: the furrow is the darker green band under the ship. The chase stands under a tree, which is the planet-flying lane’s |

- The leaves under the scar were at depth 6, the finest, in every run and at every moment.
- The `before` picture's furrow was already tinted: the tint and the fix were made in the same run of work.

## Part 4: the check (2026-12-14)

`scripts/fly-arrival-check.mjs`, all 13 runs at `quality=mid`, the dev server, software GL: 13 of 13 passed, in 9 min 46 s.

| case | sizes | hand-over (the arrival's seconds) | the furrow over the ground | frames while arriving, p50 / p95 |
| --- | --- | --- | --- | --- |
| crash, Biamiale's slope | the three tablets and the desktop | `down` at 8.33 to 8.63 s, its rest due by 9.83 | 8 of 8,400 points (0.10 %), at most 0.12 m, depth 6 throughout | 217 to 283 / 284 to 350 ms |
| crash, Biadi's pines | the three tablets | `down` at 8.88 to 8.95 s, due by 10.10 | 15 of 8,720 (0.17 %), at most 0.13 m | 200 to 217 / 283 to 350 ms |
| smooth, Qaiquio | the three tablets | `fly` at 5.60 to 5.98 s, due by 7.00 | (none) | 217 to 267 / 250 to 317 ms |
| skim, Biadi's sea | the three tablets | the stick back at 5.17 to 5.39 s, due by 6.00 | (none) | 100 / 183 to 217 ms |

- No hole in the ground before any hand-over. No page error. By touch the wreck's Get out showed at each crash's rest, and the stick at each smooth arrival's end and each skim's bottom.
- On `main` before the furrow's nine across (#2379), the same check failed both crashes at 1024 × 768: 373 of 1,050 points (35.5 %) on the slope, 168 of 1,090 (15.4 %) among the pines.
- The hand-over's times are the last moment read while it still arrived, sampled every 100 ms in frames of 200 to 350 ms, so they read a little early.

| picture | what it shows |
| --- | --- |
| `part4-crash-slope-1024x768-touch-1-out.webp` | half a second out of the cloud, smoking |
| `part4-crash-slope-1024x768-touch-2-strike.webp` | the strike, the furrow begun in the snow's own grey |
| `part4-crash-slope-1024x768-touch-3-handover.webp` | a second after the hand-over: the wreck's buttons by touch |
| `part4-crash-slope-1024x768-touch-4-after.webp` | five seconds on, the camera's glide round onto the wreck |

## A smooth arrival’s cloud is the cover (2026-12-14)

`smooth-dissolve-1024x768-touch.webp`: a calm dive into Biamiale (`E:1,0:256:2`) from the map, 1024 × 768 by touch, the dev server, software GL. The page’s cover, in the deck’s colour (`rgb(242, 244, 246)`), at 41 % at the arrival’s 0.84 s, the ship 700 m up. The picture was taken with the page’s animations paused at that moment (DevTools’ `Animation.setPlaybackRate` 0), since a screenshot in software GL takes longer than the 0.8 s fade. Unpaused, the cover read 1 at 0.54 s, 0.42 at 0.81 s, 0.09 at 1.07 s and 0 at 1.33 s. Why a smooth arrival has no cloud of its own: [the design](../../specs/2026-12-13-generated-arrivals-design.md), “The look”.

## The HUD over an arrival (2026-12-14)

`hud-over-smooth-1024x768-touch.webp`: a smooth arrival into Qaiquio at its 3 s, 384 m up and falling at 47 m/s, from `scripts/fly-arrival-check.mjs`'s `smooth` case at 1024 × 768 by touch. The brand, the map (top right) and the gauge (bottom left) show while it flies; the stick does not. The HUD is the planet-flying lane’s (`FlightHud.jsx`), which was asked about it.

## A skim’s spray, and the skim at 5 m (2026-12-14)

`scripts/fly-arrival-check.mjs`’s `skim` case (Biadi’s open sea, `e:1,0:82:0?at=18,54,90`), the dev server, software GL, at the skim’s bottom.

| picture | what it shows |
| --- | --- |
| `skim-before-14m-1024x768-touch.webp` | `main`: the skim 16 m up by the HUD, no spray |
| `skim-after-5m-spray-1024x768-touch.webp` | this change: the skim 7 m up by the HUD, its spray round and behind the hull |

- **The spray in view at the skim’s bottom:** 26 to 35 puffs of 60 on the three tablets at mid and low; the check fails a skim under 10. With this spray on a 14 m skim: none thrown at all. Spray tuned for 14 m threw 54 to 60, but none of it in view, which is why the skim was lowered.
- **Frame times** at 1024 × 768 while it arrives, from the check’s own report, two runs each:

  | | mid p50 / p95 / longest | low p50 / p95 / longest |
  | --- | --- | --- |
  | `main` (14 m, no spray) | 100 / 200 / 267 to 283 ms | 50 / 117 / 133 ms |
  | this change (5 m, spray) | 83 / 200 / 267 ms | 50 / 117 to 133 / 150 to 167 ms |

  Low’s longest frame is one or two frames longer. Software GL, so comparable run to run, not a chip’s.
## A crash cleared of clutter (2026-12-14)

`scripts/fly-arrival-check.mjs`’s `crash-wood` case (Biadi, among pines), 5 s after the hand-over, 1024 × 768 by touch, the dev server, software GL.

| picture | what it shows |
| --- | --- |
| `clearing-before-1024x768-touch.webp` | `main`: the wreck at rest inside a pine’s crown; the check’s “ship in frame at rest” fails, both the arrival’s camera (44.3 m off) and the chase (23.2 m) blocked |
| `clearing-after-1024x768-touch.webp` | this change: its plough and rest cleared; in frame from both, nothing between |

`--cases crash-wood,crash-slope` on the three tablets: 6 of 6 passed, the wreck at the middle of the frame from the arrival’s camera (14.6 to 46.0 m off) and from the chase (19.4 m).

## A calm dive set down (2026-12-14)

`scripts/fly-arrival-check.mjs`’s `land` case (Qaiquio, `e:-14,-18:1:0?at=10,20,0&arrival=smooth`), the dev server, software GL. The whole matrix, now 16 runs at mid: 16 of 16 passed in 12 min.

| picture | what it shows |
| --- | --- |
| `land-hover-1024x768-touch.webp` | the hover over the site, turning; the HUD’s gauge and map hidden while it arrives (#2400) |
| `land-set-down-1024x768-touch.webp` | a second after it set down: parked, Get out, Rise and Take off by touch |
| `land-at-rest-1024x768-touch.webp` | five seconds on, the camera come round behind it |
| `land-set-down-744x1133-touch.webp` | the same set-down, the tablet held upright |

- Set down at 6.60 s on all three tablets (`still` 6.6, gated by 7.6), parked in `'down'`; the ship in frame at rest from the arrival’s camera and the chase, nothing between; no hole; no page error.
- The `smooth` case, now Biadi’s open sea with no site in reach, flies on as before: `'fly'` at 5.6 to 6.0 s.
- **Frame times** while it arrives, 1024 × 768, two runs each, from the check’s report (p50 / p95 / longest):

  | | mid | low |
  | --- | --- | --- |
  | `main`: Qaiquio’s calm dive flown on | 250 / 267 to 283 / 283 to 300 ms | 150 / 167 / 167 ms |
  | this change: set down | 183 / 250 to 267 / 267 to 283 ms | 117 / 167 to 183 / 183 ms |

