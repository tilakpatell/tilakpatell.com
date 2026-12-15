# The Home station on the built kit, in the dock

The owner’s Home station (his hand-over at `7cff4296`) converted onto the kit and stood in the dock, photographed by `node scripts/home-stations-shots.mjs --tag after --station home --quality high,low --views "" --third --at "bay:0,10,3.1416;lobby:0,-2,0;atrium:0,-11,0;cantina:29,-17.4,-1.5708;garden:-27,-17.4,1.5708;gallery:-17,-28.5,0.63;screen:0,-33.5,0;ship:10,45,2.70"` (headless Chromium, software GL, 1600 by 900, a Millennium Falcon landed, whoever walks seen from behind; the figure is a wooden mannequin here because the crew models are not in the repository). The station’s metres, the dock’s frame: the bay’s back wall at z 0, its mouth at z 104, the rooms behind it at negative z.

- [`2026-12-15-home-contact-sheet.jpg`](2026-12-15-home-contact-sheet.jpg): his own fourteen pictures’ seven rooms (`hangar-source/home/shots/`, left) beside the site’s after, at High (right): the way in, the lobby, the atrium and its orrery, the cantina’s bar, the garden and its bronze, the gallery’s glass, the screen room.
- [`home-ship-pad01-after.jpg`](home-ship-pad01-after.jpg): the Falcon, its true 35 m, on pad 01 (21 m), a person beside it for scale.
- [`home-bay-after.jpg`](home-bay-after.jpg), [`home-bay-low-after.jpg`](home-bay-low-after.jpg): the bay from beside the lobby’s door to the mouth, pads 02 and 03 either side of the way, the trusses carrying four bars each, High and Low the same picture.
- [`home-atrium-after.jpg`](home-atrium-after.jpg): the atrium, the orrery under the dome, the system on the floor, his panels with the site’s words (Focus, Northeastern), the regulars, the screen straight ahead.
- [`home-cantina-after.jpg`](home-cantina-after.jpg), [`home-garden-low-after.jpg`](home-garden-low-after.jpg): the cantina from its door to his bar; the garden at Low, the bronze in the pool among the four beds.

The frame, every pass (draw calls, triangles):

| view | High | Low |
| --- | --- | --- |
| bay | 616, 3,949,209 | 231, 598,647 |
| lobby | 1,221, 3,233,811 | 791, 764,001 |
| atrium | 782, 1,139,181 | 614, 675,445 |
| cantina | 693, 1,078,681 | 633, 836,943 |
| garden | 547, 1,163,659 | 476, 790,391 |
| gallery (from (−12, −29)) | 615, 1,150,625 | 533, 894,107 |
| screen (from (0, −29)) | 480, 943,047 | 273, 465,451 |
| ship (High only) | 595, 5,074,227 | |

What these say and do not: the rooms are his, lit by his rigs, every word from the site’s data; the bay and its pads are a ship’s true size. From (0, −29) the camera over the shoulder stands in the atrium, so the screen room is lit by the atrium’s rig (the last row; the sheet’s picture is from (0, −33.5), inside the room). The lobby’s count at High is the bay seen through its door. Nothing here is a real chip’s frame time.
