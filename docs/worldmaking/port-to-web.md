# Port to web

Part of [making a world](README.md). Held by `tat-scene`, who writes it as the work is done.

What this page will hold: for each part, what the browser loads, in which format and size, and how it steps down to Low; written on paper until step 4 opens.

Its sections, as each is learnt:

- **What goes in**, and where it comes from.
- **The tool**: the command, and the settings that matter.
- **What comes out**, where it is published and in what format.
- **How it is checked**, against what.
- **How long it took**, on which machine.
- **What failed, and why**, with a before and after.

Nothing here yet: the work started on 17 December 2026.

## The planet (tat-planet, 17 December 2026)

- **What goes in**: the published planet map, `planet/map/<version>/tiles/` in the shared folder (`current.json` names the version; v002 on 17 December). Each tile is 256 x 256 samples of one cube face: `.h.bin` heights as raw uint16 (h = −1000 m + v × 0.1 m), `.m.png` and `.w.png` masks. Levels 0 to 4 (256 to 4,096 samples a face, 32 km to 2 km) cover the planet; levels 5 to 8 (down to 125 m) only the 321 km round the region. Map level L is the engine's lattice level L + 3.
- **The tool**: `src/astra/planet/mapworld.js` turns the tiles into an engine world (`{ R, heightFn, hmin, hmax }`, as `lattice.js` asks). `mapTiles(fetchBytes)` fetches and keeps tiles. A tile not yet loaded sends the read to the next coarser level, so the planet is whole as soon as level 0 is in. Tested by `mapworld.test.js`.
- **Load size**, measured on v002, every format as published, before any compression by the host:

  | levels | what it is for | files | MB |
  | --- | --- | --- | --- |
  | 0 | the whole planet, 32 km | 18 | 1.4 |
  | 0 and 1 | from orbit, 16 km | 90 | 6.4 |
  | 2 | a low orbit, 8 km | 288 | 17.3 |
  | 3 and 4 | 4 and 2 km, all faces | 5,760 | 285 |
  | 5 to 8 | round the region, 1 km to 125 m | 456 | 34.5 |

  The orbit view needs levels 0 and 1, 6.4 MB. A flight down to the region adds about 14 tiles (1.8 MB of heights) on the way, and level 8 near the ground. All 2,198 tiles, 360 MB, are never loaded at once.
- **Frame time**: not measured yet. The site does not yet draw the engine's chunks, so there is no frame to time. What is measured, in Node on the desktop: building one chunk (33 x 33 points) from the real tiles takes 1.2 to 2.0 ms. That is the worker's cost, not the frame's.
- **Still to do**: draw the chunks in the site, then time a frame at Ultra and on Low on the 5090. Put the tiles somewhere the site can fetch them (R2). Decide whether levels 3 and 4 go out everywhere or only along a flight's path.