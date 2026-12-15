# The cast from the bucket, audited (2026-12-15)

In the owner’s words: “Make sure the models from r2 are properly rigged and look good don’t just accept them.” This audit covers the ten characters the site serves from the bucket that a visitor meets most (the Falcon’s and the X-wing’s crews, the heroes, a trooper of each side, Iden). It checks every cut a level draws, not only new ones.

## Served

`node scripts/bucket-best-rows.mjs`’s cast, read under Vite: the game’s bodies ask for 268 files (every level’s cut, the declared cuts, the clip packs). 183 come from the bucket, and each answers 200 from `assets.tilakpatell.com` at its manifest hash. The other 85 are committed. `src/lib/cast/served.test.js` holds this in the build.

## Each character

The triangles of each cut: Ultra (`.ultra.glb`; a full-fidelity row has none, its plain cut being LOD 0), High (plain) and Low (`.lod1.glb`, also Mid’s). Maps and joints are the High cut’s. Faults: `node scripts/model-faults.mjs` on every cut (`scripts/lib/model-faults.mjs`).

| character | Ultra | High | Low | maps | joints | clips looked at | faults |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Han | 51,832 | 51,832 | 12,588 | 13 | 248 | rest, walk | none |
| Chewie | 61,764 | 61,764 | 7,559 | 15 | 249 | rest, walk | none |
| Luke | 44,536 | 44,536 | 10,881 | 16 | 254 | rest, walk | none |
| Leia | 58,643 | 58,643 | 10,155 | 13 | 248 | rest, walk | Low’s braids unbound: fixed |
| Lando | 46,395 | 46,395 | 11,428 | 14 | 250 | rest, walk | none |
| Vader | 32,958 | 32,958 | 8,052 | 15 | 250 | rest, walk | none |
| a stormtrooper | — | 36,425 | 2,148 | 9 | 248 | rest, walk | none |
| a rebel | — | 41,975 | 2,114 | 14 | 252 | rest, walk | none |
| a clone | — | 41,544 | 1,128 | 9 | 253 | rest, walk | none |
| Iden Versio | 55,429 | 27,915 | 1,873 | 13 | 258 | rest, idle, walk, run, jump | none (her Ultra cut made 2026-12-15) |

The sheets, each figure scaled to its own height, are `cast-rest.jpg` (High, rest pose), `cast-walk.jpg` (High, a quarter into the humanoid pack’s walk) and `cast-low.jpg` (Low, rest and walk). They were made with `node scripts/clip-shot.mjs <file> <out> idle --still` and `… walk --pack public/models/galaxy/bf2017/clips-humanoid.glb`, on the dev server, in SwiftShader.

## What the sheets showed

- **Leia’s Low cut drew her hair white.** The braid caps the game draws at its lower LODs (`mat_Hair_Braids_LODCaps`) had no colour map, because the game binds `T_LODCaps_Braids_01_Brown_CM` in the shader, not the mesh. `scripts/bf2017-bind-map.mjs` bound it back from the library (colour with its cut-out alpha, and its normal), and `leia.lod1.glb` was published again. `model-faults` now refuses an alpha-tested material with no colour map, so this can’t pass again.
- **The clone’s Low cut is the game’s LOD 4** (1,128 triangles): the same armour and maps, its visor’s relief gone. That is the same model, lighter, as the rule allows, though coarse up close on a phone-class device.
- **Every rest pose** is the game’s A-pose, with no collapsed, stretched or exploded limbs. Every walk frame keeps elbows, shoulders, knees and necks whole. The faces show under hair caps and helmets, and the hands hold their pose.
- **The colour maps’ KTX2 headers say linear** on most of the people’s files (the desktop encode’s old fault, `docs/assets/battlefront-2017.md`, “Colour space”). Three’s glTF loader sets a colour slot to sRGB whatever the header says, and Iden’s cut, stamped right, draws the same as the rest. So no picture changes; `node scripts/bf2017-colour-check.mjs --fix` stamps them when they are next published.

## Not done here

The face rig (the jaw and the 79 face bones) and the fingers were not driven: the site plays no clip on them. A tablet’s touch play was not run.
