# The home system on the card, and what each stall was, 17 December

The desktop proof of 16 December ([2026-12-16-home-system-and-hangar.md](2026-12-16-home-system-and-hangar.md)) ran: run [49914406121](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49914406121), 16 December 21:54 UTC, at this branch's `e63a282`, on the owner's RTX 5090 (driver 621.01, ANGLE D3D11, Chrome 159) at 3,840 × 2,160, `node scripts/desktop/proof.mjs script --script home-system-proof`. Its first try, run 49909002007, failed at the proof step. Its ten frames of the map are on the bucket as WebP, `https://assets.tilakpatell.com/audit/2026-12-17-space-stations/card-before/49914406121/system-<level>-<phase>.webp`, with the bay's two (`hangar-home-bay-<level>-after.webp`).

## The card's numbers

`system/report.json`, a row a phase (`scripts/home-system-perf.mjs` at that commit). Frame times in ms; stalls are the main thread's long tasks over 50 ms; the counts are the renderer's at the phase's end.

| level | phase | p50 | p95 | worst | frames over 50 ms | stalls (total ms) | draw calls | triangles | textures | programs (made in it) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ultra | settle | 2.4 | 7.0 | 197 | 6 | 5 (513) | 113 | 1.41M | 360 | 288 (3) |
| Ultra | idle | 2.5 | 5.0 | 95 | 3 | 3 (260) | 150 | 1.83M | 361 | 288 (0) |
| Ultra | fly | 2.4 | 5.8 | 1,924 | 7 | 7 (2,591) | 58 | 1.24M | 373 | 288 (0) |
| Ultra | approach | 1.9 | 4.5 | 293 | 11 | 8 (792) | 53 | 115k | 397 | 290 (2) |
| Ultra | station | 0.3 | 0.7 | 951 | 8 | 9 (1,895) | 47 | 115k | 397 | 290 (0) |
| Low | settle | 2.6 | 4.6 | 80 | 1 | 0 (0) | 112 | 380k | 141 | 255 (2) |
| Low | idle | 2.8 | 4.1 | 74 | 1 | 1 (81) | 112 | 380k | 145 | 256 (1) |
| Low | fly | 2.8 | 4.6 | 752 | 1 | 1 (741) | 78 | 284k | 153 | 257 (1) |
| Low | approach | 2.3 | 4.5 | 54 | 1 | 1 (65) | 50 | 92k | 186 | 259 (2) |
| Low | station | 0.3 | 0.7 | 141 | 1 | 1 (89) | 47 | 92k | 186 | 259 (0) |

