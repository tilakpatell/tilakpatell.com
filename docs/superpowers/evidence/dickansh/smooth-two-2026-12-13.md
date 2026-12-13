# Dickansh’s world, smooth, round two: the Tiffin House built in slices, and the wobble’s cause

The smooth lane’s second round, 2026-12-13: `createTiffin` sliced across frames, and a correction to [round one](smooth-2026-12-13.md). `main` at `1bc59180` against the branch, both measured by `node scripts/dickansh-smooth.mjs --tiers low,mid --parts stalls --places tiffin-near` in software GL at 1280 × 800.

## The Tiffin House’s life, built a slice a frame

`tiffin/run.js`’s `createTiffin` awaits a `pause` between its heavy steps (its people, the thumbnails, the worktops, the signs and meters, each of the three first guests and their plate, the menu board); `herostage.js` hands it the next frame, and its people stay out of sight till it is done. The script now names, for each stall, the time spent under a build and its longest unbroken run of samples (`scripts/lib/smooth.mjs`’s `under`): in software GL a frame is itself a task of 300 ms or more, so “the longest task it ran in” cannot tell a slice from the frame beside it.

| coming near the Tiffin House | low | mid |
| --- | ---: | ---: |
| `createTiffin`, ms in all | BEFORE_LOW_MS → AFTER_LOW_MS | BEFORE_MID_MS → AFTER_MID_MS |
| its longest unbroken run, ms | BEFORE_LOW_RUN → AFTER_LOW_RUN | BEFORE_MID_RUN → AFTER_MID_RUN |

A run is cut by any sample that is not under it (the emulator’s GL calls show as `(program)`, apart from the stack), so the runs read short on both; what moves is that on `main` the whole build was one task, now it is about nine, a frame apart. The hall’s draws and pictures at low were looked at after: the house’s people are there once it is done (222 draws, 506k triangles on foot in the hall, with today’s `main` under it).

## A correction: the walker’s wobble is not the arch posts

Round one put the walker’s 1 px rms wobble down the carpet to the camera pulled in at the carpet’s arch posts. That was a guess from the pictures, and wrong: the arch posts are not walk solids (`partywalk.js`’s solids within 6 m of the carpet are a hanging swag at z 11, the gate’s box at z 4 to 5, a round at (4.3, 23.4) and two at (±5.2, 37.6)). The jitter part now keeps the walker’s and the camera’s place each frame, and they show two things. The walker itself is stopped short against something along the carpet (its x held at −2.706 m for half a second while it slides along it): the standing guests, `heroset.js`’s `standing`, each a 0.28 m round solid (`partyWalk`’s `guests`). And the camera is pulled in, its distance from the head falling a metre in a tenth of a second, while it stands no higher than about 2.7 m: `granbywalk.js`’s `clearTo` tests a span from 0.9 m under the camera to 0.6 m over it, so a 1.8 m guest counts. Neither is a matter of the clock (the same at every frame rate), so it is left: whether a guest should stop the walker, or the camera, is the party’s call (the hand-off’s Left).
