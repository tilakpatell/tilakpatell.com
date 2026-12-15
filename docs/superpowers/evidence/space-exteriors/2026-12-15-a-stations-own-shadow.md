# A station’s own shadow

2026-12-15, `claude/stations-shadow`. `node scripts/space-exteriors-shots.mjs --views station-sun` (a new view: Tarae Yards from its sunlit side, the ship 2.8 of its sizes out toward the key light and off that line, so what the station throws on itself is in the frame) at High, and `--views station-mouth --quality low`. Before is `claude/stations-weathered` at 0effc55e; pictures beside this file.

| pair | what changed, and what did not |
| --- | --- |
| `shadow-sun-before.jpg`, `shadow-sun-after.jpg` (High) | the hab’s shadow falls on its legs, the drum under it and the top of the rock, which were lit as if nothing stood over them. At this distance the difference is modest |
| `shadow-mouth-low-before.jpg`, `shadow-mouth-low-after.jpg` (Low) | the mouth’s camera on Low, its 512 map over the ship and the station: little to see, the station mostly in its own shade from here; the ship’s own shadow is softer while the station is by it |

The cost: while a planned station is within three of its radii of the ship, the one shadow map covers both. On High it grows from 2,048 to 4,096 (64 MB of 32-bit depth where it was 16), which keeps the ship’s own texels about where they were; on Mid (1,024) and Low (512) it keeps its size and the ship’s own shadow is softer by the station’s size over the ship’s. The station’s solid slots are drawn into the shadow pass, about 60,000 triangles more a frame on High. The whole frame at the sunlit view: 66 draw calls and 1,387,046 triangles before; at the mouth view on High 73 and 1,438,424 before, 75 and 1,452,522 after; on Low 71 and 348,432 before, 73 and 320,138 after (traffic differs). Far from stations nothing changes. Software GL only.
