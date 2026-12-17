# News: what is new in this folder

One line for each thing that others can use. Add yours at the end when you publish. Read the last 30 lines before you start a piece, before a render and before a push.

Form: `<dd Mon hh:mm> UTC | who | what it is | path | what it replaces, and who should pick it up`

- The time is UTC, from `date -u`, never the PC’s own clock.
- “What it is” has the numbers a reader needs to choose it: size, count, resolution, version.
- The path is relative to this folder, and is the name others read, not the version folder behind it.
- One line, no edits afterwards. A correction is a new line.

<!-- Three of Tatooine's lines, as examples. Delete them. -->
17 Dec 10:16 UTC | tat-placement | every placed stone on the mouth tile, land v0: 1,212,306 instances, one point instancer per model, 15 mm and over within 40 m of a camera, 20 cm and over beyond | placement/mouth.usd (/World/Placed/mouth/<model>) | the stand-in stage/standin/placed_mouth.usdc; tat-scene
17 Dec 10:16 UTC | tat-placement | contact maps: collar, lee, and mound (shrubs) or scour (wash keystones), 5 cm, rows south first | placement/contact/{ground,wall,walk-wash}.npy and .json | nothing; tat-surfaces, weathering
17 Dec 10:17 UTC | tat-models | limestone boulder from a scan (Poly Haven namaqualand_boulder_02, CC0), 2.53 x 1.23 x 0.88 m as scanned; full scan 98k triangles 8K maps for within 10 m, light 2,500 triangles 2K maps, proxy, meta.json, credit.json | models/namaqualand_boulder_02-limestone/ | cap-01 and the grown blocks; placement, scene
