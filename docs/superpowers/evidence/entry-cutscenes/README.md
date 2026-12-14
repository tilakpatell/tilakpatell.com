# The entry cutscenes, measured

Hogwarts’ dive, the first world with an entry cutscene ([the design](../../specs/2026-12-10-entry-cutscenes-design.md), [the decision](../../../decisions/2026-12-11-a-world-is-entered-on-film-with-your-own-ship.md)). Measured in this container: Chrome for Testing 158 in software GL (SwiftShader through ANGLE), 4 cores, the Vite dev server. Software GL is slow, so the times are long but comparable with each other; a reading on a real chip and a tablet is asked for in [the hand-off](../../HANDOFF-entry-cutscenes.md).

## The films

`node scripts/cutscene-film.mjs hogwarts` (2026-12-11), drawn from the world itself at 1920 × 1080, 24 frames a second, on a faked page clock. The world opens with `quality=high&calibrate=off`; each clip opens its own page, about 90 s to load, then 4 to 13 s a frame.

| clip | seconds | 1080p | 720p |
| --- | --- | --- | --- |
| `dive-in` | 3.0 | 936 KB | 423 KB |
| `dive-towers` | 3.0 | 1,017 KB | 491 KB |
| `dive-water` | 3.0 | 904 KB | 421 KB |
| `dive-hold` | 4.0 | 1,177 KB | 547 KB |
| `dive-station` | 3.5 | 1,039 KB | 484 KB |
| `dive-lawn` | 3.5 | 1,098 KB | 506 KB |
| all six | 20.0 | 6.2 MB | 2.9 MB |

A visit plays four clips: the first, a branch, the hold and its outro, about 4.2 MB at 1080p and 1.9 MB at 720p (`du -cb` over `dive-in`, `dive-towers`, `dive-hold` and `dive-station`). Drawing all six took about 80 minutes here with other work beside it, the hold the longest (24 minutes for its 108 frames, the castle close).

## In the browser

`OUT=lab/cutscene-check/<run> node scripts/cutscene-check.mjs [--later] [--tablet] [--ship cruiser]` (2026-12-11), on the dev server, `quality=mid`: the ship put just off Hogwarts’ air at cruise, its dive, the scene, → (or the right-hand button) at the choice, and on into the world. Times are from the overlay coming up; frames are the worker’s own intervals (its `requestAnimationFrame`, timed inside it), while the world builds and once it has; the longest task is the main thread’s, over the scene.

| run | first beat | choice | world drawn | Skip | dissolve | the world’s first frame | frames building (p50 / p95 / max) | frames built | longest task |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| desktop, first visit, the Falcon | 8.15 s | 9.73 s, → the water | 34.44 s | 37.38 s | 107.50 s | the arrival’s first shot, exactly | 86 / 565 / 1,358 ms | 683 / 906 / 1,057 ms | 4,410 ms |
| tablet by touch, first visit, the Falcon | 7.84 s | 9.87 s, its right-hand button | 34.01 s | 35.13 s | 79.43 s | the arrival’s first shot, exactly | 77 / 487 / 831 ms | 487 / 696 / 1,047 ms | 4,027 ms |
| desktop, first visit, the cruiser | 6.48 s | 8.32 s, → the water | 34.80 s | 36.66 s | 85.25 s | the arrival’s first shot, exactly | 50 / 497 / 882 ms | 640 / 834 / 933 ms | 4,058 ms |
| desktop, a later visit, the Falcon | 8.09 s | heard with the branch: the towers | 36.11 s | 39.91 s | 115.33 s | the lawn’s opening pose, exactly | 80 / 401 / 766 ms | 1,000 / 1,083 / 1,390 ms | 3,180 ms |

Every run held the scene till the world had drawn, offered Skip only after it, and dissolved onto the world’s first frame (its camera read as drawn as the dissolve began, against the script’s `outroEnds`): no console error in any. What software GL does to these:

- **The worker’s first frame came 6.5 to 8.2 s after the overlay.** Inside it (timed on a probe): the stage made at 1.0 s, the ship’s maps in by 1.0 s once fetched beside everything else (3.6 s, waited for in turn, before), and the stand-in ship dressed in 3.5 to 4.2 s while the page compiled Hogwarts on every core (the same falcon builds in 43 ms warm, 417 ms cold, in a quiet worker). The overlay gives it `FIRST_MS`, 10 s.
- **The frames are slow, and the scene slower.** The film’s frames and Hogwarts’ share one software graphics process: 0.5 to 0.7 s a frame once the world draws beside it. The scene’s clock moves by at most 50 ms a frame, so the dissolve came 45 to 73 s after the world had drawn. Nothing here says what a real chip does: [the hand-off](../../HANDOFF-entry-cutscenes.md) asks for that reading.
- **The main thread’s longest tasks are Hogwarts building** (3.1 to 4.4 s). The film never waits on them, its thread is its own; the choice does, being the page’s to show and to hear. On a later visit, three runs out of three, the page heard the choice only with the branch, in one task: the worker posted them 2.9 s apart (timed inside it), while the page drew Hogwarts’ warm-up round the lawn, no task of its own over 600 ms. The towers played, as when nobody chooses; a later visit’s world, running under the scene rather than held on its arrival, also takes the film’s frames to a second. [The hand-off](../../HANDOFF-entry-cutscenes.md) has what to do if a real chip does the same.
- **A tablet is asked before Hogwarts’ 39 MB loads**, and a world that asks plays no scene: the tablet ran as the visitor who said “Always load on this device”.

## Back before the world is up (2026-12-14)

Dive into Middle-earth from the map (the nav map, Middle-earth, “Skip the trip: straight in”), then press the browser’s Back within about a second of `/middle-earth/shire`. Measured on the production build (`npm run build`, `vite preview`), `quality=low`, at 1280 × 800 and at 1024 × 768 by touch, unless a row says otherwise.

| | on main | after the fix |
| --- | --- | --- |
| the entry’s overlay | over the map at full opacity, then fading at +30 s (the hold’s cap) and gone by +45 s | gone within 3 s |
| the map page | `data-leaving="dive"` for good | thawed (`leaving` null) |
| the map’s clock over 3 s of wall time (dev server) | about 0.02 s: frozen | 0.40 s, as a fresh map’s (0.40 s) |
| the ship, W held 2 s (dev server) | 0 units | 1.17 units, as a fresh map’s (1.20) |
| a second dive | (the map frozen) | into `/middle-earth/shire`, the world drawn |
| console errors | none | none |

The pictures `quick-back-prod-{desktop,tablet}-after-back-{a,b}.webp` are two frames apart after the Back. The ship and the asteroids moved between them.

`scripts/descent-check.mjs --quality low`, which goes back the moment the world’s address comes:

| run | the result |
| --- | --- |
| main | stopped at its 2,700 s limit: E:1,0 never loaded, the map frozen behind it |
| this fix | every step passed in 104 s, no errors |

In one run before the planet-only pick, step 3’s rocky body was a small moon of the giant step 2 crashed into (`E:1,0:256:3:2`). Hit at the boost, the ship crossed the moon’s thin air between two frames and struck the moon: the map’s crash, not the dive. `entry.js`’s `entering()` reads where the ship is, not the way it came. That is the map’s rule, not this step’s, so the step now takes a planet. The finding is in [the hand-off](../../HANDOFF-entry-cutscenes.md).
