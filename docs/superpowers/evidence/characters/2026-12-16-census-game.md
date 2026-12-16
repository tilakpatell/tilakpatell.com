# The characters census, 16 December 2026: the 2017 game's bodies

The 77 game bodies the cast table (`src/lib/cast/bodies.js`) loads from the asset bucket, each drawn with the humanoid pack, its stance pack and its own (an own-rig figure with its own pack). Maps are the game's set by slot (the `crew` cut at 1,024 px, `.ultra` at 2,048); every one has fingers but the droids and beasts.

| # | file | tris | maps | joints | m at idle | faults |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **luke** `galaxy/bf2017/crew/luke.glb` | 44536 | color, mr, normal, ao | 254 | 1.56 | walk does not loop (5.9° at RightLeg) |
| 2 | **han** `galaxy/bf2017/crew/han.glb` | 51832 | color, mr, normal, ao | 248 | 1.8 | none by the measures |
| 3 | **chewie** `galaxy/bf2017/crew/chewie.glb` | 61764 | color, mr, normal, ao | 249 | 2.21 | none by the measures |
| 4 | **vader** `galaxy/bf2017/crew/vader.glb` | 32958 | color, mr, normal, ao | 250 | 2.01 | none by the measures |
| 5 | **officer** `galaxy/bf2017/crew/officer.glb` | 36576 | color, mr, normal, ao | 248 | 1.74 | none by the measures |
| 6 | `galaxy/bf2017/crew/astromech.glb` | 12157 | color, mr, normal | 25 (no fingers) | 0.98 | walk does not loop (15.1° at Head); run does not loop (15.1° at Head) |
| 7 | `galaxy/bf2017/crew/droid.glb` | 11870 | color, mr, normal | 25 (no fingers) | 1.05 | walk does not loop (15.1° at Head); run does not loop (15.1° at Head) |
| 8 | `galaxy/bf2017/crew/r5.glb` | 13060 | color, mr, normal | 25 (no fingers) | 1.17 | walk does not loop (15.1° at Head); run does not loop (15.1° at Head) |
| 9 | `galaxy/bf2017/crew/dooku.glb` | 52761 | color, mr, normal, ao | 248 | 1.92 | run does not loop (16° at Wep2_Root) |
| 10 | `galaxy/bf2017/crew/lukehoth.glb` | 37274 | color, mr, normal, ao | 260 | 1.55 | walk does not loop (5.9° at RightLeg) |
| 11 | `galaxy/bf2017/crew/lukefarmboy.glb` | 41162 | color, mr, normal, ao | 250 | 1.57 | walk does not loop (5.9° at RightLeg) |
| 12 | `galaxy/bf2017/crew/lukeyavin.glb` | 37153 | color, mr, normal, ao | 248 | 1.57 | walk does not loop (5.9° at RightLeg) |
| 13 | `galaxy/bf2017/crew/dooku2.glb` | 41181 | color, mr, normal, ao | 250 | 1.92 | run does not loop (16° at Wep2_Root) |
| 14 | `galaxy/bf2017/crew/dooku3.glb` | 39176 | color, mr, normal, ao | 248 | 1.92 | run does not loop (16° at Wep2_Root) |
| 15 | `galaxy/bf2017/crew/superdroid.glb` | 33620 | color, mr, normal | 96 | 1.9 | idle does not loop (178.3° at RightHand) |
| 16 | `galaxy/bf2017/crew/profogg.glb` | 598 | color, normal | 26 (no fingers) | 0.26 | walk does not loop (25.9° at Tail02) |
| 17 | `galaxy/bf2017/crew/pillioshrimp.glb` | 24356 | color, mr, normal, ao | 66 (no fingers) | 0.72 | walk does not loop (25.1° at Wiggler_L0_3_jnt) |
| 18 | `galaxy/bf2017/crew/leia.glb` | 58643 | color, mr, normal, ao | 248 | 1.46 | none by the measures |
| 19 | `galaxy/bf2017/crew/bobafett.glb` | 45573 | color, mr, normal, ao | 263 | 1.83 | none by the measures |
| 20 | `galaxy/bf2017/crew/obiwan.glb` | 61698 | color, mr, normal, ao | 248 | 1.77 | none by the measures |
| 21 | `galaxy/bf2017/crew/lando.glb` | 46395 | color, mr, normal, ao | 250 | 1.73 | none by the measures |
| 22 | `galaxy/bf2017/crew/maul.glb` | 43374 | color, mr, normal, ao | 252 | 1.63 | none by the measures |
| 23 | `galaxy/bf2017/crew/palpatine.glb` | 31807 | color, mr, normal, ao | 248 | 1.7 | none by the measures |
| 24 | `galaxy/bf2017/crew/anakin.glb` | 60864 | color, mr, normal, ao | 248 | 1.82 | none by the measures |
| 25 | `galaxy/bf2017/crew/bossk.glb` | 37064 | color, normal, mr, ao | 253 | 1.85 | none by the measures |
| 26 | `galaxy/bf2017/crew/obiwan2.glb` | 66580 | color, mr, normal, ao | 248 | 1.81 | none by the measures |
| 27 | `galaxy/bf2017/crew/obiwan3.glb` | 84709 | color, mr, normal, ao | 248 | 1.77 | none by the measures |
| 28 | `galaxy/bf2017/crew/anakin2.glb` | 60319 | color, mr, normal, ao | 248 | 1.82 | none by the measures |
| 29 | `galaxy/bf2017/crew/anakin3.glb` | 59182 | color, mr, normal, ao | 248 | 1.82 | none by the measures |
| 30 | `galaxy/bf2017/crew/maullegs.glb` | 53896 | color, mr, normal, ao | 268 | 1.69 | none by the measures |
| 31 | `galaxy/bf2017/crew/hanendor.glb` | 51485 | color, mr, normal, ao | 248 | 1.8 | none by the measures |
| 32 | `galaxy/bf2017/crew/hanhoth.glb` | 52524 | color, normal, mr, ao | 254 | 1.77 | none by the measures |
| 33 | `galaxy/bf2017/crew/hanrotj.glb` | 49368 | color, mr, normal, ao | 248 | 1.8 | none by the measures |
| 34 | `galaxy/bf2017/crew/hanyavin.glb` | 51162 | color, mr, normal, ao | 248 | 1.8 | none by the measures |
| 35 | `galaxy/bf2017/crew/hanyoung.glb` | 59988 | color, mr, normal, ao | 248 | 1.8 | none by the measures |
| 36 | `galaxy/bf2017/crew/hanyoung2.glb` | 68792 | color, mr, normal, ao | 260 | 1.8 | none by the measures |
| 37 | `galaxy/bf2017/crew/leiaboushh.glb` | 33612 | color, mr, normal, ao | 259 | 1.46 | none by the measures |
| 38 | `galaxy/bf2017/crew/leiaendor.glb` | 51363 | color, mr, normal, ao | 254 | 1.46 | none by the measures |
| 39 | `galaxy/bf2017/crew/leiagoldvest.glb` | 45629 | color, mr, normal, ao | 248 | 1.46 | none by the measures |
| 40 | `galaxy/bf2017/crew/leiaprincess.glb` | 54211 | color, mr, normal, ao | 248 | 1.46 | none by the measures |
| 41 | `galaxy/bf2017/crew/landorotj.glb` | 45392 | color, mr, normal, ao | 248 | 1.73 | none by the measures |
| 42 | `galaxy/bf2017/crew/landoskiff.glb` | 30449 | color, mr, normal, ao | 249 | 1.73 | none by the measures |
| 43 | `galaxy/bf2017/crew/landoyoung.glb` | 56804 | color, mr, normal, ao | 254 | 1.73 | none by the measures |
| 44 | `galaxy/bf2017/crew/landoyoung2.glb` | 55082 | color, mr, normal, ao | 250 | 1.73 | none by the measures |
| 45 | `galaxy/bf2017/crew/chewiegoggles.glb` | 68711 | color, mr, normal, ao | 249 | 2.22 | none by the measures |
| 46 | `galaxy/bf2017/crew/c3po.glb` | 109841 | color, mr, normal, ao | 248 | 1.66 | none by the measures |
| 47 | `galaxy/bf2017/crew/clone.glb` | 41544 | color, mr, normal, ao | 249 | 1.78 | none by the measures |
| 48 | `galaxy/bf2017/crew/clonephase1.glb` | 39782 | color, mr, normal, ao | 253 | 1.79 | none by the measures |
| 49 | `galaxy/bf2017/crew/deathtrooper.glb` | 66575 | color, mr, normal, ao | 248 | 1.83 | none by the measures |
| 50 | `galaxy/bf2017/crew/hothtrooper.glb` | 53846 | color, mr, normal, ao | 248 | 1.71 | none by the measures |
| 51 | `galaxy/bf2017/crew/rebel.glb` | 41975 | color, mr, normal, ao | 250 | 1.73 | none by the measures |
| 52 | `galaxy/bf2017/crew/rebelpilot.glb` | 40459 | color, mr, normal, ao | 248 | 1.73 | none by the measures |
| 53 | `galaxy/bf2017/crew/rebeltech.glb` | 29238 | color, mr, normal, ao | 248 | 1.7 | none by the measures |
| 54 | `galaxy/bf2017/crew/sandtrooper.glb` | 39171 | color, mr, normal, ao | 248 | 1.78 | none by the measures |
| 55 | `galaxy/bf2017/crew/scouttrooper.glb` | 32694 | color, mr, normal, ao | 248 | 1.79 | none by the measures |
| 56 | `galaxy/bf2017/crew/shoretrooper.glb` | 47948 | color, mr, normal, ao | 248 | 1.77 | none by the measures |
| 57 | `galaxy/bf2017/crew/snowtrooper.glb` | 32876 | color, mr, normal, ao | 249 | 1.78 | none by the measures |
| 58 | `galaxy/bf2017/crew/stormtrooper.glb` | 36425 | color, mr, normal, ao | 248 | 1.78 | none by the measures |
| 59 | `galaxy/bf2017/crew/wookiee.glb` | 55196 | color, mr, normal, ao | 249 | 2.22 | none by the measures |
| 60 | `galaxy/bf2017/crew/civcity1.glb` | 42290 | color, mr, normal, ao | 248 | 1.69 | none by the measures |
| 61 | `galaxy/bf2017/crew/civcity3.glb` | 40178 | color, mr, normal, ao | 248 | 1.73 | none by the measures |
| 62 | `galaxy/bf2017/crew/ewok.glb` | 36728 | color, mr, normal, ao | 229 | 0.95 | none by the measures |
| 63 | `galaxy/bf2017/crew/probe.glb` | 21747 | color, mr, normal | 18 (no fingers) | 1.62 | none by the measures |
| 64 | `galaxy/bf2017/crew/tauntaun.glb` | 61907 | color, normal | 114 | 2.47 | none by the measures |
| 65 | `galaxy/bf2017/crew/birdtheed.glb` | 764 | color, mr, normal | 22 (no fingers) | 0.32 | none by the measures |
| 66 | `galaxy/bf2017/crew/chicken.glb` | 404 | color, mr, normal | 29 (no fingers) | 0.34 | none by the measures |
| 67 | `galaxy/bf2017/crew/scurrier.glb` | 832 | color, mr, normal | 26 (no fingers) | 0.4 | none by the measures |
| 68 | `galaxy/bf2017/crew/tach.glb` | 1596 | color, mr, normal | 42 | 0.86 | none by the measures |
| 69 | `galaxy/bf2017/crew/pelikki.glb` | 424 | color, mr, normal | 15 (no fingers) | 0.92 | none by the measures |
| 70 | `galaxy/bf2017/crew/runyip.glb` | 21204 | color, normal, mr | 50 (no fingers) | 2.15 | none by the measures |
| 71 | `galaxy/bf2017/crew/sneep.glb` | 1656 | color, mr, normal | 26 | 0.39 | none by the measures |
| 72 | `galaxy/bf2017/crew/stintarils.glb` | 1492 | color, mr, normal | 36 (no fingers) | 1.07 | none by the measures |
| 73 | `galaxy/bf2017/crew/felbird.glb` | 4322 | color, normal | 35 (no fingers) | 0.81 | none by the measures |
| 74 | `galaxy/bf2017/crew/felripper.glb` | 4090 | color, mr, normal | 35 (no fingers) | 0.58 | none by the measures |
| 75 | `galaxy/bf2017/crew/gamorreanguard.glb` | 54768 | color, normal, mr, ao | 104 | 1.26 | none by the measures |
| 76 | `galaxy/bf2017/crew/treadwell.glb` | 11597 | color, mr, normal | 34 (no fingers) | 1.78 | none by the measures |
| 77 | `galaxy/bf2017/crew/gonk.glb` | 14240 | color, mr, normal | 15 (no fingers) | 1.74 | none by the measures |
