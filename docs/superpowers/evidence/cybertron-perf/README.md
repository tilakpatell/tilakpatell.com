# Cybertron’s world: what it costs

The performance lane of the Cybertron pass, 2026-12-06 ([the audit](../../../research/2026-12-06-cybertron-audit.md)): what `/cybertron`’s world costs in each of its four areas at each tier, what leaked across a bridge, what was made in the middle of a frame, and what the first pull request changed. The models’ own cost (their maps, their draws, what a tablet downloads) was the second pull request’s: “The models”, below.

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

## The models

The second pull request, the same day, measured the same way against the first one’s numbers (`after.json` → `models.json`, `after-tablet.json` → `models-tablet.json`; `main` at `9ee30293`). The two calls and 96 triangles more in Iacon and Kaon are the game lane’s mission marker, which landed between the two reads.

| tier | area | calls | triangles | pictures | MB on the chip | textures | geometries | models downloaded by then, MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| low | iacon | 72 → 74 | 151656 → 151752 | 155 | 185.5 → 128.5 | 215 | 115 | 12.65 → 7.04 |
| low | kaon | 79 → 81 | 148652 → 134307 | 81 | 79.8 → 60.6 | 143 | 77 | 19.32 → 11.6 |
| low | base | 79 → 53 | 69115 → 47130 | 39 → 41 | 63.7 → 56.7 | 110 → 84 | 118 → 74 | 21.37 → 12.88 |
| low | jasper | 272 → 46 | 71392 → 53321 | 19 → 23 | 53.7 → 50.7 | 180 → 51 | 287 → 43 | 22.57 → 13.16 |
| mid | iacon | 76 → 78 | 152644 → 152740 | 155 | 473.5 → 152.5 | 215 | 115 | 12.65 → 7.04 |
| mid | kaon | 81 → 83 | 148748 → 134403 | 81 | 209.8 → 60.6 | 143 | 77 | 19.32 → 11.6 |
| mid | base | 79 → 53 | 69115 → 47130 | 39 → 41 | 113.7 → 56.7 | 110 → 84 | 118 → 74 | 21.37 → 12.88 |
| mid | jasper | 272 → 46 | 71392 → 53321 | 19 → 23 | 53.7 → 50.7 | 181 → 51 | 287 → 43 | 22.57 → 13.16 |
| high | iacon | 76 → 78 | 152644 → 152740 | 155 | 473.5 → 403.5 | 219 | 116 | 12.65 → 11.35 |
| high | kaon | 81 → 83 | 148748 → 148844 | 81 | 209.8 → 185.8 | 147 | 78 | 19.32 → 18.02 |
| high | base | 79 → 53 | 69115 → 69211 | 39 → 41 | 113.7 | 110 → 84 | 118 → 74 | 21.37 → 20.02 |
| high | jasper | 272 → 46 | 71392 → 71488 | 19 → 23 | 53.7 | 181 → 50 | 287 → 43 | 22.57 → 20.4 |
| a tablet (mid) | iacon | 75 → 77 | 152642 → 152738 | 155 | 473.5 → 152.5 | 215 | 115 | 12.65 → 7.04 |

- **A lighter cut for anything short of a graphics chip.** Every model is written twice by `scripts/sketchfab-cybertron.mjs`: the file itself, and `<kind>.lo.glb` with its maps half the size and three fifths of the triangles. `catalog.js`’s `fileFor` gives the cut to the mid and low tiers (a tablet, a laptop without a chip). Iacon on a tablet: 473.5 MB of pictures on the chip → 152.5 MB, and 12.65 MB of models to download before the first frame → 7.04 MB; all four areas, 22.57 MB → 13.16 MB. The 42 cuts are 17.1 MB on disk beside 27.0 MB of models. Why half: a robot of ten metres seen from the chase camera’s 21 m is some 46 pixels to the metre on a 1080p screen, and a 1,024-texel map across one part of him is over 300 texels to the metre.
- **Metroplex and Trypticon sized for where they stand.** Metroplex is 730 m off at the nearest and 350 pixels tall on a 1080p screen, and held ten 1,024-texel maps and 39,280 triangles; Trypticon, further still, six and 26,850. Now 512 and 256-texel maps, 16,000 and 12,000 triangles (`catalog.js`): Iacon at High 473.5 MB → 403.5 MB, Kaon 209.8 MB → 185.8 MB, and 1.3 MB less to download. Side by side at the size they are seen, they are the same.
- **A mesh a part, joined.** Predaking came as 163 meshes on one skeleton, 94 of them loose parts hung from a bone; Prime’s Soundwave as 67; Prime’s Megatron as 155 painted parts; the Vehicons 12 each. The import now gives parts with no maps one material (their colours on a palette a few texels wide) and joins them: a still model’s as before, a rigged one’s where the catalogue says `join`, its loose parts bound whole to the bone each hung from. Predaking 163 draws → 1, Soundwave 67 → 1, Megatron 155 → 3, a Vehicon 12 → 1, Optimus’s truck 9 → 1, Bumblebee 36 → 8. Jasper’s frame: 272 calls → 46. The base’s: 79 → 53. Each was drawn beside the shipped file from two sides: the same triangles, the same picture.
- **The other 36 models** came out of the import byte for byte as they were.
- **`WORLD_MB`** is 28 where it was 38: 16.6 MB by the first frame in Iacon at High (11.35 MB of it the world’s models), 28.1 MB once all four areas have been seen; 9.2 MB and 17.7 MB at mid.
- **The truck’s body.** The game lane saw the truck drawn without its body, wheels only, in two shots a few seconds after the change. Shot here at High and mid, 3, 6, 10 and 14 s after the change, and again after crossing to the base and back: the body, the badge and the wheels are drawn in all sixteen, with nothing held back by the guard. Before the first pull request the truck’s materials were first drawn at the change and the guard left each out until its shader was made, the body’s last; the warm-up makes them before the area is shown. Not seen since; if it is, `window.__tpGuardPending()` at that moment says whether it is the guard’s.
- **The cast’s `hide`.** The catalogue names meshes in a file that are not the robot, taken off as a figure is made; a joined model has no such mesh left to name, so the import leaves them out itself (Prime’s Soundwave and the Vehicon, now one draw each).
- On the tablet one shader was made mid-frame after the crossing to Kaon (0 in the other eleven crossings read): a foe or a crate that arrived after the warm-up, which waits three seconds for the crates and no longer.

## Left

- High still holds 403.5 MB of pictures in Iacon: 155 maps, most of them 1,024 texels. KTX2 would hold them at a quarter of that, and was not taken: as UASTC it is about three times the download of the WebP it replaces (`scripts/ktx2.mjs`’s header), 11 MB of models becoming some 30, on the tier that has the memory. Halving the robots’ glow maps alone would be the next cut to try.
- Megatron’s file is the heaviest, 3.7 MB, of which 1.3 MB is maps; the rest (two skeletons’ meshes, the transformation’s clip) was not taken apart. His lighter cut is 2.7 MB.
- Metroplex is 8 draws and Trypticon 3: one atlas each (`scripts/reatlas.mjs` is the pattern) would make them one.
- An area’s own lights (8 in Iacon, 13 in the base) are real lights in every lit shader: the places’ to bake.
- The install pack (`src/components/cybertron/pack.js`) takes every `.glb` in the folder, both cuts: 44 MB where it was 29.
- Read on a real chip: the first frame, the crossing’s length, the frame itself.
