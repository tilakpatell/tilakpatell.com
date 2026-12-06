# Cybertron’s world: what it costs

The performance lane of the Cybertron pass, 2026-12-06 ([the audit](../../../research/2026-12-06-cybertron-audit.md)): what `/cybertron`’s world costs in each of its four areas at each tier, what leaked across a bridge, what was made in the middle of a frame, and what the first pull request changed. The models’ own cost (their maps, their draws, what a tablet downloads) is the second pull request’s, and is added below when it lands.

## How it was measured

```
node scripts/cybertron-cost.mjs                              # every area at low, mid and high, 1440 × 900
node scripts/cybertron-cost.mjs --tiers high --bridges 10    # and ten crossings of Iacon ⇄ Kaon
node scripts/cybertron-cost.mjs --tablet --areas iacon       # 820 × 1180, touch, an iPad’s user agent, mid
node scripts/cybertron-cost.mjs --tiers high --shots <dir>   # a picture of each area, for a before and an after
```

It drives the world through its dev hook (`window.__CY__`) and reads `api.current.cost()`, which is `game/held.js`’s count of the scene: the whole frame’s calls and triangles (the post’s passes included), `renderer.info`’s programs, textures and geometries, and every picture on a material in the scene as megabytes on the chip (width × height × 4, and a third more for its mips). An area is counted once its scene holds still and the frame guard has nothing left to ready. A phone is never shown the world (`lib/handheld` sends it to the classic page), so the smallest screen measured is a tablet.

Headless Chromium on SwiftShader, 2026-12-06: the counts and the bytes are the same anywhere, the seconds compare a before with an after on a warm dev server and are not a real chip’s.

- `before.json`: `main` at `d6331ad3` with the count only. Its shaders made mid-frame and its change are from a second read at High with the guard’s own counter (`window.__tpGuardSlips`): the console names the first forty and stops, so the first read’s were too few.
- `after.json`: the branch with `main` at `be3cfd19` merged in.
- `before-tablet.json`, `after-tablet.json`: the tablet, Iacon.

## What an area costs, before → after

| tier | area | calls | triangles | pictures | MB on the chip | programs | textures | geometries | made mid-frame after the crossing |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| low | iacon | 72 | 151656 | 155 | 185.5 | 101 → 77 | 137 → 215 | 83 → 115 |  |
| low | kaon | 79 | 148652 | 81 | 79.8 | 91 → 73 | 249 → 143 | 110 → 77 | 0 |
| low | base | 79 | 69115 | 39 | 63.7 | 82 → 75 | 329 → 110 | 148 → 118 | 0 |
| low | jasper | 272 | 71392 | 19 | 53.7 | 88 → 95 | 474 → 180 | 379 → 287 | 0 |
| mid | iacon | 76 | 152644 | 155 | 473.5 | 101 → 77 | 137 → 215 | 83 → 115 |  |
| mid | kaon | 81 | 148748 | 81 | 209.8 | 91 → 84 | 249 → 143 | 110 → 77 | 0 |
| mid | base | 79 | 69115 | 39 | 113.7 | 82 → 86 | 329 → 110 | 148 → 118 | 0 |
| mid | jasper | 272 | 71392 | 19 | 53.7 | 90 → 106 | 474 → 181 | 379 → 287 | 0 |
| high | iacon | 76 | 152644 | 155 | 473.5 | 100 → 85 | 137 → 219 | 85 → 116 |  |
| high | kaon | 81 | 148748 | 81 | 209.8 | 91 → 92 | 249 → 147 | 110 → 78 | 5 → 0 |
| high | base | 79 | 69115 | 39 | 113.7 | 82 → 86 | 329 → 110 | 148 → 118 | 4 → 0 |
| high | jasper | 272 | 71392 | 19 | 53.7 | 90 → 108 | 474 → 181 | 379 → 287 | 2 → 0 |

Calls, triangles, pictures and megabytes did not move: this pull request changes when things reach the chip and when they leave it, not what is drawn. An arrow in the last three columns is the same scene with less (or more) of it on the chip:

