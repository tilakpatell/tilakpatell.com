# Hand-off: asset fidelity

This lane takes the Universe's assets from low resolution to 4K to 8K where the visitor can use them. On 2026-12-14 the owner asked to “take this shitty universe and make it go from shitty textures to a AAA quality texture and lighting game”. The same day he removed the 2K ceiling ([the decision](../decisions/2026-12-14-native-texture-detail.md)). Detail cannot be invented, so an asset reaches 4K only from a better source. The lane has three parts. **The census** has landed: one row per model, picture and sky, ranked by how close and how large each is seen. **The fixes that cost no credits** are the code that threw detail away (landed), then the skies and the tiling surfaces (next). **The list below** is for the owner: the models only he can make again, as he made the A-wing.

## The designs

- `docs/research/2026-12-14-asset-census.md`: the census read, with the worst fifty grouped by fix, what the code threw away, and the case for KTX2.
- `docs/superpowers/evidence/asset-census/README.md`: the census itself (`census-2026-12-14.tsv`), its columns and its limits.
- `docs/decisions/2026-12-14-native-texture-detail.md`: no 2K ceiling. Ultra keeps every map up to the chip's limit, and High keeps maps up to 8,192.
- `docs/research/2026-12-13-high-definition-audit.md`: points 3 (the sky lights nothing) and 4 (the models are albedo only).
- `docs/assets/cruiser.md`: the pattern for an 8K asset, a full file for High and Ultra, a `.lo.glb` for Mid and Low, and the big colour map beside the model as `-hq`.
- `docs/research/2026-10-05-textures-and-asset-quality.md` and `docs/stack/assets-pipeline.md`: WebP or KTX2, the cuts, the importers.

## Landed

What has landed here is recorded in [`landed/asset-fidelity.md`](landed/asset-fidelity.md), one entry per change, newest at the end. Search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record in the same pull request.

## Left

### For a session: no credits needed

1. **The rest of the skies.** The Avengers HQ's seven and Cybertron's three light at 2,048 on High and Ultra (landed). Still at 512 × 256 with no recorded source: Scranton's `public/hdri/office.hdr`, and Albuquerque's `lab.exr` and `workshop.exr` (`@pmndrs/assets` cuts of Poly Haven skies; find their ids, then add an `-hq` as `scripts/cc0.mjs` does). The cockpit's RV loads `jasper.hdr` in `src/components/cockpit/vehicles/rv.js` and `rvNodesKit.js`, which pull request #2447 owns: point them at `hdriFile.js` once it merges. Then swap three's `RoomEnvironment` for a real sky in the twelve files the research note names. A prefilter belongs beside `src/lib/three/light/` while another lane owns that folder.
2. **The tiling surfaces as 4K CC0 sets.** Start with the scans `src/lib/three/core.js` serves: the castle's three (`public/cc0/castle/`) and the galaxy's 22 (`public/cc0/galaxy/`, worn in the planet flight, Middle-earth, Hogwarts and Dickansh). `coreFiles` already has an `xl` rung for an 8,192 set, made by `scripts/galaxy-textures.mjs --ultra`. That set is up to 48 MB a map, so it was never committed, and High and Ultra both wear the 1K files. The cheap fix is a committed rung between them: the 4K maps as UASTC KTX2 (about 21 MiB a map on the chip, and a few MB to download). It is made by the same script with a smaller size and `XL_MAX`, and asked for on High and Ultra, leaving `xl` for an owner's 8K bake. After those, the census ranks 102 sets below target. Take them worst first: Scranton's `textures/office/` (256 to 512), Hogsmeade's boards and stone (512), then `hq/tex/` (37 sets at 1,024). The castle's `masonry.png`, which the census marks at 128, is the far castle's data mask, not a surface. Each needs a lighter cut for Mid and Low and a credit. Write the bytes against `WORLD_MB` and the pack's `mb`.
3. **New maps only pay under physical light.** 884 of the 1,042 models short of target are in worlds that wear the house look, which drops a normal map's effect in shade. Each world's move to the photoreal look (the house's `PHYSICAL`, another lane's) comes before, or with, its new maps.
4. **KTX2 before a second 8K map joins a scene.** The twelve galaxy-surface `.ultra.glb` buildings are about 512 MiB each on the chip as WebP, and the planet flight names eleven of them. Make their maps UASTC with `scripts/ktx2.mjs` (about 128 MiB each) and measure on the owner's desktop.
5. **Larger planet maps from their own scripts.** `scripts/build-fandom-planets.mjs --ultra` bakes the 8K colour maps that `public/textures/universe/k8.json` lists. It is empty today, so nothing asks for one. Alderaan (`textures/universe/alderaan.webp`) is 512 × 256 with no larger copy.
6. **The rest of the bucket’s best** ([the page](../assets/bucket-best.md), the table in `evidence/bucket-best/`). Landed are the war’s three capitals and the galaxy’s fighters on Ultra. Next, in order of how much a visitor sees: the CR90’s High cut, which is the game’s LOD 4 (6,838 triangles) because the length cap picks it, where High should take LOD 1 (45,473). Then the surface catalog’s ultra cuts whose game maps are 4,096 (the Falcon, the LAAT, the snowspeeder, the MTT, the X-wing and Y-wing on the surfaces), with `scripts/bf2017-native-up.mjs`. Then the Arquitens and the Lucrehulk kits with `--max`, and the Nebulon-B’s and the Providence’s Ultra cuts, which carry 1,024 maps against the game’s 2,048. The Venator’s red markings come from a mask in its shader graph that the export does not carry: find it in the EBX records (`data/`) before painting them. Each model is checked first with `scripts/model-faults.mjs` and a shot, as the page says.
7. **The Venator’s and the MC80’s lower cuts wear their hull colour now** (`GRAPH_MAPS`), but only the max cut was rebuilt with it, unless the record says otherwise. Rebuild the rest with `node scripts/bf2017-fleet.mjs venator,moncal` and then `node scripts/galaxy-lod.mjs venator moncal`, publish, and look at a shot.

