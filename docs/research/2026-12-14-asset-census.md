# The asset census: what the Universe ships at low resolution, and what would fix each

Date: 2026-12-14. On this day the owner asked to “take this shitty universe and make it go from shitty textures to a AAA quality texture and lighting game … i want things to have 4k-8k assets”. The same day he removed the 2K ceiling ([the decision](../decisions/2026-12-14-native-texture-detail.md)). This note reads [the census](../superpowers/evidence/asset-census/README.md), which has one row for each of the 4,147 models, pictures and skies the Universe ships. It answers three questions: which assets are furthest from 4K, ranked by how close and how large each is seen; what each would need; and where the code throws away detail the file already has. [The hand-off](../superpowers/HANDOFF-asset-fidelity.md) has the list of models only the owner can make again.

## The question, and how it was read

Detail cannot be invented. A 256-pixel map scaled up is still 256 pixels of information, so a 4K to 8K asset needs a better source. The census was ranked by how close and how large an asset is seen, not by its bytes. The order is a sky (it lights everything in its scene); a hero ship, a station, a planet from orbit, a ground or a wall; a character at talking distance or a ship in space; a building; a prop. For each class the census measured how many doublings the largest colour map falls short of 4,096 (2,048 for a building, 1,024 for a prop). It added one point for a missing normal map and half a point for a missing metal-roughness map. Cuts, clip-only files and files nothing loads are not ranked. `scripts/lib/asset-census.mjs` holds the rules.

## What was found

