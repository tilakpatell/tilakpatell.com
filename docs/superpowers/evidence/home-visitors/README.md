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

Home’s own lane landed its plan the same day (the atrium 48 m wide under its orrery, a cantina, a garden and a gallery, seventy-odd pieces of furniture), so it was all measured again on the concourse, the regulars spread into its wings (seven in the atrium, one each in the cantina, the garden and the gallery, one in the lobby, two in the bay); four views of the atrium (`--at "-22,-9.5,-0.9;22,-9.5,0.9;0,-16,1.57;0,-16,-1.57"`), `report-concourse-<run>.json`:

| run | in the station | alive | the atrium: calls | the atrium: triangles | the other rooms: calls | triangles | half the row |
| --- | --- | --- | --- | --- | --- | --- | --- |
| before, mid (the cast taken out) | 0 | 0 | 37 to 49 | 67,386 to 129,067 | 25 to 59 | 9,392 to 190,706 | 250 calls, 750,000 |
| after, low | 8 | 3 | 43 to 57 | 127,817 to 217,859 | 26 to 61 | 11,920 to 171,354 | 175 calls, 400,000 |
| after, mid | 13 | 5 | 47 to 62 | 258,393 to 343,250 | 26 to 64 | 16,984 to 240,164 | 250 calls, 750,000 |
| after, high | 13 | 7 to 8 | 53 to 66 | 328,528 to 397,160 | 28 to 65 | 16,986 to 273,581 | 350 calls, 1,500,000 |

The most a frame draws with them in it: 64 calls (the cantina) and 343,250 triangles (the atrium from its south-west corner) at mid, a quarter of the calls and under half the triangles half the row allows; 66 and 397,160 at high; 61 and 217,859 at low. The first table is the atrium as it was that morning, 24 m wide.

In that first hall ten of the thirteen stood together, so it is where the cast’s own cost shows: sixteen more calls at mid (a draw a body, one for the spots under them, and a skinned draw in place of an instanced one for whoever is alive) and about 280,000 more triangles, a twelfth of the calls and two fifths of the triangles half the row allows. The triangles are the figures’ own: Rick’s file is 41,000, Allen’s 31,000, the Star Wars people 16,000, the universe’s own 14,000 (5,600 to 9,900 in their light cuts). The low tier draws the five `core` rows and every second other, eight of the thirteen, three alive.

## What a visit to Home fetches for its people

Fetched as you dock, with the station, never with the map (`node` over `homeCast.js`’s `castOf` and `folkUrl`, the files’ sizes on disk): 2,662,072 bytes in 14 files on low, 5,329,036 in 21 on mid and 6,845,060 in 21 on high, and 145,244 more for the clip library’s six clips the first time one is played (the calm idle, the walk, the sat idle, the talk, the wave, the reach). `WORLD_MB` is lane Z’s to raise once the six stations’ casts are their own.

## The universe’s own aliens

Eight, by `scripts/meshy-home-f1.mjs` (its task ids in `scripts/meshy-home-f1-tasks.json`): a Lumen stargazer, a Brakk dock hand, a Quill archivist, a Mossa gardener, a Vex trader, an Orrin of crystal, a Tikk engineer and a Sable envoy; each rigged on Meshy’s skeleton with an idle and a walk of its own, three cuts (2,048, 1,024 and 512 maps; 14,000 triangles, 5,600 to 9,920 in the light cut). 40 files, 9,393,728 bytes in `public/models/universe/home/folk/`; the largest, the Mossa’s high cut, 938 KB.

Meshy’s credits: 376 of the lane’s 1,800 (eight concept images at 9, eight models at 30, eight rigs at 5, eight idles at 3; the walks come with the rig). The balance read 10,079 before and 9,703 after.

## Rigging: the bellies, the feet and the moves (2026-12-13)

The owner saw the aliens’ bellies pop out. Photographed by `scripts/folk-shot.mjs` (a body as a station stands it: rest, still copy, idle, second idle, walk, talk, listen, wave, reach, sat; front and side, two moments a row), in software GL. The “before” sheets are stood by a copy of the template as it was (`--body`); their idle2 and listen rows show the idle (there were no such moves), and their sat row the idle (the old template loaded the sat idle only for a sofa’s group).

