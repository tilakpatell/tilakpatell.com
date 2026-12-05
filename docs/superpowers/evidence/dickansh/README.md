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

## The phone

390 × 844, touch, 3D turned on (`tp-3d`), low: the gate 164 draws, the island 122, the stations 50 to 145, on foot 64 to 145, the party 243 draws and 706k triangles. What breaks:

- **The computer**: its tab row runs off the right edge (“r/tollyw…”), the achievement toast lies over its title bar, and the film’s Telugu title comes out with its letters apart.
- **The party**: after going back to the island by the gazebo, the party’s video wall stays on screen as a black rectangle over the island (desktop too: `HeroEntry.jsx`’s wall is never hidden when the party ends). The Now Playing card covers a third of the top of the screen.
- **The gate**: in portrait its banner is cut off at both sides.
- The stick, the jump and the party’s rail sit clear of each other; the island’s HUD, the plaques and the hero’s count fit.

## Sent to the other lanes

- The gate (the crossing lane): the palms are ten clones of a five-part model (50 draws) and the diyas and their flames about fifty more, none instanced; the sun casts a 2048 shadow on every tier where low’s budget has none; the gopuram is 3 MB for one building 40 m off.
- The party (the hero-entry lane): the garden’s trees (169k triangles at low), a twenty-mesh group of 142k and two instanced icosahedra of 41k and 33k; the venue kept after leaving; the island’s party drawn in every island view (20 to 47 draws); the black wall above.