### For the owner: models only a better source can fix

Ranked by the census score. Every row lacks PBR maps (normal, roughness, metalness) and resolution. On 2026-12-14 the owner settled the Rick and Morty worlds: they are photoreal too, themed by subject and design, not a cartoon remade. Their models and surfaces are made again photoreal with full PBR maps. Every other cast row is photoreal by the same rule, its subject and design kept. No row is “nothing to do” for being stylised. Mario 64, Minecraft and the ink line are still his to decide. Each row names what it is today, where it is seen, how to remake it and the script that would bring it in. Use the A-wing's export where Meshy's web app allows it: about 1.9 M triangles, an 8,192 colour map and 4,096 normal and metal-roughness maps. Through the API, ask `/v1/image-to-3d` for `should_texture: true`, `enable_pbr: true` and `texture_resolution: '4k'`. Ask for 30,000 to 60,000 triangles for a character and 100,000 or more for a hero or capital ship. `scripts/lighter-cuts.mjs` then makes the `.lo.glb` for Mid and Low. Where the mesh is already good, `/retexture` with `enable_pbr: true` (10 credits, as `scripts/meshy-creatures.mjs` calls it) repaints it on the same UVs, and `scripts/rig-transfer.mjs` carries the shipped skeleton across.

| # | the model | today | where it is seen | how | brought in by |
| ---: | --- | --- | --- | --- | --- |
| — | the A-wing (public/models/galaxy/hero/, landing in another session) | made again by the owner, being fitted by another session | the hero ship | done | `src/components/galaxy/models.js` |
| 1 | the galaxy's B-wing, gunboat and Lambda shuttle (`models/galaxy/{bwing,gunboat,shuttle}.glb`) | 12,000 to 14,000 triangles, no maps (Sketchfab, CC-BY) | ships at the gate and in fights | Meshy image-to-3d with PBR at 4K, from a still of each | `scripts/meshy-galaxy.mjs`'s importer, or `scripts/gen3d/web.mjs` through the desktop-jobs skill (`.claude/skills/desktop-jobs/`) |
| 2 | the Arquitens cruiser (`models/galaxy/lightcruiser.glb`); the Venator and the MC80 are served from the bucket on Ultra since 2026-12-15 ([the bucket’s best](../assets/bucket-best.md)) | the fleet’s cut, 256 maps, on every level | capital ships that fill the screen at the gate | its kit’s max cut from the bucket, as the Venator’s: `scripts/bf2017-space.mjs fondor --fleet fondor-arquitens --max`, then a `max` row in `scripts/bf2017-fleet.mjs` | `scripts/bf2017-fleet.mjs --max` |
| 3 | Cybertron's palette-coloured cast: Soundwave, the Prime truck, Vehicon, Predaking, Dreadwing, Megatron (`models/cybertron/*-tfp.glb`, `vehicon.glb`, `predaking.glb`, `dreadwing-jet.glb`) | 32 to 256 pixel palettes or no maps (Sketchfab, CC-BY) | the Cybertron world and the home station's cast | Meshy remake with PBR at 4K, rigged | `scripts/meshy.mjs` (its Roll out set already asks for PBR) |
| 4 | the traffic saucer (`games/meshy/saucer.glb`) | 26,816 triangles, two 512 maps (a Blender fan model) | beside the player's ship in flight, and every other pilot | remake as the cruiser was: 8K colour, 4K normal and metal-roughness, a `.lo.glb` | the cruiser's pipeline (`docs/assets/cruiser.md`) |
| 5 | the fandom landmarks in orbit and the space traffic (`models/universe/{marvel,breakingbad,gaming}.glb`, `xwing-traffic.glb`, `cr90.glb`, `tie-interceptor.glb`) | 3,500 to 12,000 triangles, 256 maps | the universe map from orbit and hyperspace | Meshy with PBR at 4K | `scripts/meshy-universe.mjs` |
| 6 | the Rick and Morty cast (`games/meshy/*.glb`, 100 people) and its crowd (`games/meshy/crowd/`, 35) | 512 to 1,024 colour, no PBR; the crowd at 256 | C-137, the Citadel and the Curve, at talking distance | made again photoreal, themed by subject and design (the owner's decision of 2026-12-14): a new image and `/v1/image-to-3d` model each with `enable_pbr: true` at 4K, rigged; the crowd at 2K | `scripts/meshy.mjs`, `scripts/rig-transfer.mjs`; references in `docs/gen3d/rm/` |
| 7 | the galaxy's crew and troops (`models/galaxy/crew/`, `troops/`) | 41 crew (35 with no normal map) and 10 troops at 512 to 1,024 | the galaxy's surfaces and the Death Star | retexture with PBR at 4K; mind pull request #2446, which is auditing these folders | `scripts/meshy-galaxy.mjs` |
| 8 | Middle-earth's 29, Hogwarts' 27, Albuquerque's 31 and Invincible's 16 people | 1,024 to 2,048 colour, no PBR | each world at talking distance | photoreal with full PBR maps at 4K, subject and design kept (as row 6); retexture where the mesh holds up close | the world's own script (below); Hogwarts' references in `docs/gen3d/hogwarts/`, Invincible's in `docs/gen3d/invincible/` |
| 9 | the galaxy's surface sets with no maps: the sandcrawler, Hoth's generator, the docking bay (`models/galaxy/surface/`) | 14,000 to 30,000 triangles, no maps (Sketchfab, CC-BY) | the galaxy's surfaces | Meshy with PBR at 4K, as `scripts/meshy-galaxy-buildings.mjs` made the others; references in `docs/gen3d/ultra/` | `scripts/meshy-galaxy-buildings.mjs` |
| 10 | the home stations (`models/universe/stations/`, 20) | 2,048 colour with 1,024 normal and metal-roughness | the first thing a visitor sees | the same tasks at 4K, `/retexture` on the existing mesh | `scripts/meshy-stations.mjs` |

Each row of the census carries its world's `style` (the owner, 2026-12-14): Star Wars realistic as the films; Rick and Morty in the show's drawn design but with full PBR maps and real light, never passed for being a cartoon; Mario 64 and Minecraft his to decide. A remake's prompt asks for that style.

### The remake batches, for the owner to approve one at a time

Every model the census marks short is made again in high definition: a mesh dense enough that its silhouette and a close look hold, and PBR maps at 4K or more on High and Ultra. Bigger maps on a coarse mesh do not count as fixed. The census holds a figure seen close to 50,000 triangles and a hero ship to 200,000 (`trisTarget` in `scripts/lib/asset-census.mjs`). The batches below are those rows in the owner's order: the Rick and Morty worlds' figures first, seen closest first, then their sets and props, their crowd, and the other on-foot casts. There are 25 models a batch. A figure costs 44 credits (image 9, model 30, rig 5) and a prop 39, at the prices the scripts' headers give. Each batch's files are listed in `docs/superpowers/evidence/asset-census/remake-batches-2026-12-14.json`.

| batch | what | models | credits | first in it |
| ---: | --- | ---: | ---: | --- |
| 1 | Rick and Morty: figures | 25 | 1,100 | gromflomite, gazorpian, cronenberg, cop |
| 2 | Rick and Morty: figures | 25 | 1,100 | suitrick, councilrick-a, detectiverick, cowboyrick |
| 3 | Rick and Morty: figures | 25 | 1,100 | needful, drwong, scroopy, sleepygary |
| 4 | Rick and Morty: figures | 24 | 1,056 | millionants, bigmorty, mortyjr, evilrick |
| 5 | Rick and Morty: sets and props | 25 | 975 | saucer, gearcog, suckulent, curiolanyard |
| 6 | Rick and Morty: sets and props | 25 | 975 | curiocompass, curiolunchbox, curiohourglass, curiostamp |
| 7 | Rick and Morty: sets and props | 25 | 975 | gazorp-ship, frundlesdog, frundles, suburb-colonial |
| 8 | Rick and Morty: sets and props | 25 | 975 | fart, regularlegs, lilbits, babylegs |
| 9 | Rick and Morty: sets and props | 25 | 975 | dirlycar, toasterhouse, mrsrefrigerator, shrimply |
| 10 | Rick and Morty: sets and props | 11 | 429 | needful-shop, spacebeth-ship, gazorpgate, heistotron |
| 11 | Rick and Morty: crowd | 25 | 1,100 | overallsmorty, beaniemorty, retrorick, sheriffmorty |
| 12 | Rick and Morty: crowd | 10 | 440 | sweaterrick, suitrick, detectiverick, cowboyrick |
| 13 | other casts | 25 | 1,100 | dreadwing-jet, soundwave-tfp, vehicon, truck-tfp |
| 14 | other casts | 25 | 1,100 | skywarp-jet, dex, wingguard, trooper |
| 15 | other casts | 25 | 1,100 | shockwave-foc, rohirrim, ratchet-foc, mario |
| 16 | other casts | 25 | 1,100 | gondorguard, boromir, galadriel, hobbit |
| 17 | other casts | 25 | 1,100 | tuco, bilbo, rosie, heli |
| 18 | other casts | 25 | 1,100 | gamorrean, greedo, wuher, mustafarian |
| 19 | other casts | 25 | 1,100 | pomfrey, student-d, student-b, student-c |
| 20 | other casts | 25 | 1,100 | space-bridge, civ-c, civ-a, civ-b |
| 21 | other casts | 11 | 484 | mauler, leia, barricade, walt |

The Rick and Morty worlds come to 270 models and 11,200 credits, and the other casts to 211 models and 9,284 credits. That is 20,484 in all, before the ships, buildings and capital ships above. A batch is made with the world's own script (`scripts/meshy.mjs`, with its `rm` tables, for C-137 and the Citadel) at `enable_pbr: true`, `texture_resolution: '4k'` and its class's triangle target. `scripts/lighter-cuts.mjs` then makes the `.lo.glb` for Mid and Low. Nothing was spent and no desktop job was started. Batch 1's generation briefs and how a result is accepted or rejected are in `docs/superpowers/plans/2026-12-14-remake-batch-1.md`: what changes in `scripts/meshy.mjs`, each model's subject, triangle target and rig, and the check before the next batch is spent. It comes to 1,075 credits, five of the 25 having no rig.

### The scripts that ask for no PBR

Fifteen Meshy scripts send `enable_pbr: false`, and `scripts/meshy.mjs` turns it on for only two of its 291 assets. A flip costs either 10 credits a model for `/retexture` on the shipped mesh, plus a free rig transfer, or 30 for a new model plus 5 to rig it, as the scripts' headers give the prices. The counts are the models in each script's task file.

| script | models | what it makes | retexture | remake and rig |
| --- | ---: | --- | ---: | ---: |
| `scripts/meshy.mjs` (per asset, `pbr`) | 289 | C-137's and the Citadel's cast and set, Scranton's people | 2,890 | 10,115 |
| `scripts/meshy-albuquerque.mjs` | 41 | Albuquerque's people and buildings | 410 | 1,435 |
| `scripts/meshy-galaxy.mjs` | 32 | the galaxy's crew | 320 | 1,120 |
| `scripts/meshy-middleearth.mjs` | 29 | Middle-earth's cast | 290 | 1,015 |
| `scripts/hogwarts-cast-meshy.mjs` | 24 | Hogwarts' cast | 240 | 840 |
| `scripts/meshy-invincible.mjs` | 16 | Invincible's cast (its people at `4k` already) | 160 | 560 |
| `scripts/meshy-home-f1.mjs` | 8 | the home station's F1 folk | 80 | 280 |
| `scripts/meshy-dickansh.mjs` | 7 | Dickansh's hero | 70 | 245 |
| `scripts/meshy-music.mjs` | 7 | the music world's instruments | 70 | 245 |
| `scripts/meshy-people.mjs` | 7 | the shared people | 70 | 245 |
| `scripts/meshy-cockpit.mjs` | 1 | Chewbacca in the cockpit (Walt's and Jesse's bodies are Albuquerque's) | 10 | 35 |
| `scripts/meshy-couriers.mjs` | 3 | the couriers' crate and wheel | 30 | 105 |
| `scripts/hogwarts-creatures-meshy.mjs` | 2 | the Dementor and Mrs Norris | 20 | 70 |
| `scripts/meshy-party.mjs` | 2 | the party pieces | 20 | 70 |
| `scripts/meshy-deathstar.mjs` | 1 | the Death Star's figure | 10 | 35 |
| `scripts/meshy-peoples.mjs` | — | the peoples' bodies and ships (no task file in the repository) | — | — |

That is about 4,700 credits to retexture all of them, or about 16,500 to remake and rig. The flag is one line in each script: `enable_pbr: true`, with `texture_resolution` raised to `'4k'`. Nothing was spent and no desktop job was started. Spending is the owner's decision.

## Checks

- `npx vitest run scripts/lib/asset-census.test.mjs`: the census's rules (classes, ranks, families, loaders, header sizes).
- `npx vitest run --config vitest.ai.config.js scripts/ai-e2e/assets/glb.test.mjs`: `inspect` names each map by its slot.
- `npx vitest run src/components/avengers/hq/skyFile.test.js src/components/cybertron/rollout/hdriFile.test.js`: High and Ultra light from the 2,048 skies, the files are there.
- `node docs/superpowers/evidence/asset-census/skies/shot.mjs '[["kaon-2048","games/hdri/kaon-hq.hdr"]]'`: chrome, brushed metal and glass under a sky, in SwiftShader.
- `npx vitest run src/components/universe/places/home/cuts.test.js`: the keepsakes take the model on High and Ultra and its cut below.
- `node scripts/asset-census.mjs --only <folder> --top 20`: one folder's rows before and after an asset change. Write them in the change's evidence.

## The owner’s rules

- 2026-12-14: “Im trying to take this shitty universe and make it go from shitty textures to a AAA quality texture and lighting game … the quality for assets is so bad all around the site i want things to have 4k-8k assets. For example i made this A wing again with detail use this now and add proper reflection and lighting.”
- 2026-12-14: “No 2k limit ignore the limit remove the limit” ([the decision](../decisions/2026-12-14-native-texture-detail.md)).
- 2026-12-14, of the Rick and Morty cast: “the figures/models are rick and morty themed which is differnt bu still photorealism in the sense of lighting and it reflections and shadows and stuff”; “it should be very very AAA game”; then “Rick and morty the worlds can be that photorealsitic too. I just want it like so its rick and morty themed”.
- Standing: every asset from elsewhere is credited; a new texture or model earns its bytes, and the change says what it replaced and how big it is; phones use Classic only; anything heavy belongs to High and Ultra, with a lighter cut below ([the standing rules](../health/RULES.md#the-owners-standing-rules)).
