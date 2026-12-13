# Dickansh’s world: what it costs

The cost lane of the Dickansh pass, 2026-12-05: what the whole world (the gate, the hero’s entry, the party at Granby Ct, the island, its exhibits, the list, the friendship wall and the three stations, from the tour and on foot) costs at each tier, and what was cut.

## How it was measured

```
node scripts/dickansh-cost.mjs                 # every tier, 1280 × 800
node scripts/dickansh-cost.mjs --phone         # 390 × 844, touch, a phone’s user agent, 3D turned on, low
node scripts/dickansh-cost.mjs --tiers low --places island,net --shots <dir>
```

It seals a made-up museum of thirteen exhibits (one of each prop) under a made-up password, puts the owner’s `sealed.json` back when it ends, and drives the scene through its dev hook (`window.__dickansh`). The tier is pinned with `?quality=`. Headless Chromium on SwiftShader draws a few frames a second, so the frame times mean nothing; what is here is the renderer’s own counts (`renderer.info`, across every pass of a frame: the shadow map and the bloom too), the heap, and every network response’s bytes. The scene’s watchdog is held off while measuring: software GL would otherwise take the shadows and the bloom away part way, at a different place each run. At mid and above the slow frames also redraw the shadow map every frame, where a real chip at 60 fps redraws it one frame in four; read those tiers’ draws as the worst frame, not the usual one.

