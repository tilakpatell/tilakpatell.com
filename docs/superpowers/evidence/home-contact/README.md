# Evidence: Contact, the comms array (lane H5, part one)

What was looked at and measured for the Contact station’s inside ([its section of the map](../../../architecture/universe-home.md), [the decision](../../../decisions/2026-12-13-the-comms-array-has-one-great-window.md)), 2026-12-13, by `scripts/home-inside-check.mjs` on its own dev server in this container’s Chromium drawing in software (SwiftShader, 1280 × 800). A frame’s count here is the whole frame, every pass. Software says nothing of a real chip’s frame time: that is owed, on the owner’s laptop and a supported tablet.

## The frame, against half its quality level’s row

`node scripts/home-inside-check.mjs --station contact --quality <level> --at "2,-16,-1.5708;14,-16,-1.5708;4,-16,1.5708;0,-10,0;-26,-8,0;-25.5,-27.5,-1.5708;13,-4,-1.5708;-11.5,-6.3,1.5708;-14,-27,0;12,-28,-1.2"` (every room from both ends, then the ten views; on low, three of the views). No frame was over and no page error was raised.

| level | frames | the busiest frame (embassy row, from its south end) | half the row (`src/lib/budgets.js`) | every other room, at most |
| --- | --- | --- | --- | --- |
| low | 4 | 126 calls, 259,252 triangles | 175 calls, 400,000 triangles | 73 calls, 65,150 triangles (the post room; of the three views shot) |
| mid | 26 | 131 calls, 328,886 triangles | 250 calls, 750,000 triangles | 78 calls, 88,573 triangles (the post room) |
| high | 26 | 133 calls, 328,888 triangles | 350 calls, 1,500,000 triangles | 80 calls, 88,575 triangles (the post room) |

Before, at mid, the comms room drew 48 calls and 32,186 triangles; the control room now draws 48 to 59 calls and 54,609 to 72,684 triangles, by where you look.

## The size, and the walk

- The hall: 40 by 16 m (640 m², 2.5 times the old 16 by 16), 10 m tall (it was 7). The wings: embassy row 12 by 40, the post room 24 by 8, the envoys’ lounge 14 by 8, the listening post and the observation deck 12 by 12 each: 1,072 m² more. The station’s floor to walk, the bay aside, went from 544 m² to 2,000.
- The walk from the ship to the screen is the spine’s and the hall is as deep as it was (16 m), with nothing standing within 2.5 m of its middle (`home/contact.test.js`): no longer than before.

## What a visit downloads

3,870,956 bytes more at mid than the comms room’s three pieces: six more of the stations’ own pieces (the shelf, the cabinet, the bench, the case, the holotable, the old terminal: 1,734,708) and thirteen models from the repository by their URLs (the stations’ stall, ten worlds’ emblems, the probe droid, the owl: 2,136,248). Fetched as you dock at Contact, not with the map; `WORLD_MB['/universe']` went from 6 to 10 for it.

## Meshy

No credit was spent. The session could not put the owner’s key in its `.env.local`, so the balance was not read and nothing was made; `scripts/meshy-home-contact.mjs` holds the words for eight pieces and `scripts/meshy-home-contact-tasks.json` is empty. The lane’s 900 credits are untouched.

## Fixed by looking

- **A grey frame in three rooms.** The check stands you three metres (or a fifth of the room) from a room’s south wall; where no door is behind you the camera stands inside the wall’s units and the picture is their inside. It is the spine’s camera, not this station’s: left in the hand-off. The views above stand clear of it.
- **The dish’s back to the room, and its bowl blown white.** It first tracked away from the hull, 17 m off and 2.4 m up, cut by the window’s top; it now stands 20 m off and lower, its bowl turned toward the glass, a mid grey that keeps its ribs.
- **The emblems inside the counters.** They turned under the stall’s canopy, behind its posts; they stand on its roof now, set there once the stall’s height is known.
- **A pipe down the middle of every sign.** The mail tube’s drop came down in front of each booth’s sign; it now ends in a collar on the wall over the sign.
- **The tube heads as boxes.** Two flat boxes each; now round, on a plinth, banded in brass, the hatch ringed.
- **“The The Office embassy”.** A booth’s card is titled with its world’s name alone.

## Part two, the night watch (2026-12-13)

The same command and views, the station lit by its own lamps and grades (`home/contact.js`’s `lights` and `grade`, on `places/homeLights.js`). No frame over, no page error.

| level | frames | the most in any frame | half the row |
| --- | --- | --- | --- |
| low | 4 | 132 calls (view-2), 264,010 triangles (view-2) | 175 calls, 400,000 triangles |
| mid | 26 | 137 calls (row-south), 333,644 triangles (row-north) | 250 calls, 750,000 triangles |
| high | 26 | 147 calls (row-south), 337,561 triangles (row-north) | 350 calls, 1,500,000 triangles |

Fixed by looking: the first grades left your lead and the row’s far booths black at mid (the pool gives three spots there); the base’s key, fill and ambient, the row’s key and the listening post’s ambient were lifted. Pictures 12 to 17 are the lit station: the consoles in the sun’s shafts, the dish (high), embassy row (high), the post room (high), the listening post, the observation deck (high).

## Six CC0 pieces (2026-12-13)

`scripts/home-contact-models.mjs` fetched six Poly Haven models (CC0) and made three cuts each (3.9 MB the lot, 1.38 MB of it at mid). Shot at mid from six views in the post room, the listening post and the deck: at most 73 calls and 96,928 triangles (the post room), half the row 250 and 750,000; no page error. Picture 18 is the listening post’s desk (mid), its radio, lamp and postcards; 19 the post room at high, a parcel under each drone. The binoculars on the deck’s rail are 25 cm long and read as a small dark shape from a few metres: true to size, not a showpiece. Seen again while looking: in the listening post and the lounge (5 m roofs) the camera stands above the roof or through a wall from some places, which is the spine’s camera (the hand-off has it).

## The pictures

`0-before-the-comms-room.jpg` is the hall before. Then, at mid unless named: the aisle to the screen, the consoles and the glass, the great dish (high), the array on its dais, embassy row, a booth, the post room, the lounge (high), the listening post, the observation deck, and embassy row on low.
