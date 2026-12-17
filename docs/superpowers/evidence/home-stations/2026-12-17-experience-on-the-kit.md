# Experience on the kit: his pictures beside the site's, and the dock at Low

2026-12-17, `claude/home-stations-experience` (#3333). Software GL in a cloud container (no graphics chip); no frame time here says what a real chip does.

## Alone, under his chain, from his stops, against his pictures

`node scripts/station-check.mjs --small --size 1000x562 --tier high --more "station=experience" --against <his 1000×562 pictures as <view>.png> --views "<his stops as ^eye,look>"` (his pictures: `claude/hangar-source` at `7cff4296`, `hangar-source/experience/shots/`). The share of pixels more than 16 of 255 apart, and the two pictures' mean light:

| view (his picture) | apart | mean, site / his |
| --- | --- | --- |
| lobby (03) | 7.93 % | 36.27 / 36.18 |
| nave (04) | 10.91 % | 40.86 / 40.80 |
| alcove SRC (05) | 11.97 % | 38.46 / 39.78 |
| alcove Empowerreg (06) | 9.78 % | 37.89 / 40.01 |
| alcove Pendar (07) | 10.89 % | 40.12 / 40.01 |
| alcove Bose (08) | 11.81 % | 45.13 / 45.70 |
| alcove RTX (09) | 16.07 % | 53.85 / 56.11 |
| alcove AWS (10) | 13.65 % | 42.48 / 43.51 |
| crossing (11) | 17.02 % | 38.61 / 42.56 |
| rotunda (12) | 12.55 % | 71.74 / 73.55 |
| instrument room (13) | 10.43 % | 33.73 / 34.03 |
| screen room (14) | 15.61 % | 21.76 / 21.62 |

The hangar (02) is a different room by design (a bay a ship's true size) and the exterior (15, 16) wraps it, so neither is counted. What differs most: the moving models and canvases are at another moment of their clock; the radar, headphones and turbine are the hall's Meshy set, not his; the crossing's lectern says the site's three questions; the screen room's screen is the dock's own page (empty when the station stands alone).

## In the dock at Low, 3840 by 2160

`node scripts/home-stations-shots.mjs --tag after --station experience --quality low --views "" --third --at "bay:0,12,3.1416;lobby:0,-5.2,-1.5708;nave:0,-11.5,0;alcove0:2.6,-15.6,-1.5708;crossing:2.6,-35.6,0.94;rotunda:-19.3,-38.4,1.5708;instruments:18.7,-38.4,-1.5708;screen:0,-45.4,0"` (a dock yaw of 0 faces into the station; π out to the mouth). Whoever walks is in each picture for scale.

| view | calls | triangles | picture |
| --- | --- | --- | --- |
| bay, the freighter on pad 01 | 190 | 520,151 | [bay](2026-12-17-experience-bay-low.jpg) |
| lobby, the directory | 435 | 521,639 | [lobby](2026-12-17-experience-lobby-low.jpg) |
| nave, to the screen | 845 | 698,803 | [nave](2026-12-17-experience-nave-low.jpg) |
| the first alcove (SRC) | 695 | 781,287 | [alcove](2026-12-17-experience-alcove0-low.jpg) |
| the crossing, the lectern | 441 | 529,107 | [crossing](2026-12-17-experience-crossing-low.jpg) |
| the rotunda | 244 | 404,761 | [rotunda](2026-12-17-experience-rotunda-low.jpg) |
| the instrument room | 415 | 604,103 | [instruments](2026-12-17-experience-instruments-low.jpg) |
| the screen room, the page on it | 209 | 400,845 | [screen](2026-12-17-experience-screen-low.jpg) |

Seen in them: the 35 m freighter on pad 01 inside the 72 by 104 m bay, the pylons and the person at a person's size; the museum-goers in his rooms, the docent in the nave, the board of things to do in the lobby; every alcove's model, case and plaque; his rig lighting the alcoves you stand between.

## Before and after, the same cameras

The same eight dock cameras on today's `main` (the hall on the spine, before) with the same command and `--tag before`. Before, the camera 12 m into the bay stands inside the ship's hull: the old bay's lift is 18 m across and a 35 m freighter overhangs it; after, the same camera sees the freighter on pad 01 with 54 m of floor between.

| view | before (calls, triangles) | after (calls, triangles) |
| --- | --- | --- |
| bay | [64, 449,983](2026-12-17-experience-bay-low-before.jpg) | [190, 520,151](2026-12-17-experience-bay-low.jpg) |
| lobby | [56, 36,357](2026-12-17-experience-lobby-low-before.jpg) | [435, 521,639](2026-12-17-experience-lobby-low.jpg) |
| nave | [136, 378,511](2026-12-17-experience-nave-low-before.jpg) | [845, 698,803](2026-12-17-experience-nave-low.jpg) |
| alcove0 | [127, 355,309](2026-12-17-experience-alcove0-low-before.jpg) | [695, 781,287](2026-12-17-experience-alcove0-low.jpg) |
| crossing | [105, 295,909](2026-12-17-experience-crossing-low-before.jpg) | [441, 529,107](2026-12-17-experience-crossing-low.jpg) |
| rotunda | [67, 76,009](2026-12-17-experience-rotunda-low-before.jpg) | [244, 404,761](2026-12-17-experience-rotunda-low.jpg) |
| instruments | [65, 152,807](2026-12-17-experience-instruments-low-before.jpg) | [415, 604,103](2026-12-17-experience-instruments-low.jpg) |
| screen | [49, 24,235](2026-12-17-experience-screen-low-before.jpg) | [209, 400,845](2026-12-17-experience-screen-low.jpg) |
