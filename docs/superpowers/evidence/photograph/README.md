# The photograph of the view: key I

2026-12-14, `claude/photoreal-photograph`. Astra saves the current view at 3840 × 2160 on key I (`astra:src/main.js:45-58, 98-103`); the site had it only inside the embedded Explorer page (the parity audit’s pipeline 14). `src/runtime/photograph.js` brings it to the universe map and the planet flight.

There is no before picture: the key did nothing. What it saves now, each file the PNG the key wrote, saved here as a JPEG at quality 88:

| file | how it was made | what to look at |
| --- | --- | --- |
| `universe-3840.jpg` | `#/universe` at `?quality=high`, key I, a 1280 × 720 window | 3840 × 2160 from a window a third that size; the picture alone, no labels or buttons |
| `flight-3840.jpg` | `#/fly/hoth` at `?quality=high`, key I, the same window | the same over the ground; the canvas went back to its own 1600 × 900 after |

Measured in the page (`window.__tpPhoto` in development): the map’s PNG was 10.4 MB and the flight’s 3.9 MB, both 3840 × 2160; the canvas and its ratio were as before within ten seconds. Drawn on software WebGL in a cloud container, where the frame at that size took about 5 s on the map and 15 s in the flight; on a graphics chip it is one frame, and that time is owed from a real one.
