# Evidence: the Terminal station’s core, part two (lane H6)

What was looked at and measured for the Terminal’s part two ([its section of the map](../../../architecture/universe-home-stations.md#the-terminal-the-core); part one’s numbers are [here](../home-terminal/README.md)), 2026-12-13, in this container’s Chromium, which draws in software GL (SwiftShader, 1280 × 800). The counts are the whole frame’s, every pass; the frame times beside them are software GL’s and say nothing of a real chip’s. **Frame times on a real chip, and the shell and the breakers by touch on a supported tablet, are owed.**

## The commands

```
node scripts/home-inside-check.mjs --station terminal --quality <low|mid|high> --at "-21,-20,1.5708;-29.5,-20,1.5708;20,-26,-1.5708;20,-14,-1.5708;22,-20,-1.5708"
node scripts/home-do-check.mjs --station terminal --quality mid --type logs --at "-21,-20,1.5708;-29.5,-20,1.5708"
```

`report-low.json`, `report-mid.json` and `report-high.json` are the walks’ rows, a frame a row; `do-mid.json` is the things to do’s. No page error at any level. The views: the core chamber from its door, the platform, the den and the plant from their doors, the plant from inside its door.

## The frame, against half its quality level’s row

| level | half the row (calls, triangles) | the most any frame drew | where | software GL frame |
| --- | --- | --- | --- | --- |
| low | 175, 400,000 | 65 calls, 394,803 triangles | the den from its door (calls), the plant from its door, the hall and the chamber behind (triangles) | 370 to 819 ms |
| mid | 250, 750,000 | 82 calls, 726,357 triangles | the plant from its door, the hall and the chamber behind | 141 to 318 ms |
| high | 350, 1,500,000 | 95 calls, 709,342 triangles | the platform (calls), the den from its door (triangles) | 34 to 290 ms |

The things to do at mid: 67 calls and 539,236 triangles at the most (a breaker, the hall behind it), the shell’s sheet 66 calls; all three rows done, the prize paid once (240 credits, four prizes), the save kept.

Low’s first walk drew 429,040 triangles from the plant’s door, over its half: the six Meshy chillers’ light cut (6,108 triangles each; the simplifier goes no lower on that mesh) and the power droid (11,914) were the most of what part two added there. That view looks through the hall into the core chamber, so Soundwave (15,158 on low), the housing (4,200) and the Ugnaught (16,592) were in it too. Low now keeps the kit’s tanks and the core’s collars and leaves the heavy regulars out of its share of the cast (the core rows and every second of the rest); low’s and mid’s rows above are the walks after; high’s is from just before (the cast’s order and the gauge bars since changed, a few thousand triangles either way, well inside its half).

## The core, down and up

`do-mid`’s two views before anything is done and after everything is (`terminal-view-1-before.jpg` and `-after`, the same for `view-2`, remade by the command above): before, the column dim and slow, no pulse, the halo red, red strips down the middle aisle, along the cross aisle to the core and round the well’s lip and the deck; after, the column bright, the pulse falling, the strips green.

A probe of the live scene (the materials by name through `window.__universeDebug.scene`) read the column’s and the rings’ colour at 0.16 and the strips’ red while the core was down, and set to black the column went black: the colour reaches the node renderer’s shader. What still glowed green round a core that was down was the chamber’s own lamp rows (a 140 cd green point, a cone in green haze): they are 40 cd and a pale haze now, and the core glows at 0.08 down.

## Fixed by looking

- **Red strips no one could see.** They ran round the walls at 4.6 m and round the chamber at 6.2 m, behind the kit’s wall units and the pipe columns. They are on the floor.
- **Gauges in the air.** The glowing gauge bars of part one’s tanks stood in front of the Meshy chillers, which have gauges of their own; they are gone, and the chillers’ lines of light to the aisle stay.
- **Breaker C over the racks.** It is at the end of a cross aisle, as A and B now are: nothing stands between a breaker and the camera over your shoulder (`terminal-breaker-c-at.jpg`).

## Meshy

Balance 8,026 before (19:55 UTC), 7,444 after (20:06 UTC; the other stations draw on the same account): this lane made three images (6 credits each) and three models (30 each), 108 credits of its 900. A first call from Node went out with the environment’s old key, not through the proxy, and was refused (402) with nothing charged; Node’s fetch takes the proxy with `NODE_USE_ENV_PROXY=1`.

| piece | triangles (hq, mid, lo) | bytes (hq, mid, lo) |
| --- | --- | --- |
| housing | 7,000, 7,000, 4,200 | 850,812, 279,724, 128,564 |
| desk | 8,000, 8,000, 4,800 | 915,260, 330,040, 151,212 |
| chiller | 6,895, 6,895, 6,108 | 967,872, 426,004, 243,228 |

A visit to the Terminal at mid fetches about 1.04 MB more for them, and 224 KB for Soundwave: less than a visit to Contact adds, so `/universe`’s `WORLD_MB` is unchanged.

## The rain of code, and the shell as a CRT (2026-12-13, later)

The owner asked for the Terminal to look like a finished Matrix terminal. Our own code throughout; another student’s Matrix site was looked at for the level of finish (dense rain with depth, a white-hot head, a CRT in its bezel), and nothing was taken from it.

```
node scripts/home-do-check.mjs --station terminal --quality high --type logs --out lab/home-do-high --at "-29.5,-20,1.5708;-36,-27,0.785;-21,-20,1.5708"
node scripts/home-inside-check.mjs --station terminal --quality low --out lab/home-rain-low --at "-21,-20,1.5708;-29.5,-20,1.5708;20,-26,-1.5708;20,-14,-1.5708;22,-20,-1.5708"
```

`rain-do-high.json` and `rain-low.json` are their rows. High, the core down and up and the shell: at most 99 calls (the chamber from its door, the core up) and 543,107 triangles (half the row 350, 1,500,000); every row done, the prize once. Low: at most 66 calls and 394,805 triangles (175, 400,000): the rain is a few planes and adds next to nothing in triangles, but its fragments cost in software GL, where low’s slowest frame went from 819 to 1,047 ms. A real chip’s frame time with the rain is owed.

Fixed by looking: the curtain at half its brightness was lost behind the chamber’s pipe frames; the core’s halo and sheath, up, washed the column’s glyphs into one block (both turned down); a printed line that wrapped started at the screen’s edge, not under its text; Rick, in the den, stood in a T-pose (a Quill archivist stands there now). Soundwave, looked at for the same, stands upright.
