# Evidence: the visitors of a home station (the home stations’ insides, lane F1)

What was looked at and measured for lane F1 of [the hand-off](../../HANDOFF-home-insides.md) ([the design](../../specs/2026-12-13-home-stations-lived-in-design.md), part B; [the decision](../../../decisions/2026-12-13-a-stations-people-are-still-copies-and-the-nearest-alive.md)), 2026-12-13, by `scripts/home-inside-check.mjs` on its own dev server, in this container’s Chromium drawing in software (SwiftShader, 1280 × 800). **Frame times on a real chip are owed**: nothing here says how fast it runs, only what a frame draws.

## The frame, before and after

Home, looked at through your own eyes (`--eyes`), every room from both ends and four views of the hall (`--at "-10,-9.5,-0.9;10,-9.5,0.9;-10,-22.5,-2.3;0,-16,1.57"`); the whole frame’s draw calls and triangles, the least and the most over the pictures. Half a quality level’s row of `src/lib/budgets.js` is what an inside is held to. The reports are beside this page (`report-<run>.json`).

| run | in the station | alive | the hall: calls | the hall: triangles | the other rooms: calls | triangles | half the row |
| --- | --- | --- | --- | --- | --- | --- | --- |
| before, mid (the cast taken out) | 0 | 0 | 26 to 28 | 18,283 to 29,956 | 25 to 30 | 8,748 to 57,011 | 250 calls, 750,000 |
| after, low | 8 | 3 | 35 to 38 | 124,906 to 166,517 | 25 to 32 | 11,308 to 68,177 | 175 calls, 400,000 |
| after, mid | 13 | 5 | 39 to 44 | 254,840 to 311,982 | 26 to 34 | 16,372 to 88,165 | 250 calls, 750,000 |
| after, high | 13 | 8 | 44 to 49 | 318,711 to 362,704 | 28 to 36 | 16,374 to 90,567 | 350 calls, 1,500,000 |

Ten of the thirteen stand in the hall, so the hall is where it shows: sixteen more calls at mid (a draw a body, one for the spots under them, and a skinned draw in place of an instanced one for whoever is alive) and about 280,000 more triangles, a twelfth of the calls and two fifths of the triangles half the row allows. The triangles are the figures’ own: Rick’s file is 41,000, Allen’s 31,000, the Star Wars people 16,000, the universe’s own 14,000 (5,600 to 9,900 in their light cuts). The low tier draws the five `core` rows and every second other, eight of the thirteen, three alive.

## What a visit to Home fetches for its people

Fetched as you dock, with the station, never with the map (`node` over `homeCast.js`’s `castOf` and `folkUrl`, the files’ sizes on disk): 2,662,072 bytes in 14 files on low, 5,329,036 in 21 on mid and 6,845,060 in 21 on high, and 145,244 more for the clip library’s six clips the first time one is played (the calm idle, the walk, the sat idle, the talk, the wave, the reach). `WORLD_MB` is lane Z’s to raise once the six stations’ casts are their own.

## The universe’s own aliens

Eight, by `scripts/meshy-home-f1.mjs` (its task ids in `scripts/meshy-home-f1-tasks.json`): a Lumen stargazer, a Brakk dock hand, a Quill archivist, a Mossa gardener, a Vex trader, an Orrin of crystal, a Tikk engineer and a Sable envoy; each rigged on Meshy’s skeleton with an idle and a walk of its own, three cuts (2,048, 1,024 and 512 maps; 14,000 triangles, 5,600 to 9,920 in the light cut). 40 files, 9,393,728 bytes in `public/models/universe/home/folk/`; the largest, the Mossa’s high cut, 938 KB.

Meshy’s credits: 376 of the lane’s 1,800 (eight concept images at 9, eight models at 30, eight rigs at 5, eight idles at 3; the walks come with the rig). The balance read 10,079 before and 9,703 after.

## Looked at

- `1-mid-talk-walk-and-views.jpg`: at mid, Rick turned to you with his line on the bubble (`--talk rick`); the Tikk engineer on its round past the sofa, Michael sat on it (`--follow tikk`: 5.54 m in 560 frames, alive throughout); three views of the hall.
- `2-high-a-lumen-talking.jpg`, `3-high-the-hall.jpg`: at high, a Lumen talking with its hands, and the hall from its south-east corner.
- `4-before-the-hall-empty.jpg`: the same corner before, nobody home.
- `5-low-the-hall.jpg`: the same corner at low, eight in the station.
- `6-the-eight-aliens-concepts.jpg`: the concept pictures the eight were modelled from.

## Fixed by looking

- **An exhibit’s card won over whoever stood before it.** Rick stood by the Languages panel, and E at him opened its card. E now answers the nearer of the two (`homeCast.js`’s `pickSpot`; the page’s screen always wins), and nobody is placed within 2 m of where an exhibit is read.
- **A walker that never walked.** Only the nearest five were alive at mid, and the walker was seldom one of them: it stood still for 560 frames. Whoever walks is alive first now.
- **The bubble at high.** The line is on the page for about three seconds of the clock; in software a frame at high takes long enough that the check’s picture is taken after it has gone (`said` in the report has the line). Not so on a chip that draws in time.
