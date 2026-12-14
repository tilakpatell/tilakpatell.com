# Evidence: the Terminal station, a mainframe (lane H6, part one)

What was looked at and measured for the Terminal’s inside ([its section of the map](../../../architecture/universe-home-stations.md#the-terminal-the-core), [the decision](../../../decisions/2026-12-13-the-terminals-core-is-drawn-in-code-and-dressed-from-the-kit.md)), 2026-12-13, by `scripts/home-inside-check.mjs` in this container’s Chromium, which draws in software (1280 × 800). The counts are the whole frame’s, every pass. **Frame times on a real chip are owed**: nothing here says how fast it runs, only how much it draws.

## The command

```
node scripts/home-inside-check.mjs --station terminal --quality <mid|high> --at "-21,-20,1.5708;-29.5,-20,1.5708;-32,-31,3.1416;20,-26,-1.5708;24,-23,0;20,-14,-1.5708;30,-14,1.5708;-11.2,-10,0;2,-20,1.5708"
node scripts/home-inside-check.mjs --station terminal --quality low --rooms hall,core --at "-21,-20,1.5708;20,-14,-1.5708"
```

`report-mid.json`, `report-high.json` and `report-low.json` are its reports, a row a frame. No page error at any level.

## The frame, against half its quality level’s row

| level | half the row (calls, triangles) | the most any frame drew | where |
| --- | --- | --- | --- |
| low | 175, 400,000 | 55 calls, 378,949 triangles | the plant from its door, the hall behind it |
| mid | 250, 750,000 | 56 calls, 529,891 triangles | the same view |
| high | 350, 1,500,000 | 68 calls, 541,240 triangles | the plant from its east wall, the hall through its door |

By room, at mid (the most of its two shots): the bay 40 calls and 63,354 triangles; the lobby 36 and 15,163; the hall 45 and 447,454; the screen room 35 and 22,812; the core chamber 49 and 294,601; the den 46 and 48,593; the plant 45 and 96,488.

Before, the same hall at mid: 38 calls and 68,674 triangles (eight racks; `0-before-the-server-room.jpg`). The hall’s triangles are its sixty racks, 6,000 each on mid (3,600 on low). After these were taken the low level lost the top third of the chamber’s pipe columns (about 78,000 triangles fewer there); its report is from before that.

## The floor

The server room was 16 by 24 m, 384 m². The hall is 36 by 24 m, 864 m² (2.25 times), and no deeper, so the way from the lobby’s door to the screen’s is the same 24 m, straight down the middle aisle. With the core chamber (28 m across, about 616 m² of which the well takes 256), the den (144 m²) and the plant (168 m²) the station’s own rooms come to about 1,790 m².

## The download

`public/models/universe/home/terminal/kit.glb` 3,048,960 bytes (mid and up), `kitlo.glb` 1,320,088 (low): fetched when you dock at the Terminal, not with the map. The first cut, with the sheets at 2,048, was 8,338,844 bytes for no difference the eye could find on pieces this small.

## Fixed by looking

- **A rack in a doorway.** The first block of racks ended 5 cm inside the plant’s doorway’s width; `terminal.test.js` now holds every block clear of every wing’s door.
- **No way round the well.** With the well 14 m a side in a chamber 24 m across, the ring’s corners were too narrow to walk once the wall’s units stood in them, and the walk test could not reach the north panel. The chamber is 28 m across, and the pipe columns stand off the diagonals.
- **The core’s words on the core.** The plaque was a hologram in front of a column of green light and could not be read; it is a solid plaque on a post.
- **A ring at head height.** The lowest ring swept through where you stand on the platform; the rings start at 3.4 m.
- **Into a hot aisle.** Nothing stopped a walk through an aisle’s glass door; each run of a hot aisle is a solid.
- **A grey screen with your back to a wall.** In the den and the plant, 12 m rooms, the walk’s camera, pulled in to a wall’s line, sat inside the kit’s units on that wall and showed their backs. `places/dockScene.js` now keeps it 1.1 m short of the wall (every station’s gain: the camera is the spine’s).

## Not done here

- Nothing from Meshy: the session could not put the key in place. Balance before and after: not read, nothing spent.
- A real chip’s frame times, and a tablet’s touch by hand.
- The light: the rooms are lit by the three lights every room indoors has; the dark, green and amber of the design is part two’s, on `places/homeLights.js`.