1. **Characters are albedo only, and at a quarter to a sixteenth of 4K.** 248 people have no normal map: C-137's 100 (`games/meshy/`), Albuquerque's 31, Middle-earth's 29, Hogwarts' 27, Invincible's 16, the galaxy's 10 troops and 35 of its 41 crew. Their mean colour map is 921 to 1,856 pixels, and the C-137 crowd's is 256. C-137's 142 set pieces (`models/c137/`) also have no normal map. This is [the audit's](2026-12-13-high-definition-audit.md) point 4, now counted. It follows from how they were generated: sixteen Meshy scripts ask for `enable_pbr: false` at `texture_resolution: '2k'`, and `scripts/meshy.mjs` asks for PBR on only two assets.
2. **The ships seen in space are the worst-served things on screen.** The galaxy's B-wing, gunboat and shuttle have no maps at all. The Venator, Mon Calamari cruiser and light cruiser carry ten or more 256-pixel colour maps with 128-pixel normals. The fandom landmarks in orbit (`models/universe/{marvel,breakingbad,gaming}.glb`) and the X-wing traffic are 256. The traffic saucer that flies beside the player is 512.
3. **The skies that light the worlds are 512 × 256.** The thirteen loaded HDR and EXR skies are all 512 × 256: the Avengers HQ's seven (`public/hq/sky/*/env.hdr`), Cybertron's and the cockpit's three (`public/games/hdri/`), Scranton's (`public/hdri/office.hdr`), and Albuquerque's two (`public/cc0/lab.exr`, `public/cc0/workshop.exr`). A further two, `hq/sky/night` and `cc0/studio.exr`, are loaded by nothing. Twelve source files still start from three's `RoomEnvironment`: `src/lib/hdri.js` before its EXR arrives, two in Cybertron, the Death Star's, three in Dickansh, two in the Projects cartridges, the cockpit cabin and two Albuquerque interiors. Glass and metal reflect a blur.
4. **The tiling surfaces are 1K, with 512 ARM maps.** 102 surface sets fall short. They are the Avengers HQ's and Mario's `hq/tex/` (37 sets, 1,024), the planet flight's and Middle-earth's `cc0/galaxy/` (22 sets, 1,024 colour and 512 ARM), Cybertron's and the music world's `games/tex/` (17, 1,024), Albuquerque's `cc0/materials/` (8), Hogwarts' `cc0/castle/` (512, and a 128-pixel `masonry.png`), Hogsmeade's 512 boards and stone, and Scranton's office (256 to 512).
5. **The stations and the home props are closest.** All 20 station models and 111 of the 119 home props have colour, normal and metal-roughness maps at 2,048 and 1,024 (a step short each), so they gain only from a larger texture size.
6. **Most of the cast is flattened in code as well.** 884 of the 1,042 models that fall short are loaded by a world that wears the house look (`src/lib/three/house.js`'s `houseOn` and `adopt`). The look replaces a shaded pixel with its colour times the shadow colour, so in shade a normal map, an occlusion map and the sky's light count for nothing (the audit's point 1). Six more get a Lambert or a toon material in their loader. `scripts/flatten-glb.mjs` repaints an atlas in flat colours and leaves no mark in the file, so the census cannot tell such a model from the rest. A new PBR map earns its bytes only once its world is lit physically. That is another lane's work (the house's `PHYSICAL` look, which the photoreal decision brings).
7. **The largest files would not fit if loaded together.** 108 files carry a map of 4,096 or more. The twelve galaxy-surface `.ultra.glb` buildings each hold an 8,192 colour map and two 4,096 maps as WebP. Decoded, each takes about 512 MiB on the chip, and the planet flight names eleven of them. The cruiser's set is about 768 MiB. At 8K, file size says nothing about memory: an 8,192² RGBA8 map with mips is 341 MiB however small its WebP.

## Thrown away in code

The census flags a runtime cut only in the file that names the asset. The cuts below were found by reading the loaders, and this pull request fixes them:

- **The home station's keepsakes and emblems fetched their lighter cut on every tier.** `resumeScene.js` and `contactScene.js` named `sorting-hat.lo.glb`, `owl.lo.glb`, `matrix.lo.glb` and `hourglass.lo.glb` directly, so Ultra drew the Sorting Hat at 5,999 triangles with a 512 map when its file has 20,000 and 1,024. The owl dropped from 4,000 to 1,400 triangles and from 1,024 to 512, and the hourglass from 13,996 to 4,166 triangles. `src/components/universe/places/home/cuts.js` (`cutAt`, tested) now gives High and Ultra the model and Mid and Low its cut. A High visit to the archive fetches about 630 kB more (962 kB against 318 kB for the four files); Mid and Low are unchanged.
- **Hogwarts pinned anisotropy below the device's.** The arrival's boards and stone (`arrival/woodAndStone.js`) were fixed at 4, and the ground's detail map (`world/ground.js`) at 2 or 4. On a desktop the device's budget is 16 (`src/lib/device.js`), and both are seen at a slant. Both now take the budget's value.

Nothing else was found. The fixed fit caps (`fitTextures(root, n)`) are gone. The shared loader takes `.lo.glb` only at Mid and Low. The galaxy's planet maps step `-mid`, `-high` and `-ultra` by level. The fandom planets wear their 4,096 `-xl` near on High and Ultra where the chip allows. The material swaps that keep only a colour map (the Cybertron statues, the transforming robot) swap models that have nothing else. Every `anisotropy = 1` left is pixel art drawn with `NearestFilter`.

## The worst fifty

A loose texture set (colour, normal, ARM) is one entry. The score is the census's.

### model: palette-coloured, made again with real maps (4)

| score | file | seen as | triangles | maps | where |
| ---: | --- | --- | ---: | --- | --- |
| 32 | `models/cybertron/soundwave-tfp.glb` | character at talking distance | 27559 | baseColor 32, metallicRoughness 32, emissive 32 | cybertron, universe |
| 32 | `models/galaxy/pickups.glb` | ship or landmark in space | 4708 | baseColor 32 | galaxy |
| 30 | `models/cybertron/truck-tfp.glb` | character at talking distance | 25000 | baseColor 64 | cybertron |
| 30 | `models/cybertron/vehicon.glb` | character at talking distance | 11991 | baseColor 64, metallicRoughness 64, emissive 64 | cybertron |

### model: made again with PBR maps at a higher resolution (36)

| score | file | seen as | triangles | maps | where |
| ---: | --- | --- | ---: | --- | --- |
| 32 | `models/galaxy/bwing.glb` | ship or landmark in space | 14174 | none (vertex colours or plain materials) | galaxy, data |
| 32 | `models/galaxy/gunboat.glb` | ship or landmark in space | 14043 | none (vertex colours or plain materials) | galaxy, data |
| 32 | `models/galaxy/shuttle.glb` | ship or landmark in space | 11998 | none (vertex colours or plain materials) | galaxy, data |
| 32 | `models/cybertron/dreadwing-jet.glb` | character at talking distance | 1742 | none (vertex colours or plain materials) | cybertron |
| 30 | `models/cybertron/predaking.glb` | character at talking distance | 26125 | none (vertex colours or plain materials) | cybertron |
| 22.5 | `models/galaxy/lightcruiser.glb` | station or capital ship | 18804 | baseColor 256 ×7, normal 128 ×7, metallicRoughness 128 ×12, occlusion 128 ×10 | galaxy, data |
| 22.5 | `models/galaxy/moncal.glb` | station or capital ship | 19892 | baseColor 256 ×10, normal 128 ×10, metallicRoughness 128 | galaxy, data |
| 22.5 | `games/meshy/saucer.glb` | hero ship | 26816 | baseColor 512 ×2 | curve, hyperspace3d, universe |
| 22.5 | `models/galaxy/surface/sandcrawler.glb` | building or set | 29686 | none (vertex colours or plain materials) | galaxy, shared |
| 22.5 | `models/galaxy/surface/hothgenerator.glb` | building or set | 22764 | none (vertex colours or plain materials) | expanse |
| 22.5 | `models/galaxy/surface/dockingbay.glb` | building or set | 14520 | none (vertex colours or plain materials) | galaxy, shared |
| 22.5 | `models/hogwarts/hall/hourglass.glb` | building or set | 13996 | none (vertex colours or plain materials) | hogwarts, universe, manifest: models/hogwarts |
| 22 | `models/cybertron/megatron-tfp.glb` | character at talking distance | 16098 | baseColor 256, metallicRoughness 256, emissive 256 | cybertron |
| 20 | `models/galaxy/venator.glb` | station or capital ship | 24038 | baseColor 256 ×10, normal 128 ×11, metallicRoughness 128 | galaxy, data |
| 20 | `models/cockpit/chewie.glb` | hero ship | 16583 | baseColor 1024 | deathstar |
| 20 | `models/galaxy/crew/bokatan.glb` | character at talking distance | 7935 | baseColor 512 | shared |
| 20 | `models/cybertron/trypticon.glb` | character at talking distance | 11997 | baseColor 512 ×3, emissive 512 ×3 | cybertron |
| 20 | `models/galaxy/crew/greef.glb` | character at talking distance | 7429 | baseColor 512 | shared |
| 20 | `models/galaxy/crew/tiepilot.glb` | character at talking distance | 6008 | baseColor 512 | deathstar, shared |
| 20 | `models/galaxy/troops/shoretrooper.glb` | character at talking distance | 7693 | baseColor 512 ×3 | shared |
| 20 | `games/meshy/cop.glb` | character at talking distance | 12690 | baseColor 512 | rickmorty |
| 20 | `models/galaxy/crew/fennec.glb` | character at talking distance | 5619 | baseColor 512 | shared |
| 20 | `games/meshy/cronenberg.glb` | character at talking distance | 9405 | baseColor 512 | rickmorty |
| 20 | `games/meshy/gromflomite.glb` | character at talking distance | 8356 | baseColor 512 | rickmorty |
| 20 | `models/cockpit/rv-wing.glb` | hero ship | 4803 | baseColor 1024 | cockpit |
| 20 | `games/meshy/meeseeks.glb` | character at talking distance | 12691 | baseColor 512 | rickmorty |
| 20 | `games/meshy/gazorpian.glb` | character at talking distance | 9380 | baseColor 512 | rickmorty |
| 20 | `models/universe/breakingbad.glb` | ship or landmark in space | 7610 | baseColor 256 | universe |
| 20 | `models/universe/marvel.glb` | ship or landmark in space | 8312 | baseColor 256 | universe |
| 20 | `models/galaxy/crew/inquisitor.glb` | character at talking distance | 4905 | baseColor 512 ×3 | shared |
| 20 | `models/universe/gaming.glb` | ship or landmark in space | 7314 | baseColor 256 | universe |
| 20 | `models/galaxy/crew/caradune.glb` | character at talking distance | 6242 | baseColor 512 | shared |
| 20 | `models/galaxy/troops/deathtrooper.glb` | character at talking distance | 4159 | baseColor 512 ×2, emissive 512 | shared |
| 20 | `models/universe/xwing-traffic.glb` | ship or landmark in space | 4999 | baseColor 256 | hyperspace3d |
| 20 | `models/cybertron/bumblebee-car-tfp.glb` | character at talking distance | 1102 | baseColor 512 | cybertron |
| 18 | `models/cybertron/megatron-orbit.glb` | character at talking distance | 9088 | baseColor 256 ×6, normal 128 ×5, metallicRoughness 128 ×5, emissive 256 ×5 | cybertron, universe |

### surface: a 4K CC0 PBR set (3)

| score | file | seen as | triangles | maps | where |
| ---: | --- | --- | ---: | --- | --- |
| 25 | `cc0/castle/*` | ground and walls | — | color 128×128 | hogwarts |
| 20 | `textures/office/fabric_*` | ground and walls | — | roughness 256×256 | office |
| 20 | `textures/office/plastic_*` | ground and walls | — | roughness 256×256 | office |

### sky: a 4K HDRI (Poly Haven, CC0) (7)

| score | file | seen as | triangles | maps | where |
| ---: | --- | --- | ---: | --- | --- |
| 18 | `hq/sky/pines/env.hdr` | sky | — | env 512×256 | avengers |
| 18 | `hdri/office.hdr` | sky | — | env 512×256 | office |
| 18 | `games/hdri/mission.hdr` | sky | — | env 512×256 | cybertron |
| 18 | `hq/sky/hall/env.hdr` | sky | — | env 512×256 | avengers, mario64 |
| 18 | `hq/sky/midtown/env.hdr` | sky | — | env 512×256 | avengers |
| 18 | `games/hdri/jasper.hdr` | sky | — | env 512×256 | cockpit, cybertron |
| 18 | `hq/sky/noon/env.hdr` | sky | — | env 512×256 | avengers, mario64 |

The next 355 entries over 10 are, in order: the remaining characters at 1,024 with no PBR maps (Middle-earth, the galaxy's crew, C-137, Hogwarts); the 1K surface sets; the stations, the Death Star and the home props at 2,048; and the galaxy-surface buildings at 1,024 to 2,048. Sort the TSV by `score` for the full list.

## What would fix each

| group | how many | the fix | whose |
| --- | ---: | --- | --- |
| skies | 13 | the 4K source of each from Poly Haven (CC0), prefiltered for High and Ultra, with a 1K cut for Mid and Low; `RoomEnvironment` replaced where it is still the light | a session: the network reaches `dl.polyhaven.org` |
| surfaces | 102 sets | CC0 4K PBR sets (Poly Haven, ambientCG), each with a 1K cut, credited | a session |
| characters, ships, buildings | 941 | made again with `enable_pbr: true` at 4K (whether a stylised cast keeps its style is the owner's decision), or retextured where the mesh is good | the owner: credits |
| PBR maps only | 146 | Meshy's retexture on the same mesh with `enable_pbr: true`, its maps moved onto the shipped rig | the owner: credits |
| palette models | 28 | made again with real maps (Cybertron's G1 cast, the galaxy's pickups) | the owner |
| planets and page pictures | 54 | larger renders from their own scripts (`scripts/build-fandom-planets.mjs --ultra`, the arrival art) | a session, or the owner's desktop for 8K |

## What the site should take from it

- **Use KTX2 when a scene holds several 4K to 8K maps.** A UASTC map transcodes to BC7 or ASTC 4×4 at one byte a texel. The galaxy-surface `.ultra.glb` set falls from about 512 MiB a building to about 128 MiB, and the cruiser's 8K colour map from 341 MiB to 85 MiB, with the same detail. `scripts/ktx2.mjs` makes them and says per texture whether one earns its bytes. The loader already reads KTX2 (`src/lib/three/gltf.js`). Do this before a second 8K asset joins the cruiser in the same scene, and before more than two `.ultra.glb` buildings stand in one view.
- **Ask Meshy for PBR at 4K from now on.** Every new generation should use `enable_pbr: true` with `texture_resolution: '4k'`, or the A-wing's export (8,192 colour, 4,096 normal and metal-roughness). Keep the `.lo.glb` cut for Mid and Low, made by `scripts/lighter-cuts.mjs`.
- **Take the cheap wins first.** The skies cost no credits and light every surface in their scene. They come before the models, in the second pull request of this lane.
- **Put the census in the checks.** Run `node scripts/asset-census.mjs --only <folder>` before and after an asset change, and write its rows in the change's evidence.