- **The cause.** Meshy’s own idle (action 0), made with each alien’s rig, turns the hips 39° about the up axis and bends the back over them: Spine and Spine01 about +11° each, Spine02 5° to 8°, the hips tipped back about 7° (the clip’s mean against the body’s rest, for all eight alike). Turned back to face its walk, the upper body was then off by up to 40°, and the back arched, the belly pushed out. Every still copy was baked from its first frame, so every alien in a station showed it, not only the few alive.
- **Not the cause.** The skin weights, the light cut and the rest: each clip file’s skeleton matches its body’s bone for bone (positions, turns, scales), and the arch is the same on all three cuts.
- **The fix.** Meshy’s idle is not played; an alien stands in the library’s calm idle or its second, laid on its own rest as everyone else’s are. Its own walk keeps only bones’ turns and the hips’ height (`homeMoves.js`’s `keepTrack`). The pictures: `rigging/rig-<alien>.jpg`, before beside after.
- **Feet through the floor.** The library’s idle, laid on a figure, sank 34 of the 58 others below the floor, as they were stood from where their skin was bound: Galadriel 0.21 m, Hagrid 0.13, the Aqualish 0.12, the Neimoidian 0.11, the Mandalorian 0.10; the four astronauts floated about 0.2 m above it. Stood now by where their feet are in their idle: none more than 0.011 m off the floor. The idle row’s lowest point per figure is in `folk-shot`’s numbers.
- **The still copies’ clothes.** The Mandalorian (9 materials), Leia (3) and the Rodian (2) wore their first material all over as still copies (the Mandalorian all black). Baked now a part a material (`homeBody.js`’s `bakeParts`): `rigging/materials-before-after.jpg`. Krombopulos Michael’s file (21 parts, some without UVs) bakes nothing, so his still copy would be invisible; no station has him yet.
- **Every figure.** `rigging/all-before.jpg` and `all-after.jpg`: each FOLK figure’s still copy from the front and the side and its talk. Broken before: the eight aliens (the arch); 34 sunk feet and four floating astronauts (above); three still copies in one material; Krombopulos with no still copy. Still as they were: the astromech, the power droid, the mouse droid and Soundwave are still copies with no clips (`rig: 'still'`; the sheet draws them only in their talk column). No figure stands in a T-pose; Bumblebee is not in the table.
- **The moves.** A broad body (its waist’s half-width over its arm’s reach, `wideOf`: people 0.06 to 0.44, Brakk 0.46, Tikk 0.48, Vex 0.62) talks with open hands, which kept the usual talk’s hands from going through its belly. Two stood face to face take turns, one talking, one listening and looking at the other.
- **In the station.** `scripts/home-inside-check.mjs --station home --quality mid --rooms hall --talk vex --eyes`: the hall 56 and 57 calls, 293,740 and 294,099 triangles; talking to Vex 62 calls and 339,465 triangles (half mid’s row: 250 and 750,000); 14 people, 5 alive; a frame 195 to 254 ms in software GL. `rigging/home-vex-talking.jpg`.

## Looked at

- `1-mid-talk-walk-and-views.jpg` (this and the four after it, in the atrium as it was that morning): at mid, Rick turned to you with his line on the bubble (`--talk rick`); the Tikk engineer on its round past the sofa, Michael sat on it (`--follow tikk`: 5.54 m in 560 frames, alive throughout); three views of the hall.
- `2-high-a-lumen-talking.jpg`, `3-high-the-hall.jpg`: at high, a Lumen talking with its hands, and the hall from its south-east corner.
- `4-before-the-hall-empty.jpg`: the same corner before, nobody home.
- `5-low-the-hall.jpg`: the same corner at low, eight in the station.
- `6-the-eight-aliens-concepts.jpg`: the concept pictures the eight were modelled from.
- `7-the-concourse-mid.jpg`, `8-the-concourse-high.jpg`: on Home’s concourse as it landed: the atrium under the orrery from three places, the gallery, the garden and Saul in the cantina at mid; the atrium from its south-west corner at high. The walker went 3.74 m in its 560 frames there.

## Fixed by looking

- **An exhibit’s card won over whoever stood before it.** Rick stood by the Languages panel, and E at him opened its card. E now answers the nearer of the two (`homeCast.js`’s `pickSpot`; the page’s screen always wins), and nobody is placed within 2 m of where an exhibit is read.
- **A walker that never walked.** Only the nearest five were alive at mid, and the walker was seldom one of them: it stood still for 560 frames. Whoever walks is alive first now.
- **The bubble at high.** The line is on the page for about three seconds of the clock; in software a frame at high takes long enough that the check’s picture is taken after it has gone (`said` in the report has the line). Not so on a chip that draws in time.
