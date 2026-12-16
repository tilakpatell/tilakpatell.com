# Rick and Morty worlds on Astra: today's truth (2026-12-16)

Each world drawn with its named row and the Rick and Morty style OFF (the hand-made world) and ON (`?named=1`), at the same cameras: from the air (3.5 km), low (70 m) and on foot. Low quality, 800x450, software GL (`scripts/flight-ground-shots.mjs`, the clock frozen at one instant). On-foot shots are missing where the landing timed out in software GL. Every ON frame was taken before #2958, so the ship and anything standing on the ground is drawn near black in them.

| world | what is wrong when ON |
| --- | --- |
| Gazorpazorp | Best of the ten. A real dust plain in the show's amber; things were near black (fixed by #2958); no mesas, no red-brown giant. ON in #2961. |
| Bird World | Brown, rainy, murky desert. The show's green basin and mint sky are lost: the style's ground colour `#5a543c` reads as mud. Worse than OFF. |
| Earth C-137 | Green fields under a grey rain deck. Reads as an Earth; the sky should be clear blue with white cloud. Second candidate. |
| Planet Squanch | The arrival spot is open sea, grey-brown sky. The pink sky and coral land are gone. Worse than OFF. |
| The resort | The arrival spot is murky sea under a beige sky. Worse than OFF. |
| Nuptia 4 | A photoreal mountain world, blue sky, cloud. No known style, so the base's look stands. Better than OFF. |
| The Purge Planet | An orange dune desert, like Gazorpazorp. The show's grey-brown farmland and black rock fins are lost. |
| Pluto | A real nitrogen-ice plain with frost channels under a dark sky. Better than OFF; third candidate. |
| Gear World | An orange desert with no gear, plate or city: it reads as Gazorpazorp. Needs its gear ground and the monument (Meshy ask on #2900). |
| Snake Planet | Olive savanna with acacias under a grey sky. The show's light-green lawn and cyan sky are lost. |

`2026-12-16-cronenberg-street-on-astra.png`: Earth C-137's street on Astra with #2958's light (branch `claude/rm-earth-c137-on`). The owner's Smith house and car, the suburb's houses, lamps and the site's trees, seated and lit. No road yet, and the frozen hour's sky is a rain deck.
