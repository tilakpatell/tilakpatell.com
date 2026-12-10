# A crash’s own debris and a pass through the rings

2026-12-10, `claude/sharp-shannon-dckzwi` ([the decision](../../../decisions/2026-12-09-a-crash-throws-up-what-the-place-is-made-of.md)). Every picture and number here is headless software GL’s (SwiftShader), 1280 × 800, at mid quality, the Falcon flown. Software GL draws a frame in about a third of a second, so the ship steps about three frames’ worth of the wall clock in each (`handling.js`’s `catchUp`), and a picture is the frame nearest the moment asked for.

## How they were made

With the dev server up on this branch (`npx vite --port 5173`) and another on a worktree of `main` at `689a8830` (`--port 5174`, its `node_modules` allowed to Vite: without it the Basis transcoder is refused and every model falls back to its built shape, which changes the counts):

```
OUT=<dir> node scripts/ring-crash-check.mjs
OUT=<dir> node scripts/ring-crash-check.mjs --crash breakingbad --no-rings
BASE=http://localhost:5174 OUT=<dir> node scripts/ring-crash-check.mjs --crash breakingbad --no-rings
BASE=http://localhost:5174 OUT=<dir> node scripts/ring-crash-check.mjs --crash music --no-rings
```

The check puts the ship at rest 4 units off the ring, gives the camera 4 s to come round behind it, then holds W till the pass is met; the ring’s picture is the frame after.

## The pictures

[crash-rings-desktop.jpg](crash-rings-desktop.jpg), `main` on the left, this branch on the right, each 1.1 s into the crash:

1. Into Albuquerque (`breakingbad`) at the boost: on `main` a few red sparks in the fireball; here its blue crystal, Meshy’s `blueshard`, thrown out past it.
2. Into the music planet: on `main` nothing in its cloud; here its brass notes (`note`) and its stars.
3. Through the sitar’s strings a third of the way out (f 0.717): a note knocked ahead of the ship, the line on the HUD, Han’s line about the tune. Through its gap two-thirds out the same way, f 0.054: as faint as it is painted.

## The numbers

`window.__universe()`’s `calls` and `triangles`, the frame the check reads.

| | `main` | this branch |
| --- | --- | --- |
| at rest, 4 s after the first key | 98 draws, 210,453 triangles | 98 draws, 210,453 triangles |
| into Albuquerque, 0.3 s in | 47 draws, 70,542 triangles | 48 draws, 91,400 triangles |
| into the music planet, 0.3 s in | 44 draws, 70,226 triangles | 46 draws, 101,470 triangles |

A second run of the check on this branch read 36 draws and 110,145 triangles in the music crash: which frame lands nearest 0.3 s moves the count by a few draws, the chunks’ triangles stay. At rest nothing more is drawn: the pools are hidden till they’re thrown. A crash adds its kind’s chunks (26 of a model’s 800 or 1,200 triangles: 20,800 and 31,200) and, where it has one, its glints, for as long as it plays (about 2.5 s). A pass through a ring adds the same while its spray flies.

The ring’s pass, read by the check: the strings met at u 0.375 with f 0.717 (0.723 on the second run) (τ⊥ from the band’s painted α, the slant μ of the way the ship went); the gap at u 0.64 with f 0.054.

## Seen only here

Software GL only: the chunks’ maps, the glints under the bloom and the spray’s pace want a look on a real chip, at 60 frames a second, where `catchUp` is 1.