- **Textures and geometries.** A model is parsed once and kept (`lib/three/gltf`’s cache), and what it held on the chip was never given back, so each area added to the last: 137 textures in Iacon, 474 by Jasper, and Iacon’s 473.5 MB of pictures still held in Team Prime’s base. Now each area holds its own (`game/held.js`). Iacon’s own count is higher (137 → 219, 85 → 116) because all of it is sent before it is shown, what is hidden included (the truck, the change’s parts, the shots and blasts), where it used to arrive as each thing was first drawn.
- **Programs.** 100 → 85 in Iacon at High: fifteen shaders had been made for the canvas and never drawn with (the scene is drawn into the post’s buffer, which is another shader). Jasper’s 90 → 108 is the shadow pass’s and the hidden things’ shaders, made in the warm-up where they used to be made the first time each was drawn.
- **Made mid-frame after a crossing.** 5, 4 and 2 at High: what stays in the scene across a bridge (whoever you play, the effects) is lit by the new area’s lights, which is another shader for each, made in the first frame drawn there. No frame is drawn now while an area is being set (it is behind the bridge’s fade), and the warm-up makes them a slice at a time.

## Ten crossings of a bridge

`renderer.info.memory.textures`, Iacon ⇄ Kaon, after the four areas had each been seen once:

| crossing | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| before | 498 | 528 | 567 | 597 | 636 | 666 | 705 | 735 | 774 | 804 | 843 |
| after | 220 | 148 | 220 | 148 | 220 | 148 | 220 | 148 | 220 | 148 | 220 |

Before, 34 or 35 more at every crossing: each skinned copy of a model has a skeleton of its own, whose bone texture nothing freed, and the sky’s environment was let go as a picture while its buffer stayed. Counted at the WebGL calls themselves (`createTexture` against `deleteTexture`), no texture made during a crossing now outlives the next two. Geometries and programs held steady before and hold steady now (116 and 78 geometries, 131 and 125 programs).

## The first frame, and the change to a vehicle

Iacon, from the address to the first frame seen and to the scene whole (nothing more arriving, nothing held back):

| tier | first frame, s | whole, s | left out of the first frame | frames of the change without its parts | shaders made in the change |
| --- | --- | --- | --- | --- | --- |
| low | 7.9 → 13.7 | 34.2 → 24.3 | 0 | 2 | 0 |
| mid | 8.5 → 15.9 | 43.4 → 30 | 37 → 0 | 2 | 0 |
| high | 8 → 18.9 | 46.1 → 32.1 | 38 → 0 | 6 → 2 | 4 → 0 |
| a tablet (mid) | 16.2 → 24.7 | 51.5 → 48.4 | 0 | 4 → 2 | 3 → 0 |

- **Left out of the first frame.** The world was shown four seconds after its models were in whether its shaders were made or not, and the frame guard drew what was ready: 38 of Iacon’s 96 materials were missing from the first frame at High and came in over the frames after. On a cold load the precompile lost its race and 15 shaders were made in one 1.6 s frame (the audit’s finding). Now the area is shown when it is ready (`game/ready.js`), with a ceiling of twelve seconds for a chip too slow to finish.
- **The cost of that.** The first frame comes later: 8 s → 18.9 s at High here, where shaders are compiled on the processor. The scene is whole sooner, 46.1 s → 32.1 s, because the warm-up sends pictures 24 MB a frame and compiles in slices where the guard readied 8 MB and 4 ms a frame behind a scene being drawn at one or two frames a second. On a real chip both are a fraction of this; it wants reading on one.
- **The change.** `chunks.js` makes a material for each part at every change and frees them after, so their shaders were made again each time: 4 in the middle of the change, and 6 frames of it drawn without the parts they were for. A change that is never shown now keeps them (`ready.js`’s `keptChange`, one triangle a part), so each change finds them made: 0 made, 2 frames (a new material still waits a frame or two for the guard to pass it).

## What did not change

The before and after pictures of each area at High were compared side by side (`--shots`): the same but for where the idle animations and the fires had got to.

## Left

- The models. Iacon holds 155 pictures, 473.5 MB at mid and High (a tablet holds the same 473.5 MB), most of it 1,024-texel maps on robots a few hundred pixels tall and on Metroplex and Trypticon a kilometre off. Jasper is 272 calls, 163 of them Predaking’s, a mesh a part. A first visit downloads 12.65 MB of models for Iacon and 22.57 MB by the fourth area. The second pull request’s.
- Read on a real chip: the first frame, the crossing’s length, the frame itself.