Fast between stalls, stopped dead in them. At Ultra the flown Falcon is 587k of the triangles (its rim 265k, main 207k, details 115k), at Low 99k. The bay on the card, landed: 670 draw calls and 3.99M triangles at Ultra, 299 and 660k at Low (`hangar/shots-after.json`). Two of the phases did not measure what they were named for. Its own frames show it: `approach` flew on at boost into the station, crashed and landed ([Ultra](https://assets.tilakpatell.com/audit/2026-12-17-space-stations/card-before/49914406121/system-ultra-approach.webp): smoke, debris, “Docking fee waived”; `crash-smoke`, `crash-fire` and `blast` among what it drew), and `station` was taken landed, on the Classic page ([Ultra](https://assets.tilakpatell.com/audit/2026-12-17-space-stations/card-before/49914406121/system-ultra-station.webp): “LANDED · HOME”), hence its 0.3 ms.

## What each stall was

Which numbers are whose: the worst frames, the phases' counts and the pictures are the card's. What came in which frame (textures, programs, the hull's meshes) is software GL's (SwiftShader, this container, Low, 1280 × 720), where every frame takes 500 to 1,400 ms and no frame can be timed. The card's run had no `--why`; its next run does.

- **Ultra fly, 1,924 ms (Low fly, 752 ms): the ships that come into view; not the stations'; most likely on `main` too, not proven.** The ship is about 35 km from Home in it (software's distance, the same flight), past the hull's 8.7 km. The renderer gained 12 textures and 30 geometries at Ultra, 8 and 31 at Low; it made no program at Ultra and one at Low. Ships came into view round it: a TIE interceptor, an Imperial fighter, an A-wing, the traffic's X-wings, freighter, shuttle and transport, a Sketchfab model at Low. In software the same flight gains no texture at all (13 frames cover too little of it). Left to the living cast: [the ships that come into view](../../left/living-cast/the-ships-that-come-into-view-in-flight-hold-a-frame-two-seconds.md).
- **Ultra station, 951 ms (Low, 141 ms): landing at Home and the page coming up; a station's, not this pull request's.** No program and no texture in it, so the main thread's. Left to the home insides: [landing into its page](../../left/home-insides/landing-at-home-into-its-page-holds-a-frame-near-a-second.md).
- **Ultra approach, 293 ms (Low, 54 ms): the Home hull's first draw and the crash; the hull's part is this pull request's, and fixed here.** In it the renderer gained 24 textures and 2 programs at Ultra, 33 and 2 at Low. Software followed the hull frame by frame (`report.hull`, below). On this branch before today, no renderer reached the hull (`homeBay.js` built it with its tier alone), so the compile its steps name never ran. The hull was shown, then its 16 textures went to the chip over the next five frames as its pieces came into view (3, 2, 6, 4, 1). Its 2 programs were made in the same frames. Given the renderer, three's `compileAsync` made 4 programs, 2 of them never drawn: the shown frame and the next each made one more, and 2 more came once the space light's finish was on the hull. Fixed ([the entry](../../landed/home-insides/2026-12-17-the-home-hull-is-sent-and-warmed-before-it-is-shown.md)), measured in the same flight: the 16 textures go 4, 3, 3, 3, 3 on the five frames after each surface is painted, the hull still its stand-in. The 2 programs, with the finish on, are made over the next two frames by the map's `warm`. The frame that shows it makes no program and sends one texture, and nothing is made again after. The crash's part (its fire, smoke and blast first drawn) is not the hull's, and the probe no longer crashes.
- **Ultra settle, 197 ms (idle, 95 ms): the map's first seconds; the map's, not the stations'; on `main` too, most likely.** Three programs were made in `settle` at Ultra, and a texture and 19 geometries came in `idle` as ships came into view. Nothing of the stations is built 35 km out. Left to the universe: [the map's first seconds](../../left/universe/the-maps-first-seconds-hold-a-frame-two-hundred-ms-at-ultra.md).

## The probe, put right

`scripts/home-system-perf.mjs`, 17 December: `approach` stops 2 km out (it flew into the station), and `station` stops the ship 400 m from the hangar's door at its height, nose on it, under the body (it was put by the body's middle, landed). It also has `--why`: the frames over 50 ms with what they gained, the WebGL uploads and compiles they ran and their time, and the main thread's time by file from a CPU profile sampled each millisecond (on the card the profiler adds a little to every frame). There is `report.hull` for the whole visit, and `--phases` to run some. `scripts/home-system-proof.mjs` passes `--why`, so the next card run names its own stalls.

A view the card had not shot, `outside`: the whole Home station from about 4.3 km, its antenna to its hangar on the mast, the Falcon stopped beside the hangar for scale (a few pixels at this size, a quarter of the hangar's length; at 4K three times that). Software GL at Low: ![the Home station from outside, its hangar under it](https://assets.tilakpatell.com/audit/2026-12-17-space-stations/home-system-perf-hangar/software-low-outside.webp) and `station` now: ![the Falcon by the Home hangar, not landed](https://assets.tilakpatell.com/audit/2026-12-17-space-stations/home-system-perf-hangar/software-low-station.webp)

Software GL at Low, the final run (`node scripts/home-system-perf.mjs --quality low --shots --drawn --why`): 104 to 107 draw calls and 378k triangles sitting and flying, 65 and 281k coming in, 77 and 286k by the hangar, 97 and 351k in `outside`, 254 to 256 programs. Ultra was not run here: it ran this container out of memory on 16 December.
