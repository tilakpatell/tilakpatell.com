# The asset census: every model and picture the Universe ships, and how much detail each has

## 2026-12-14: the first census

`census-2026-12-14.tsv` has one row for each of the 4,147 models, pictures and skies under `public/`. Battlefront's data (`bf2017`, `public/battlefront/`, which belong to `bf2-web`) is left out, as are the classic page's photographs, logos and change screenshots. [The research note](../../../research/2026-12-14-asset-census.md) reads it: the worst fifty, grouped by what would fix each. [The hand-off](../../HANDOFF-asset-fidelity.md) lists what the owner has to make again.

### How it was made

```
node scripts/asset-census.mjs --top 50 --out docs/superpowers/evidence/asset-census/census-2026-12-14.tsv
```

The script took 80 seconds in the container. `scripts/asset-census.mjs` reads each GLB through `inspect` in `scripts/ai-e2e/assets/glb.mjs`, which now also names each map by its slot. It reads each loose picture through `sharp`. It reads a KTX2, HDR or EXR file from its header. `scripts/lib/asset-census.mjs` holds the rules, and `scripts/lib/asset-census.test.mjs` tests them.

### The columns

| column | what it holds |
| --- | --- |
| `score` | the rank: how close and how large the thing is seen (`seen`'s weight) times how far it falls short. That is the doublings its largest colour map is short of the target for its class, plus 1 for a missing normal map and 0.5 for a missing metal-roughness map on a model seen at room scale or closer. A cut, a file of animation clips only, or a file nothing loads scores 0. |
| `file` | the path under `public/` |
| `kind` | `model`, `texture` or `env` (an HDR or EXR sky) |
| `clip` | a GLB with no mesh and no map: animation clips only (its `loaders` are left out, as a cut's are: its full file's) |
| `cut` | a lighter or tiered copy of a fuller file beside it (`.lo.glb`, `-sm`, `-mid`, `-high` under an `-ultra`, a plain file under its `.hq.glb`) |
| `seen` | the class it is seen as, from its path: sky (weight 6), hero ship, station or capital ship, planet from orbit, ground and walls (5 each), character at talking distance, ship or landmark in space (4), building or set, crowd (3), prop, kit piece (2), picture on the page, light probe (1) |
| `tris`, `maps`, `maxMap` | triangles; each slot's largest size and how many there are; the largest colour map's longer side |
| `normal`, `mr` | whether it has a normal map and a metal-roughness map. glTF packs roughness in green and metalness in blue of one map, so `mr` answers for both. For a loose picture it says whether its set has one beside it. |
| `bytes`, `memMiB` | the file's size; its maps' memory on the chip, about 4/3 × w × h × 4 bytes for RGBA8, 1 byte a texel for KTX2 (BC7 or ASTC), 8 for a half-float sky |
| `areas`, `loaders` | the source files that name it (an exact path, or the longest template or folder prefix it falls under), and the world each belongs to |
| `caps` | a runtime cut on top: the lighter cut Mid and Low fetch, a fixed fit cap, anisotropy pinned at 1 without pixel art, a material swap that keeps only the colour map of a model that has more |
| `flattened` | what flattens its light in code: the house look of the world that loads it (`houseOn` or `adopt`), or a Lambert or toon material in its loader. `scripts/flatten-glb.mjs` leaves no mark in a file, so it is not seen here. |
| `fix` | the group the research note reads it by. It says what a file lacks; whether a stylised cast keeps its style is the owner's decision. |

### The numbers

| | count | bytes |
| --- | ---: | ---: |
| models | 3,089 | 1,380 MiB |
| pictures | 1,031 | 371 MiB |
| skies (HDR, EXR) | 27 | 5.3 MiB |
| scored above 0 | 1,497 | |

884 of the 1,042 models that fall short are loaded by a world that wears the house look. By fix: 941 models want making again with PBR maps at a higher resolution; 146 have large enough colour maps but no PBR maps; 28 are coloured from a 32 or 64 px palette; 297 loose maps want a 4K CC0 surface set; 33 planet maps and 21 page pictures want larger sources; 13 skies are 512 × 256. A further 1,233 files are cuts, 772 hold clips only, 144 are named by nothing in `src/` or a manifest, and 428 already meet their target.

The figures are counted at the top of each family, with no cuts or clip-only files:

| folder | models | with a normal map | colour map, mean longer side |
| --- | ---: | ---: | ---: |
| `models/c137/` | 142 | 0 | 1,528 |
| `games/meshy/` (the C-137 cast) | 100 | 0 | 1,638 |
| `games/meshy/crowd/` | 35 | 0 | 256 |
| `models/albuquerque/` | 31 | 0 | 1,387 |
| `models/middleearth/cast/` | 29 | 0 | 1,024 |
| `models/hogwarts/cast/` | 27 | 0 | 1,536 |
| `models/invincible/` | 16 | 0 | 1,856 |
| `models/galaxy/troops/` | 10 | 0 | 921 |
| `models/galaxy/crew/` | 41 | 6 | 949 |
| `models/cybertron/` | 44 | 24 | 760 |
| `models/galaxy/surface/` | 239 | 197 | 1,422 |
| `models/universe/home/` | 119 | 111 | 1,585 |
| `models/universe/stations/` | 20 | 20 | 2,048 |

108 files have a map of 4,096 or more. The largest on the chip are the twelve galaxy-surface `.ultra.glb` buildings. Each holds an 8,192 colour map and two 4,096 data maps as WebP, about 512 MiB each once decoded. Twelve together are 6.1 GiB, and the planet flight (`expanse`) names eleven of them. The cruiser's 8K set is about 768 MiB.

### What the census cannot see

- **A path built at run time.** A path built by string concatenation without a literal prefix (`'/models/' + world + '/'`) is matched by its folder only. Most of the 144 files that nothing loads are animation clips or kit pieces reached through a `kit/*/index.json`. Check a row with `grep -rn '<name>' src/` before taking it out.
- **A cap applied away from the loader.** `caps` reads only the source files that name the asset. A cut made in a shared module two calls away is not shown. That is why the code fixes in this pull request were found by reading the loaders. See the note's "Thrown away in code".
- **A texture painted in code.** The census reads files. A generated planet's orbit map and its detail maps, the stations' painted plates and the skins painted on a canvas are drawn in the browser, so they are not in it. The audit counts the orbit map as 512 × 256 (`src/lib/land/flight/orbitMapSize.js`). A census of those needs the page, not the disk.
- **How large a thing is on screen.** The class comes from the path, not from a measured screen size. A prop at the end of a corridor and a prop in the hand score alike.

## 2026-12-14: the skies at 2,048

The census found the world skies at 512 × 256. PMREM (three's prefilter) makes a cube a quarter of the map's width, so a mirror reflected a 128-texel face. Ten of the thirteen loaded skies have their source on Poly Haven. Each now has a 2,048 × 1,024 copy, cut from the 4K and taken on High and Ultra, which gives a 512 face.

| sky | source | 512 file | 2,048 file |
| --- | --- | ---: | ---: |
| `hq/sky/airfield` | `evening_road_01_puresky` | 332 kB | 5.01 MB |
| `hq/sky/dusk` | `kloppenheim_06_puresky` | 311 kB | 4.52 MB |
| `hq/sky/hall` | `empty_warehouse_01` | 414 kB | 6.57 MB |
| `hq/sky/midtown` | `the_sky_is_on_fire` | 383 kB | 6.00 MB |
| `hq/sky/noon` | `kloofendal_48d_partly_cloudy_puresky` | 366 kB | 5.42 MB |
| `hq/sky/pines` | `misty_pines` | 447 kB | 7.04 MB |
| `hq/sky/storm` | `kloppenheim_07_puresky` | 327 kB | 5.04 MB |
| `games/hdri/jasper` | `rogland_sunset` | 387 kB | 6.26 MB |
| `games/hdri/kaon` | `abandoned_tank_farm_05` | 370 kB | 5.98 MB |
| `games/hdri/mission` | `modern_buildings_night` | 427 kB | 6.52 MB |

Why not 4K: Poly Haven's 4K `.hdr` is 18.7 MB a sky (`evening_road_01_puresky`), about four times the 2K, for a 1,024 face. `basisu` 1.16 has no HDR mode, so KTX2 does not shrink it. The 2,048 already gives a mirror four times the texels across.

The pictures come in pairs, before (`main`) and after (this branch), at the same pose on High, at 1280 × 720 (SwiftShader: they show the look, never a frame time):

- `compound-before.jpg`, `compound-after.jpg`: the Avengers compound as it opens, under the airfield's sky. Look at the glass wing and the roofs: they take more of the sky's own pattern. From this height the change is slight.
- `spheres-before.jpg`, `spheres-after.jpg`: chrome (roughness 0.02), brushed metal (0.25) and glass (transmission 1) under Kaon's sky. Look at the background, drawn from the same map, and at the trees in the chrome.
- `chrome-close-before.jpg`, `chrome-close-after.jpg`: the chrome sphere close up under the airfield's sky. The clouds are blocks at 512 and crisp at 2,048. This is how a car's body or a window seen near will read.

Remake the material pairs with `node docs/superpowers/evidence/asset-census/skies/shot.mjs '[["spheres-before","games/hdri/kaon.hdr"],["spheres-after","games/hdri/kaon-hq.hdr"]]'` (a name with `close` in it looks close). The compound pair was shot from `vite` on each checkout at `/?quality=high#/avengers/compound` after 90 seconds. Mario 64's castle had not left its loading screen after 100 seconds in software rendering, so it has no pair.

Not done: Scranton's `hdri/office.hdr` and Albuquerque's `cc0/lab.exr` and `cc0/workshop.exr` have no source recorded. The RV's `jasper.hdr` loaders are pull request #2447's files.

## 2026-12-14, later: high definition, with a triangle target

The owner, the same day: “I dont want it low poly slop i want it so it looks high definition”. The census now holds each model to the triangles its class needs, in a new `trisTarget` column. The targets are 200,000 for a hero ship or a station, 100,000 for a ship in space or a building, 50,000 for a figure seen close, and 20,000 for a crowd figure or a prop. A model under its target scores half a point for each doubling it falls short, up to two. A coarse mesh with large maps is listed as made again in high definition, not as fixed. The table above was written again with this rule, against `main` after #2441 and #2456 had merged:

| | before | with the triangle target |
| --- | ---: | ---: |
| rows short of target | 1,497 | 1,701 |
| models made again in high definition, with PBR maps at 4K | 941 | 1,029 |
| models whose maps hold but whose mesh is too coarse | — | 190 |
| models needing PBR maps only | 146 | 47 |
| already meeting their target | 428 | 238 |

The owner settled the Rick and Morty worlds the same day: photoreal, themed by subject and design. `remake-batches-2026-12-14.json` lists the models short of target in his order, 25 a batch, each with its score, triangles and largest map. It covers the Rick and Morty figures (99), their sets and props (136) and their crowd (35), then the other on-foot casts (211). [The hand-off](../../HANDOFF-asset-fidelity.md) has their credit cost.

## 2026-12-14: the keepsakes before and after, and the space-first list

#2453 gave High and Ultra the archive's keepsakes as their full models, where they had taken the `.lo.glb` on every level. The keepsakes stand on the archive's upper galleries, 4.4 m up, where `scripts/home-inside-check.mjs` does not stand its camera. So each pair is the file on its own at one pose and light (`skies/model.html`: the hall sky's 2,048 light and a key light), the cut High fetched before against the model it fetches now. They were made with `skies/model-shot.mjs` in SwiftShader, 1280 × 720:

- `keepsake-sorting-hat-before.jpg` (5,999 triangles, 512 maps) and `keepsake-sorting-hat-after.jpg` (20,000, 1,024). The folds and the brim's edge are rounder. The change is slight at this size.
- `keepsake-owl-before.jpg` (1,400 triangles, 512) and `keepsake-owl-after.jpg` (4,000, 1,024). The head is faceted before and round after, and the feathers' pattern is sharper.

`space-first-2026-12-14.json` lists the census rows in space that miss the bar, in the owner's order of the day ("work on universe and pocket dimensions and the exterior first"; "Dont do custom planets yet"): 107 models and 3,770 credits at `scripts/lib/meshy-spec.mjs`'s floor. The six Imperial TIEs come first and are not rows here. The twenty home stations are left out, because the exteriors lane is rebuilding them in code. So are the cockpit's seated figures, which their folder files as ships. Nothing has been generated.

## 2026-12-14: each row's style

The owner's ruling on art style: "Cartoon planets stay the same remember we keep the art style for Star Wars (realistic like movies etc) and art style for Rick and Morty (a cartoon show BUT the universe and other parts are realistic, cartoon doesn't mean there isn't proper PBR textures or lighting)". The census now has a `style` column, set from the world that loads each file (`styleOf` in `scripts/lib/asset-census.mjs`, tested), so a remake asks for the right thing:

| key | what a remake asks for | rows short of target |
| --- | --- | ---: |
| `starwars` | realistic, judged against the films | 462 |
| `rickmorty` | the show's drawn design, with full PBR maps and correct material response under real light | 333 |
| `photoreal` | photoreal | 849 |
| `owner` | Mario 64, Minecraft and the Dot Matrix: the owner's to decide | 58 |

A drawn design is never a pass on the model bar. Every style still wants the triangles, the full PBR maps and no lighting painted into the colour. A file shared by a world that is the owner's to decide and one that is not (the noon sky, which the Avengers HQ and Mario 64 both use) takes the other world's style. The table was written again with the column (1,702 rows short). The cartoon planets stay as they are.
