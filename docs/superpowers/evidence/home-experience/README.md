# Evidence: Experience’s hall of roles (home insides, H2)

What was looked at and measured for the Experience station’s inside ([its section](../../../architecture/universe-home.md#experience-the-hall-of-roles), [the decision](../../../decisions/2026-12-13-the-hall-of-roles-is-a-nave-with-aisles.md)), part one, 2026-12-13, by `node scripts/home-inside-check.mjs --station experience` in this container’s Chromium drawing in software (1280 × 800). A frame’s time here says nothing of a real chip’s: frame times on the owner’s laptop and touch on a supported tablet are owed.

## The size

| | before | now |
| --- | --- | --- |
| the hall on the spine | 14 × 32 m, 7 m tall (448 m²) | 32 × 32 m, 10 m tall (1,024 m²) |
| the walk from the lobby’s door to the screen’s | 32 m, straight | 32 m, straight, nothing within 4 m of the spine |
| wings | none | the rotunda, 20 × 20 m, 14 m tall; the instrument room, 14 × 12 m, 6 m tall |
| the station’s own floor | 448 m² | 1,592 m² |
| things that move | none | six dioramas, the timeline’s helix, the armillary, the docent |

## The frame

One whole frame’s draw calls and triangles, every pass. Half the quality level’s row (`src/lib/budgets.js`) is 250 calls and 750,000 triangles on mid, 350 and 1,500,000 on high. Before, on mid, the hall drew 46 calls and 41,000 triangles.

`node scripts/home-inside-check.mjs --station experience --quality mid --rooms bay,lobby,hall,screen --at "0,-10,0;0,-33,3.14159;-6.6,-12,1.5708;6.6,-12,-1.5708;-6.6,-20,1.5708;6.6,-20,-1.5708;-6.6,-28,1.5708;6.6,-28,-1.5708;0,-36,-1.5708;18,-36,-1.5708;30,-36,1.5708;-19,-36,1.5708;-28,-36,-1.5708"`

| where you stand, and which way you look | mid: calls | mid: triangles | high: calls | high: triangles |
| --- | --- | --- | --- | --- |
| the bay, the lobby, the screen room (unchanged) | 45 to 51 | 15,000 to 64,000 | 50 | 18,000 |
| the nave from its south end, looking north | 84 | 196,720 | 86 | 196,722 |
| the nave from the crossing, looking south (the lobby and the bay beyond its doors) | 175 | 473,506 | 174 | 473,508 |
| SRC’s alcove, from its mouth | 75 | 159,941 | 77 | 159,943 |
| Empowerreg’s | 82 | 171,454 | | |
| Pendar’s (the nave’s south end behind it) | 137 | 367,362 | | |
| Bose’s | 77 | 163,458 | 78 | 163,448 |
| RTX’s | 79 | 179,270 | 81 | 179,272 |
| AWS’s | 72 | 158,021 | | |
| the crossing, looking east to the rotunda’s door | 68 | 127,072 | | |
| the rotunda, from its door | 75 | 175,454 | 74 | 171,979 |
| the rotunda, from its far side looking back into the nave | 190 | 578,560 | 191 | 578,538 |
| the instrument room, from its door | 55 | 53,770 | 57 | 53,772 |
| the instrument room, looking back | 43 | 36,621 | | |

The most on mid is 190 calls (76% of the half row) and 578,560 triangles (77% of it), with the rotunda and the whole nave in one frame. The chip held 391 textures and 711 geometries with the station in (320 and 625 before). Part two’s visitors and lamps have about 60 calls and 170,000 triangles of the half row left from the worst view on mid.

## The download

The thirteen models fetched for the hall are 1.88 MB on mid (3.44 MB on high, 1.25 MB on low; [the list](../../../assets/home-experience.md)); the station also takes the home stations’ dish, rack and cabinet (about 1 MB on mid, shared with their own stations) and the galaxy’s astromech (82 kB). They are fetched when you dock at Experience, not with the map.

## The pictures

Mid, 1280 × 800, software drawn.

| | |
| --- | --- |
| ![the nave from its south end](nave-north.jpg) the nave from its south end | ![the nave from the crossing](nave-south.jpg) the nave from the crossing, looking back |
| ![SRC](alcove-src.jpg) SRC: the radar, its documents’ pages rising into a knowledge graph | ![Empowerreg](alcove-empowerreg.jpg) Empowerreg: the desk, the dashboards, the assistant |
| ![Pendar](alcove-pendar.jpg) Pendar: the laser through its mirrors into the spectrometer, the trace live | ![Bose](alcove-bose.jpg) Bose: the logs, stopped on the one bad line |
| ![RTX](alcove-rtx.jpg) RTX: the engine, workloads rising into the cloud | ![AWS](alcove-aws.jpg) AWS: the data hall in small, capacity filling |
| ![the rotunda](rotunda.jpg) the rotunda from its door: the timeline wound up | ![the rotunda, looking back](rotunda-back.jpg) from its far side |
| ![the instrument room](instruments.jpg) the instrument room: the armillary, a ring a role | ![before](before-hall.jpg) before: the gallery, a case a role |

## What is not shown

- Frame times, and the feel of the docent stopping for you, on a real chip.
- A tablet’s touch: nothing new is pressed in part one (E at a case and at the lectern, as before), so the hands’ reach is what it was.
- `scripts/home-inside-check.mjs`’s own two views of each wing (stood 3 m from a wall, looking away from it) are grey: the walking camera is pulled in to the wall’s face, inside the kit’s wall units. The `--at` views above are used instead; the camera is the docks’ ([the hand-off](../../HANDOFF-home-insides.md), H2).
