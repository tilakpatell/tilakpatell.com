# Free roam’s play and its HUD: the numbers

Lane R2 of `docs/superpowers/specs/2026-12-05-worlds-space-sky-free-roam-design.md`, 2026-12-05. The design is the jobs’ own, “The second pass” (`specs/2026-10-23-galaxy-free-roam-jobs-design.md`).

Everything here is Lothal (a world with no level pack, whose ground has no edge) at `?quality=low`, in headless Chromium on a software GL, 1280 × 720, the random numbers seeded. A software GL draws about two frames a second, so the frame times say only that nothing moved; the draw calls and triangles are the renderer’s own counts.

## Before and after

`main` at `70aeb7cf` against the branch, the same play-through on both: land, read the board, take a job, go 1.2 km out and up to a camp.

| where | | draw calls | triangles | median frame | worst frame | HUD writes a frame |
| --- | --- | --- | --- | --- | --- | --- |
| at the landing | main | 3,399 | 596,490 | 617 ms | 700 ms | 2.36 |
| | branch | 3,384 | 596,401 | 617 ms | 733 ms | 0 |
| 1.2 km out, by a camp | main | 5,199 | 284,845 | 417 ms | 467 ms | 2.63 |
| | branch | 5,079 | 278,401 | 417 ms | 550 ms | 0 |

- The counts differ by what the crew and the grass were doing on the frame read; the lane adds no mesh, no material and no texture, so nothing compiles.
- The worst frame is the worst of eleven to sixteen frames, and moves 30 to 80 ms either way between two runs of the same build.
- “HUD writes” is the DOM mutations under `.surface-page` a frame, counted by a `MutationObserver` over six seconds standing still. On `main` the compass wrote each mark’s distance three frames in ten whether or not it had changed; now a mark’s words are written when they change (`surface/compassBar.js`), and a timed job’s seconds go into the element, not through the page’s state.
- With a job on, the two builds took different jobs (a bounty with three troopers out on `main`, a wreck to strip with nobody out on the branch), so that row is left out: 4,089 calls and 602,932 triangles against 3,939 and 596,399 are not like for like.

`MEASURE=1 node scripts/jobs-check.mjs lothal` prints the same counts for a later run (at the landing, and by what it finds out there).

## The check

`scripts/jobs-check.mjs`, all passing on the branch: Lothal at 1280 × 720 (21 checks), as a touch tablet at 744 × 1133 (`TABLET=1`, 21, run before the check of the note’s tap was added) and as a touch phone at 390 × 844 let into the worlds (`PHONE=1`, 22, the note’s tap among them), and Tatooine’s stand-in at 1280 × 720 (18: its ground is a game level’s and has an edge, so nothing further out).

The tablet run found one thing the lane then fixed: a spoken line, 560 px wide in the middle of the foot, lay across the Use pill at 744 wide.

## The pictures

- `desktop-before-after.webp`: the board, a job on, 1.2 km out and a job done, `main` on the left.
- `touch.webp`: the phone’s board, a job on and a find, and the tablet with a job on.
