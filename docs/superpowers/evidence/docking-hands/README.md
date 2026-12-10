# A station by the keys, a controller and a finger

2026-12-10, `claude/serene-clarke-f0027p`, lane 3e of [the hand-off](../../HANDOFF-docks.md) ([the plan](../../plans/2026-12-10-docks-lane-3.md)). Lane 3d's run, [`../docking-kit/`](../docking-kit/README.md), is the same walk by the keys before it.

## The runs

`node scripts/dock-check.mjs --ship cruiser --input keys|pad|touch` at Dykry Dock (sector 0, 0, 3, the universe's own research station), the walk lane 3c's: parked at the mouth, docked, the run in, the lift, out in the bay, the lift lobby, the concourse from behind and in your own eyes, then out, and the lift up, the launch, flying again. Each leg of the walk is the hands' own input, not the dev hook: the keys W, E and P; a controller put in the page (`scripts/lib/dock-walk.mjs`'s `PAD_SCRIPT`, a standard gamepad: the left stick walks, X docks and boards, Y the view); a finger on a tablet held on its side (1180 × 820, a touch screen and a tablet's browser, at the level the device picks: low, in software), which drags the stick, taps the prompt to dock and the View button, and leaves by the menu's Leave the station from the concourse. Chromium draws in software.

| run | hands | quality | files |
| --- | --- | --- | --- |
| `--input keys` | the keys, 1280 × 800 | high (the full cut) | `report-keys.json` |
| `--input pad` | a controller, 1280 × 800 | high | `report-pad.json` |
| `--input touch` | a finger, a tablet on its side | low (the light cut), as the device picks | `report-touch.json`, `sheet.jpg` (every step) |

`hands.jpg`: the controller's prompt and line by the ship, and the touch screen's menu.

Each run also says where each leg stopped and how long it took (`legs` in its report): across the bay, with the ship in view, is two to three minutes drawn in software; every other leg half a minute. Every room of every kind is walked in Node instead (`places/insideWalk.test.js`: every room of 72 stations, three families, every size, eight seeds, walked into from the ship with the rooms library's paths and body, past the kit's solids and the ship's), as a browser in software would take hours.

## What a frame costs

The whole frame at each step, with lane 3d's run before this lane's fixes:

| step | 3d, keys, high | keys, high | controller, high | touch, the tablet, low |
| --- | ---: | ---: | ---: | ---: |
| parked at the mouth | 45 · 442,968 | 46 · 442,972 | 46 · 443,004 | 44 · 223,190 |
| running in | 45 · 442,964 | 46 · 442,972 | 46 · 443,000 | 44 · 223,188 |
| the lift going down | 27 · 197,366 | 27 · 197,366 | 27 · 197,366 | 25 · 197,364 |
| out in the bay | 38 · 402,509 | 34 · 238,065 | 34 · 238,065 | 30 · 123,414 |
| the lift lobby | 36 · 478,482 | 32 · 314,038 | 32 · 314,038 | 29 · 195,611 |
| the concourse | 29 · 253,502 | 29 · 253,502 | 29 · 253,502 | 26 · 191,867 |
| the concourse, your own eyes | 28 · 212,427 | 28 · 212,427 | 28 · 212,427 | 25 · 150,792 |
| back by the ship (keys, controller) | 38 · 443,368 | 34 · 278,924 | 34 · 278,924 | — |
| the menu (touch) | — | — | — | 26 · 191,867 |
| the lift going up | 27 · 197,366 | 27 · 197,366 | 27 · 197,366 | 25 · 197,364 |
| the launch | 40 · 445,441 | 48 · 442,994 | 48 · 443,770 | 54 · 229,090 |
| flying again | 43 · 450,333 | 47 · 443,064 | 47 · 443,140 | 59 · 234,868 |

Draw calls · triangles. Half of high's row in `src/lib/budgets.js` is 350 calls and 1,500,000 triangles; half of low's is 175 and 400,000. Inside on high the heaviest frame is now the lobby, 32 calls (a tenth of the half) and 314,038 triangles (a fifth). On the tablet at low it is the lobby too, 29 calls (a sixth of low's half) and 195,611 triangles (a half); a run there before the fix below was 33 and 360,055, nine tenths.

The fix: stepping out, Rick walked and sat in the parked cruiser at once, with Morty beside him, both outlined, 164,444 triangles in four draws in every frame that had the ship in it. Now the cruiser's crew leave their seats while their lead walks, as on a landing (the scene's `dockChanged`), and sit again as the lift goes up.

Flying again, the calls a run adds over the parked frame are the traffic passing (a saucer's crew and Birdperson in the touch run), not the station: its pictures are let go (100 textures inside on the tablet, 92 flying again).

## What the runs found, and fixed

- No controller walked on foot anywhere in the universe, a landing or a station, and none could dock. `universe/footInput.js` is the foot's input now, the keys, the touch stick and a controller in one pure function; in flight X tries a station's bay first, as E does.
- On a touch screen in a station, Fire did nothing and View did nothing. There is no Fire there now, and View is your own eyes.
- There was no way out but back at the ship, and the menu said Back to flying. Its foot has Leave the station, from anywhere inside, and its way back says Back to the station.
- With a controller in use, the prompt by the ship said G and the line on foot the keys. They name its X and its sticks now (`FootHint.jsx`).
- Rick walked and sat in the ship at once (above).
- The first run with the controller stopped short of the lobby: each leg had 90 seconds of wall clock, and the bay's in software takes near three. A leg now has three minutes, the bay's five, and the report says where each stopped.

Not measured here: a real chip's frame times inside (`scripts/perf-probe.mjs dock` is the journey, on the owner's laptop: each of its legs is half a minute, too short in software), a real tablet's hands and memory, and touch played by hand. Flying at low after the dock, the cruiser's seated crew are 164,444 of the frame's 234,868 triangles: a lighter cut of them at low is a flight lane's.
