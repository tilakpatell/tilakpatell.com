# Which models bend, and SkinTokens' weights on the site's own files

**Which models bend, and SkinTokens' weights on the site's own files** (2026-12-16, `claude/skintokens-rigging-414f82`). On the owner's word: use SkinTokens "for rigging and making sure all of our models and assets from cloudflare and from meshy all have rigs to work properly". This change rigs no file on the site yet. It is the audit, the rigger installed and three proofs, and the next pull requests are a world at a time.

## The audit

`node scripts/rig-census.mjs --r2 --pose <skin-pose-check's output>` read 3,641 GLBs: every file in `public/`, and the 8 in `tilak-assets` that `public/` does not hold. The bucket's 50,000 hash-named folders are Battlefront's content-addressed level meshes, left out as Battlefront is, and its named folders (`astra/`, `astra-plants/`, `astra-rocks/`, `packs/`) hold textures, archives and building packs, no figure. The Meshy files are the ones in `public/` (`games/meshy/`, `models/meshy/`, and the casts on Meshy's 24 bones). `scripts/skin-pose-check.mjs` read all 608 skinned files. The first header scan's 275 unskinned files in figure folders were mostly not faults. Read with figure folders taken more widely, 812 unskinned figure files are so on purpose: 762 clip-only files (clips, no mesh), 35 the Citadel's still crowd copies (drawn instanced, the near ones swapped for their rigged files) and 15 far levels.

**Needs a rig (3):** `games/meshy/cronenberg.glb` (`rickmorty/planets/catalog.js`: "came without a skeleton", swayed as a model), and the living cast's `models/universe/peoples/floater.glb` and `swarm.glb` (`expanse/flight/peopleRules.js`, `clips: null`; listed in `scripts/skin-audit.known.json`).

**Rigged, and tears (34 files, 21 figures).** The screen is `skin-pose-check`'s: the 99.9th-percentile edge stretching past 4 times the typical edge.

| figure | skeleton | worst stretch, clip | files |
| --- | --- | --- | --- |
| Mauler | Meshy 24 | 29.1, `down` | `models/invincible/mauler.glb`, `.lo.glb` |
| Thor | his own, 34 | 19.8, `run` | `models/sketchfab/avengers/thor.glb` |
| Thragg, Omni-Man, Eve, Seismic, Debbie, Cecil, Civilian B, Mark, Allen, Civilians A and C | Meshy 24 | 9.7 to 4.1 (`fly`, `run`, `land`, `down`, `cheer`) | `models/invincible/<name>.glb`, `.lo.glb` |
| the rebel pilot and technician | their own, 53 | 6.8 and 4.2, `run` | `models/galaxy/surface/rebelpilot.glb`, `rebeltech.glb` |
| the Optimus transformation | its own, 83 | 6.7, `rest` | `models/sketchfab/optimus-transform.glb` |
| the cow | its own, 28 | 5.0, `Run` | `kit/farm/cow.glb` |
| the 2017 rebel, snowtrooper and clone's far levels | the game's, 252 | 12.7 to 4.7, `rest` | `models/galaxy/bf2017/crew/*.lod1.glb`, `*.far.glb` (Battlefront's) |

**Rigged, with no clip of their own and not on Meshy's skeleton (129):** the 2017 crew (72, played from their rig's clip pack by bone name), Cybertron's figures (40, `.lo` included), the guests (4, on the 2017 skeleton), the Piett cuts (4), Spider-Man (2), the Seven Forms duelists (2), Mario 64's Mario and four of the peoples. Each is moved by the site's code (a clip pack, `rig.js` by role, or `transform3d.js`), so none is a fault on its own; which of them never moves on the site is not read here.

**Unrigged on purpose (from the 23 the script flags):** the Cybertron statues (`models/meshy/megatron.glb`, `optimus-prime.glb`: their rigged figures are in `games/meshy/rollout/`), Iron Man's empty suit, the vehicle forms and ships (`rollout/*-car`, `optimus-truck`, `seeker`, `starscream`, `cruiser`, `saucer`; ships are the ships lane's), and the props in figure folders (`garage`, the Invincible bank and truck). `cromulon`, `pickle`, `snowball`, `models/meshy/mario.glb`, `models/galaxy/surface/droid.glb` and `models/universe/props/creature.glb` match a word in the code but no loader names them, and the six peoples' ships nothing names at all: rigging them would change nothing on the site.

## The rigger

SkinTokens runs on the desktop, outside the repo ([its page](../../../stack/skintokens.md)): Python 3.11, PyTorch 2.7 for CUDA 12.8 on the RTX 5090, MIT weights. flash-attn does not build on Windows, so PyTorch's own attention answers its call. A rig takes about a minute and a half and about 14 GB of the card.

Its output is never shipped. It reads a mesh through Blender, which drops meshopt, quantization and the files' own names. So `scripts/rig-weights.mjs` writes it a plain copy (`prep`), then lays its weights on the site's own file by nearest vertex in the space three draws (`put`). For a creature it also adds the rigger's bones and an idle. `put` reads both files back and fails the job if the images, materials, clips, UVs, positions or place differ.

## The three proofs

Pictured in [the evidence](../../evidence/rigging/README.md).

| file | what | before | after | kept |
| --- | --- | --- | --- | --- |
| `models/invincible/mauler.glb` | rigged, tears: weights only on Meshy's 24 bones (`--use_skeleton`), his 8 clips as they are | worst stretch 29.1 (`down`); skin torn from the forearms in `swing` and `down` | 8.2 (`down`); the tears gone | images, materials, clips, UVs and positions byte for byte; 620 to 648 KB |
| `games/meshy/cronenberg.glb` | a creature with no skin: SkinTokens' own 35 bones, four legs and two arms, and an idle | a still | breathes; a hard proof-only swing of every limb stretches 3.0 | images, materials, UVs byte for byte; its box where it was; 223 to 314 KB |
| `models/meshy/mario.glb` | a humanoid with no skin, on SkinTokens' own 28 bones | a still | idle; the same swing, 0 tears | as the creature |

SkinTokens is better than what was there in each case: Mauler's tears go and nothing else about him changes. The humanoid proof is not the one the plan asked for. Meshy's 24 bones were not fitted to an unskinned humanoid, and so the library's clips were not played on one. The audit found no humanoid in use that needs a rig (each unskinned one is a statue or a suit on purpose), and Mario is modelled mid-pose, an arm up, where Meshy's A-pose clips would not fit. That fit is left as [its own line](../../left/asset-fidelity/fit-meshys-skeleton-to-an-unskinned-humanoid.md), with the fingers script (hands-extend), which the fingers decision names but which is not on `main`.