- `cost.json`, `cost.md`: the branch, every tier, each place’s draws put down to the scene’s top-level parts, the lights, the camera’s place and the files it fetched.
- `cost-main.json`: `main` at `70d67b38` (with the measure only), for the comparison below.
- `cost-phone.json`, `cost-phone.md`: the phone.
- `cost-merged-low.json`: the branch with `main` merged in after the gate was rebuilt in code, low only (below).
- `cost-rerun-low.json`: `main` at `c2762c92`, later the same day, low only (“The re-run”).
- `loading.md`, `cost-loading-before.json`, `cost-loading-after.json`: the loading screen (2026-12-09), its stages as seen on a desktop and a tablet both ways up, and the cost before and after at the gate and the island.
- A `party` or `party-foot` row measured between pull request #1844 (the loading screen, whose party is the frame’s only once its shaders are compiled) and #1862 is the hero’s entry’s numbers, not the party’s: the script read the frame before the party was drawn. From #1862 it waits for the party’s own scene and its overlay gone.
- `tiffin.md`, `cost-tiffin-before.json`, `cost-tiffin-after.json`: the Tiffin House (2026-12-09), its hall and the tawa before and after, the first station visit, and the look pass (`cost-tiffin-look-before.json`, `cost-tiffin-look-after.json`).
- `cost-props-main.json`, `cost-props.json`: the gate at low, mid and high, `main` at `080658af` and the gate with Meshy’s props (“The gate’s props, Meshy’s”, 2026-12-09).
- `cost-gate-main.json`, `cost-gate.json`: the gate and the island at low, mid and high, `main` at `2b9209bc` and the gate’s lighter pass (“The gate, lighter”, 2026-12-09).
- `frames-2026-12-09.md`: how sharp and how steady each place draws, before and after the image-quality lane (`scripts/dickansh-frames.mjs`).
- `multiplayer-2026-12-13.md`: playing together: the picture hall’s quiz in four browsers on the fake relays (the start, an answer, a late joiner, the host leaving, the words and their bytes) and two friends in the Tiffin House, one at a station (`scripts/dickansh-together.mjs`).
- `smooth-2026-12-13.md`: how smoothly each place runs and moves, `main` and the smooth lane (`scripts/dickansh-smooth.mjs`): the step’s JS time and garbage, the longest task as each place opens, the paths at 15 to 144 frames a second and the walker’s wobble.
- `smooth-two-2026-12-13.md`: the smooth lane’s second round: the Tiffin House’s life built a slice a frame, and round one’s wobble put right (the standing guests, not the arch posts).
- `entry-2026-12-13.md`: the hero’s entry measured whole, from the press to the party (`scripts/dickansh-entry.mjs`), `main` and the entry lane: the pictures, buffers and shaders that landed in the boom and the slow motion and now land behind the count, the party drawn once in eight parts, and the birthday clip’s corner player seen against a stand-in for YouTube’s.
- `entry-choice-2026-12-13.md`: the entry lane’s second round: the birthday clip’s four ways (first, at the side, just the sound, none) seen against a stand-in for YouTube’s player, with each one’s place on the page.
- `people-animation-2026-12-13.md`: the people, filmed (the walk, the crowd across a drop, the dais, the gate, the Tiffin House’s guests, server and cooks) before and after the people lane, and the crowd’s and the house’s people’s cost at low and mid.
- `mela-people-2026-12-13.md`: the mela’s people (the stalls, the strollers, the wheel’s riders), filmed at `mid` and `low`, and what they cost at the mela and at the party.
- `tiffin-look-2026-12-13.md`, `cost-tiffin-surfaces-before.json`, `cost-tiffin-surfaces-after.json`: the Tiffin House’s surfaces and light (2026-12-13), its hall and the tawa at low and mid before and after, and on a tablet.
- `tiffin-look-2026-12-13.md`, `cost-tiffin-surfaces-before.json`, `cost-tiffin-surfaces-after.json`: the Tiffin House’s surfaces and light (2026-12-13), its hall and the tawa at low and mid before and after, and on a tablet; its second pass, the hall dressed and the cupboards panelled, is `cost-tiffin-dress-after.json` against the first’s after.
- `party-look-2026-12-13.md`: the party at Granby Ct’s look (2026-12-13): its ground in the house kit’s scans, the beams and lasers as light in air, the near field thinned, the bulbs; the party and on foot at low and mid, `main` at `e05941a9` against the branch.
- `tiffin-game-2026-12-13.md`: the Tiffin House as a game (2026-12-13): a day played by the guide’s words and input timed, then regulars, a streak at the pass, the day’s special and a station started again; the plans’ numbers and what is left.
- `tiffin-game-2-2026-12-13.md`: the Tiffin House’s second round (2026-12-13): the shelf the tips buy from and the day’s events, a day worked in the browser with the fonts loading, the round one 403s traced, and what is left.
- `tiffin-ux-2026-12-13.md`: the Tiffin House’s game on the screen (2026-12-13): every state photographed at five sizes before and after the HUD was laid out as one system of regions and each station’s view fitted to the free part of the screen (`framing.js`); the pictures side by side in `docs/superpowers/shots/tiffin-ux/`, and what was not reached in play.
- `tiffin-ux-2-2026-12-13.md`: the Tiffin House’s cards and first day (2026-12-13): the cards’ focus and Esc and B, the manager’s card no longer a controller menu, the first time at each station taught by a line under the step, the day’s end’s buttons kept in sight; what was not reached and what is left.
- `tiffin-ux-3-2026-12-13.md`: the Tiffin House’s pointer and the shelf by controller (2026-12-13): the arrow at each station on a first visit and gone once the hand had been on its thing, by mouse at 1920 × 1080 and by finger at 1024 × 768; the shelf by a stand-in controller, Up, B and the stick; a finger’s tap that went unseen and the stove’s arrow at the frame’s edge, both fixed.
- `party-look-2-2026-12-13.md`: the party’s look, the second round (2026-12-13): the lawn, the walls and the metal lent the night’s room, the carpet as a runner, every roof in clay tiles, the stalls and the gazebo, the beams’ and the near field’s maths proved in Lean, `heroset.js` split; the party and on foot at low and mid, `main` at `670f7e48` against the branch.
- `gate-island-look-2026-12-13.md`, `cost-gate-island-look-before-low.json`, `cost-gate-island-look-before-mid.json`, `cost-gate-island-look-after.json`, `cost-gate-island-look-after-gate.json`: the terraces’ and the gate’s ground’s scans and the contact shade (2026-12-13), `main` at `e05941a9` against the branch at low and mid.
- `his-world-2026-12-13.md`, `cost-his-world.json`: his world (2026-12-13): his photos through the world from the sealed set, the owner’s `--photos` command, and the trail that joins the places up; the design, the cost before and after, what is left.
- `his-world-2-2026-12-13.md`, `cost-his-world-2.json`: his world, round two (2026-12-13): his photos in the Tiffin House and among the island’s stills, his sticker on the net centre’s computer, his trail pinned in the scenes; the numbers as far as they were taken, what is left.
- `gate-island-look-2-2026-12-13.md`, `cost-gate-island-look-2-before.json`, `cost-gate-island-look-2-after.json`: the terraces’ furniture as models, the island on foot and the gopuram (2026-12-13), `main` at `0629ec72` against the branch at low and mid.
- `tiffin-outside-2026-12-13.md`: the Tiffin House from the court, its doors and its flicker (2026-12-13): the front rebuilt on the gate's Meshy models, the city kit's doors and the `tin` and `slab` scans, doors that open on the world's clock, his photos in six more frames, the flicker's causes (the fans, the party's beat on the glow, the camera through the sunshade) with `scripts/dickansh-tiffin-look.mjs`'s flips before and after at `mid` and `low`, and the cost at `low`.
- `outdoor-assets-2026-12-13.md`, `cost-outdoor-before.json`, `cost-outdoor-after.json`, `flicker-outdoor-before.json`, `flicker-outdoor-after.json`: the party’s grounds, the court and the street on the asset packs (the palms, the neems, the far trees, the neighbours’ doors) and the flicker out of doors (`scripts/dickansh-flicker.mjs`), `main` at `2492bc0a` against the branch at low, mid and high.

## Before and after

Draws a frame (`main` → the branch). The low tier at mid’s side shows what the bloom took; mid draws the bloom on both, so its change is the cull and the cards.

| place | low | mid |
| --- | --- | --- |
| the gate | 270 → 257 | 238 → 242 |
| the island from its circle | 145 → 125 | 189 → 189 |
| the friendship wall | 179 → 142 | 267 → 243 |
| the towels, from the tour | 99 → 86 | 185 → 148 |
| the picture hall, from the tour | 96 → 83 | 183 → 126 |
| the net centre, from the tour | 269 → 203 | 353 → 267 |
| on foot at the towels | 108 → 93 | 198 → 117 |
| on foot at the net centre | 281 → 202 | 371 → 243 |
| the island, come from the party | 300 → 263 | 387 → 363 |

The gate moves by a dozen draws either way between runs (what is loaded when it is read); the party’s numbers are the same on both.

- **The cases under the floor** (`island.js`’s `underFloor`, tested; `museum.js`’s `cull`): from the stations, below the island’s rim, every case, prop, plinth and beam on the island was drawn behind the floor. From the net centre the nearest cases really do show over the rim, so those stay.
- **The friendship wall’s cards**: a box with six sides is six draws; each card is now two (paper, photo). The test wall’s six cards went from 38 draws to 14; the owner’s wall saves four a photo.
- **No bloom at the low tier**, as `lib/device`’s budget says: thirteen draws over the screen a frame.

The screenshots of the net centre, the towels on foot, the island and the wall are unchanged.

## What the world costs now

At low, 1280 × 800: the stations 85 to 120 draws and 165k to 185k triangles; the island 125 draws and 200k to 225k; the net centre 203; the gate 257 and 400k; **the party 280 to 335 draws and 740k to 825k triangles**, 1.1M at mid, 1.3M at high and 1.5M at ultra, the heaviest place in the world by far. At high the island has 18 point lights (a lamp in each case’s lid), 5 at low and mid.

Downloads: 9.7 MB at the first load (7.4 of it the gate’s temple models: `gopuram.glb` 3.0 MB, `palm.glb` 1.3, `ganesha.glb` 1.2, `kit.glb` 0.9, `nandi.glb` 0.5, `arch.glb` 0.4; the rest the island’s stills and posters), 1.0 MB for the crew’s clips the first time you walk, 2.4 MB (3.7 from mid) for the hero’s entry and the party: 13.2 MB at low and 14.6 at high in all. It has no row in `WORLD_MB` (`src/components/worlds/worlds.js`) and can’t: the world is kept out of every file but its own few (`src/components/universe/phone.test.js`), so a card that wants to say its size says 15 MB from here.

Memory: after the party and back to the island the chip still holds the party’s venue (textures 155 → 197, geometries 362 → 653), and the gate is kept while you are on the island; the heap peaks at about 210 MB on the phone in the hero’s entry.

## After the gate was rebuilt

`main` rebuilt the gate in code while this was measured (the gopuram, the mandapam, the kolam, the flames in one instanced draw). With it merged, at low: **the gate 68 draws (from 257) but 521k triangles (from 401k)**, the hero’s count over it the same; the first load 8.0 MB (from 9.7: the gopuram’s and the arch’s files are gone; the palm, ganesha, kit and nandi models and the red soil’s scans stay). Its heaviest parts: a ten-mesh group of 125k triangles, the GLB models’ 23 draws and 83k, and three groups of 78k to 83k. Everything past the gate measured the same. The gate’s instancing and shadow notes below are about the gate before that.

## The re-run

`main` at `c2762c92`, the same evening, low, 1280 × 800, after the party’s and the gate’s low-tier cuts (#1630, #1634) and the party’s elephants and extra particles. Against “After the gate was rebuilt” (before → now):

| place | draws | triangles |
| --- | --- | --- |
| the gate | 68 → 69 | 521k → 372k |
| the island from its circle | 135 → 130 | 255k → 254k |
| the list | 60 → 63 | 89k → 125k |
| the net centre, tour | 203 → 186 | 249k → 307k |
| the party | 335 → 372 | 824k → 819k |
| the party, on foot | 297 → 417 | 738k → 793k |
| the island after the party | 263 → 243 | 310k → 367k |

- Better: the gate’s low cut, and in the party the garden (169k → 54k triangles) and the bulbs’ beads (74k → 11k).
- Worse: in the party the elephants (36 draws, 110k triangles), about 84 more small objects of one to four draws each (the confetti, petals and hearts), and 7 → 10 point lights, so the party’s triangles are where they were and on foot it is 120 draws more. The island’s two rings of stills went from about 350 triangles to 34k, in every island view.
- Downloads: the first load 8.7 MB (the gate now fetches the bark scans, 0.7 MB, at full size: neither they nor the red soil have a `-sm` copy), 12.0 MB in all.

## The phone

390 × 844, touch, 3D turned on (`tp-3d`), low: the gate 164 draws, the island 122, the stations 50 to 145, on foot 64 to 145, the party 243 draws and 706k triangles. What breaks:

- **The computer**: its tab row runs off the right edge (“r/tollyw…”), the achievement toast lies over its title bar, and the film’s Telugu title comes out with its letters apart.
- **The party**: a black rectangle over the island after the party (desktop too) was first put down here to `HeroEntry.jsx`’s video wall. It isn’t the site’s: the party lane found it is a hole the music card’s YouTube player leaves in the canvas under headless SwiftShader, the player’s own rectangle flipped top to bottom, with nothing on the page there (the hand-off’s “Left” has it). The Now Playing card covers a third of the top of the screen.
- **The gate**: in portrait its banner is cut off at both sides.
- The stick, the jump and the party’s rail sit clear of each other; the island’s HUD, the plaques and the hero’s count fit.

## Sent to the other lanes

- The gate (the crossing lane): the palms are ten clones of a five-part model (50 draws) and the diyas and their flames about fifty more, none instanced; the sun casts a 2048 shadow on every tier where low’s budget has none; the gopuram is 3 MB for one building 40 m off.
- The party (the hero-entry lane): the garden’s trees (169k triangles at low), a twenty-mesh group of 142k and two instanced icosahedra of 41k and 33k; the venue kept after leaving; the island’s party drawn in every island view (20 to 47 draws); the black rectangle above (since found to be headless SwiftShader’s, not the party’s).

## The gate, lighter (2026-12-09)

`node scripts/dickansh-cost.mjs --tiers low,mid,high --places gate,island`, `main` at `2b9209bc` against the branch, 1280 × 800, software GL. Each mesh’s triangles were read too (the scene traversed at the gate: a mesh’s triangles times its instances), which is how the heaviest were found.

| place | low | mid | high |
| --- | --- | --- | --- |
| the gate, draws | 69 → 64 | 82 → 77 | 82 → 83 |
| the gate, triangles | 373k → 227k | 526k → 327k | 526k → 414k |
| the gate, first load | 7.6 → 6.6 MB | 9.3 → 8.3 MB | 9.3 MB |
| the island, point lights | 5 | 5 and a spot | 18 → 9 |

The island’s draws and triangles are the same (229 and 372k at low, 331 and 561k at mid and high): it is now heavier than the gate at every tier.

Where the gate’s 373k triangles at low went, and what was done:

- Ganesha, seven parts of one material, 55k: joined into one draw and simplified to 16k (`public/models/dickansh/lod/ganesha.glb`, 1.2 MB → 0.5 MB).
- The palms, 6,600 a tree, eight on low: 3,600 (`lod/palm.glb`).
- Sixteen diyas, a clay lamp a hand across, 3,000 triangles each (48k): 520 each, on every tier (`lod/diya.glb`).
- Nandi, 20k: 8k (`lod/nandi.glb`). The four copies are made by `scripts/dickansh-lods.mjs`; the originals stay for `high` and up.
- The cutouts’ bamboo scaffolds, 43k: a node every 1.6 to 2.2 m in place of 0.7 to 0.9: 17k. They stand behind the pictures.
- The gopuram’s figures, 43k: fewer segments with smooth normals (they stand 60 m off, a few pixels each): 38k at low, a quarter less at mid and high.
- The temple’s, the bazaar’s and the cutouts’ merged surfaces were 3 corners a triangle; indexed, about 1 (the cutouts’ 129k corners → 11k).

What is left at low: the garlands’ 1,450 heads (29k), the gopuram’s stucco (16k) and brass (15k), the palms (28k), Ganesha (16k). Pictures from the same camera (eye height at Ganesha, Nandi and the porch, and the default view) were compared by eye: the copies read the same; the marigolds read round, the banana leaves as leaves, and the plinths, lamps and palms sit on the ground.

## The gate’s props, Meshy’s (2026-12-09)

The tiffin cart, the banana plants, the flag mast and the porch’s bell, made with Meshy (`scripts/meshy-gate.mjs`) in place of the shapes built in code. `node scripts/dickansh-cost.mjs --tiers low,mid,high --places gate`, `main` at `080658af` against the branch, 1280 × 800, software GL.

| the gate | low | mid | high |
| --- | --- | --- | --- |
| draws | 65 → 67 | 77 → 79 | 83 → 85 |
| triangles | 227k → 258k | 327k → 358k | 414k → 452k |
| textures | 62 → 74 | 83 → 95 | 83 → 95 |
| first load | 6.6 → 8.1 MB | 8.3 → 9.8 MB | 9.3 → 12.0 MB |

On low and mid each loads a lighter copy (`public/models/dickansh/gate/lod/`, `scripts/dickansh-lods.mjs`): the cart’s maps at 1K (1.3 → 0.7 MB), the plants’, the mast’s and the bell’s at 512 and their shapes a quarter lighter. The gate stays well under the island (372k at low). Pictures at eye height by the cart, the plants, the mast and the bell were looked at, at low: the copies read as the models do.
