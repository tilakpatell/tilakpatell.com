# Skinless and unrigged models on the live site, 2026-12-15

The owner, through the orchestrator: “untextured (‘skinless’) and unrigged models are one of the site’s big problems.” This audit reads every GLB committed under `public/` on `main` at `9bad14df`: 3,270 files. For each it reads the JSON chunk and the image headers, not the meshes. It looks for:

- **flat:** no maps and no vertex colour;
- **bare share:** the share of a model’s triangles drawn with no colour map, no vertex colour and no emissive map (≥ 50 % is listed);
- **tiny maps:** the largest map at 64 px or less (a palette, not a skin);
- **unbound:** a map that no material uses, or a material with a map on a primitive without UVs;
- **rig:** a skin with no `JOINTS_0`, `JOINTS_0` with no skin, a skin without inverse bind matrices, and a character or creature served with no skin.

Light cuts (`.lo`, `.lod1`, `lod/`) and far copies (`.far`, `-far`) are left out of the bare share. They are cheaper forms of a model listed by its own name; a far copy’s look is baked into vertex colour by design. 138 flagged files are referenced by the site’s source. The numbers are in `audit.json`, beside this page. The reading is folded into the asset lane’s `scripts/model-faults.mjs` once that is on `main`, so there is one check that stops skinless models coming back, not two (its first form, `scripts/model-audit.mjs`, is on the branch `claude/model-audit` at `541d558a`).

Bucket-published models (`src/data/galaxyAssets.json`, 77,533 entries, served from the R2 bucket) are not read here. They are the asset lane’s.

## Not faults

- **Transformers’ vehicle modes** (`cybertron/*-jet`, `bulkhead-car`, `ultra-magnus-foc`): a skin with no `JOINTS_0`. The vehicle mesh is rigid and the skin is the robot’s, kept for the change; nothing is bound wrong.
- **The headphones** (`universe/home/experience/headphones*`): `JOINTS_0` with no skin, a leftover attribute. It draws rigid, as it should.
- **The space creatures and the stone** (`universe/props/purrgil, ray, skitter, jelly, gem`): no maps, on purpose. `universe/meshyProps.js` paints each in its species’ colours in code (`creatureLook.js`), with a swim on its geometry. The stone is lit by its own glow.
- **The Acclamator and the Separatist core ship** (`galaxy/acclamator`, `coreship`): 88 % and 84 % of their triangles have no colour map, yet close up they read panelled and lit (`galaxy-ships-shot.mjs`, High).
- **Rick’s cruiser** (`games/meshy/cruiser.glb`): 67 % of its triangles have no colour map, but it is built a material a part. Its hull, pod and trim plates carry colour and normal maps; the plain ones are rubber, glass, bolts, cable, lamps and joints, which take flat physical values.
- **The saucer** (`games/meshy/saucer.glb`): the cruiser’s own model cut for distant traffic and the C-137 planet’s orbit ([the asset](../../../assets/cruiser.md)), 26,816 triangles with the cruiser’s 38 materials and its maps at 512. Its bare half is the same rubber, bolts and joints. It loads early (about 380 kB) and is seen a few pixels wide, so it is already the same model in a cheaper form. A Meshy retexture would replace its parts’ materials with one painted skin.
- **IOR 1,000** on 13 Sketchfab exports (`galaxy/surface/mudhorn, rancor, k2so, armorer, ig11, r5, sorganfern`, `sketchfab/cactus, watertower`, `wardrobe/portalgun`): the exporter’s value. Removing it and its specular extension changed the Mudhorn, the Rancor and K-2SO by almost nothing in a render, because their specular maps already hold it down. Left as it is.

## The table

“Fixed by” names who fixes it: this lane (models), the asset lane (the game’s bucket), or the lane of the world that draws it.

| model | textures | rig | fixed by |
| --- | --- | --- | --- |
| `galaxy/bwing.glb`, `galaxy/shuttle.glb` | none (100 % bare) | – | models: fixed, retextured in place (`claude/space-three`, on merge train 10) |
| `galaxy/gunboat.glb` | none | – | models: fixed on `claude/gunboat-hd` (Meshy’s paint on the whole mesh, its lamps kept); the bucket has no Xg-1 |
| `galaxy/pickups.glb` | 32 px palette | – | models: fixed on `claude/gunboat-hd` (each kind painted, put back in its node); the bucket has none |
| `universe/peoples/*` (seven: `biped`, `floater`, `swarm` and four ships) | 32 px palette | the three creatures skinned, eight clips | models: fixed on `claude/peoples-made`, the five peoples made with Meshy (rigged where they walk) in place of the stand-ins; not drawn anywhere yet (the living cast’s lane C) |
| `galaxy/bf2017/fx/debris.*`, `fx/force.push.glb` | none | – | asset lane |
| `galaxy/bf2017/levels/hoth/horizon/*` (19 cells) | 50–100 % bare | – | asset lane |
| `galaxy/surface/hothgenerator`, `dockingbay`, `sandcrawler`, `solarsailer` | none, or 99 % bare | – | asset lane if the bucket has the game’s; else models |
| `galaxy/surface/krayt.glb` | normal, roughness and occlusion, **no colour map**: a museum’s blue whale scan | – | asset lane, else models |
| `galaxy/surface/gonk`, `jawa`, `padme`, `mudhorn` | half bare (50–62 %) | – | asset lane, else models |
| `galaxy/crew/dex.glb`, `galaxy/crew/jabba.glb` | 1,024 | **none** | living cast’s lane (rig) |
| `hogwarts/creatures/dementor.glb`, `norris.glb` | 1,024 | **none** | Hogwarts lane (rig) |
| `hogwarts/props/willow*`, `hogwarts/hall/hourglass*` | none | – | Hogwarts lane |
| `cybertron/predaking*`, `dreadwing-jet*` | none | Predaking skinned | Cybertron lane |
| `cybertron/soundwave-tfp*` (32 px), `truck-tfp*` (64), `vehicon*` (64) | palette | skinned | Cybertron lane |
| `sketchfab/minas-tirith`, `orthanc` | none | – | Middle-earth lane |
| `kit/farm/*` (cow, horse, llama, pig, pug, sheep, zebra) | none | skinned, 2–6 clips | the lane of the world that draws them (Middle-earth’s road) |
| `dickansh/diya*`, `dickansh/terrace/cooler` | none, or 74 % bare | – | Dickansh’s lane |
| `games/kenney/*` (21), `games/models/*-far` (6), `quaternius/props/*`, `kit/street/*`, `kit/space/*` (22, 32 px) | none, or a 32 px palette | the four `kit/space` mechs skinned | the lanes of the games and worlds that draw them |
| `sketchfab/tumbleweed`, `earth-plane` | none, or 76 % bare | – | their worlds’ lanes |
| `mario64/*` (coin, king, oneup, star, toad, tree) | none | – | the owner: Mario 64’s look is undecided (`docs/health/RULES.md`, “Art style”) |

Not read here: whether a skinned model’s bind pose is right. That needs the model drawn in its rest pose and is not part of a header read. The rigged characters the site draws are bucket models from the 2017 game, which are the asset lane’s.
