# People and creatures

Part of [making a world](README.md). Held by Tatooine's people builder (branch `claude/tatooine-people`), who writes it as the work is done. The people, aliens, droids and animals that stand and walk on the world's ground, the crew on foot and the ship on the ground: what each is made from, its true size beside a 1.8 m person, the tool that made it, its cuts, and how it is handed on to be rigged and placed. They are published to `life/<name>/` at `/World/Life/<name>`, with the `people` and `ship` shots; until they are there, the stage stands a 1.8 m person in every shot for scale ([assembly](assembly.md)).

## What goes in

- **The cast and its true sizes**: `scripts/houdini/world/recipes/tatooine/people.json`, one row a model: its kind (humanoid, creature, droid), its size in metres and what that measures (`h` height, `l` length, `w` span), the page the figure comes from, and the picture it is made from (`ref`, a reference picture lifted onto a plain background) or the words a picture is drawn from (`prompt`). A row with `keep` is a body already good enough, kept as it is.
- **Reference pictures** in `lab/refs/people/<page>/` (git-ignored, never shipped): Wookieepedia's pictures, fetched through `static.wikia.nocookie.net`; the sizes from its infoboxes, read through `starwars.archivum.wiki` (the fandom site itself refuses scripts).
- **A body is made for rigging**: one figure alone, in its rest pose (a person in an A-pose with empty hands, an animal standing square with no rider or gear), so nothing is fused to it that a rig would tear. Gear, saddles and weapons are their own models.

## The tool

```
node --env-file=<main checkout>/.env.local scripts/houdini/world/people/meshy.mjs balance
node --env-file=<main checkout>/.env.local scripts/houdini/world/people/meshy.mjs lift tusken bantha     # reference → picture in rest pose (~9 credits)
node --env-file=<main checkout>/.env.local scripts/houdini/world/people/meshy.mjs image settler          # words → picture (~6)
node --env-file=<main checkout>/.env.local scripts/houdini/world/people/meshy.mjs model tusken bantha    # picture → model, 300k triangles, 8K PBR
```

The rules are `scripts/houdini/world/people/cast.mjs` (tested beside it): the prompts (never naming the films, never asking for lettering), and the five cuts of a body. Meshy's task ids are kept in `people/tasks.json`, Tripo's in `people/tripo-tasks.json`, so nothing is paid for twice.

**Where the 2017 game has the thing, it is the start** (the characters and models manager, 7802094675). Its bodies are read from `C:\Users\tilak\Downloads\BF2_Extract\web\models\characters\`, their maps from `D:\BF2_Assets` (`masters`, and `derived/textures` for the rebuilt normals and occlusion-roughness-metal maps), and nothing in those folders is changed:

```
node scripts/houdini/world/people/game.mjs <path under characters/, no .glb> lab/people/game/<name>.glb   # one part, every map embedded at its fullest copy
node scripts/houdini/world/people/dress.mjs <out.glb> <head.glb> <hair.glb> <shirt.glb> …                # parts on one 248-joint skeleton, matched by joint name
node scripts/houdini/world/people/bake.mjs <dressed.glb> <out.glb> scripts/houdini/world/recipes/tatooine/farmer.json
```

The baked body is published for the stage by `publish_usd.py` (Blender 5.2, run through `people/blender.ps1` and the shared queue): it drops anything not skinned (the baked GLB carries a stray sphere), turns each upper arm from the game's T-pose to hang 72 degrees below level, bakes the pose and drops the skeleton, scales to 1.80 m with the soles on the origin and the face to +Z, and writes `models/<name>/<version>/` with UsdPreviewSurface and MaterialX materials on the baked maps, `meta.json` and `credit.json` (`--swap` moves the pointer). `lookdev.py` (hython) renders it beside the grey scale figure on plain sand under a published sky rig and develops the frame with tat-weather's `camera.develop_frame`. Its `--person` takes a comma list, shown side by side 1.5 m apart, and `<file>@<frame>` shows an animated file at that frame (a layer offset on the reference, since husk renders time code 1).

`publish_walk.py` (Blender) puts one of the game's human clips (they share the body's 248-joint skeleton) on the baked body and writes `models/<name>/<version>/<name>_walk.usd` as UsdSkel, with the root travel taken out so the body walks on the spot; the speed and stride go into `meta.json` under `clips.walk`, so placement moves the prim. Blender 5 keeps an action's curves only in its channelbags, so the script picks the clip's slot by counting pose-bone curves there, and it refuses to write a walk whose foot does not move or whose USD has no animated joint rotations. The townsfolk variants (`recipes/tatooine/townsfolk.json`) are dressed, baked and published the same way as `models/person_townsfolk_{a,b,c}`.

A person's parts (heads, hair, shirts, vests, trousers, boots, hands) are all bound to the same 248-joint skeleton in the same rest pose, so dressing is merging them and letting every skin share the first part's joints. Each part keeps its own meshes and named materials, so the eyes, teeth and loose cloth stay separate and the weathering tool finds each material by name. The game's maps stop at 2,048 even in the masters, so `bake.mjs` raises them to 4,096 (8,192 for a face) by baking in what the game's shader layered on at run time: the detail normal and smoothness that `materials.jsonl` names, one of three slices per texel by the AOSlice map's green channel, at its `Detail_Tiling`. Where the game laid no detail (tiling 0), the recipe names one of the game's own single detail maps. Each garment is then recoloured for the desert, keeping the game's own light and shade; dust is laid where the wear mask and the creases put it; and skin gets pores and is held to a skin roughness. The game's three whole Mos Eisley civilians (`npc/humans/civ_moseisley_0*`) are crowd bodies, at 6,000 to 8,000 triangles with one 512 map bound to the wrong atlas, so the crowd cut is all they serve.

**Meshy and Tripo, judged on the same picture.** For the first body of each kind, the one lifted picture goes to both: Meshy's image to 3D (`latest`, 300k triangles, 8K PBR, remeshed) and Tripo's (HD v3.5, detailed geometry, 300k faces, extreme 8K PBR textures, lighting removed). Both are scaled to the same true size and drawn side by side, whole and at 100%, with their triangles, maps, credits and minutes. The winner makes the rest of that kind.

## What comes out

Each body in five cuts of one source: Ultra (300k triangles, 8,192 maps), High (120k, 4,096), Mid (60k, 2,048), Low (20k, 1,024) and a crowd cut (5k, 512) for the far third of a herd or a camp. Metres, Y up, facing +Z, feet on y = 0, transforms applied ([`SCALE.md`](../health/SCALE.md)). Large files go to the bucket under `tatooine-people/`, never to git.

## How it is handed on

One line on the coordination issue moves each model (the orchestrator's decision, #3001 comment 7800292138): `MODEL · <name> · body ready` (this builder, once the Tatooine manager has judged it) → `rigged` (the saber and rigging lane) → `ready to place` (the Tatooine manager) → `placed`; `sent back` with the reason at any step. The people builder's STATE comment holds the one table of the whole cast.

## How it is checked

- Its size: `node scripts/scale-check.mjs <file>` against its row.
- Its picture: three views in neutral light (`node scripts/glb-shot.mjs`), and 100% crops beside the reference, judged by the Tatooine manager.

### Mos Eisley seats in W001

`python scripts/houdini/world/people/w001_crowd.py MASTER OUTPUT` uses OpenUSD, NumPy and SciPy to seat supplied actors along the pinned town plan. It samples the authored street and town quads at each footprint, keeps the road centre clear, and tests the camera-to-body sightline against composed ground and object bounds. The result is `crowd.usda` and its source and placement record, `placement.json`. Sublayer the crowd inside the flat regional or inhabited composition. [W001 results](../superpowers/landed/living-cast/2026-12-18-mos-eisley-w001-actor-seats.md).

`python scripts/houdini/world/people/w001_production_crowd.py MASTER OUTPUT` targets the pinned curved r002 composition. It samples composed Town and Land terrain in the Town tangent frame and checks each actor against the F481 descent endpoint and its matching inhabited street camera. Apply this layer inside r002 regional in place of the flat crowd layer. [Production street results](../superpowers/landed/living-cast/2026-12-18-mos-eisley-w001-production-seats.md).

## What was there before, and what was wrong (17 December 2026)

Three sets of animal bodies stood on `main`: the galaxy surface's (512 maps, 10k triangles, all but the bantha static), the 2017 game's bantha and dewback (the right design, a clean skeleton and clips, 1,024 maps), and generated ones (`public/models/gen3d/tatooine-*`: 4K maps and 300k triangles, but every one fitted to 1.9 m on its longest side, so the bantha stood 1.33 m tall against its true 2.5 m, and the dewback was a generic lizard). The generated aliens in `public/models/galaxy/crew/` carry one colour map and a centimetre rig with its 0.01 left on the root. The audit's pictures and verdicts are in the coordination issue (comment 7801505190).

## How long it took, and what failed

- **The pair (17 December):** each model took about 2.5 minutes in either tool. Meshy cost 9 credits for the lifted picture and 35 for the model; Tripo's tools show no cost. Both give one material with an 8K colour map and 4K normal and metal-roughness maps, and no occlusion. Tripo's GLB comes about 1 m tall, compressed (meshopt) and quantized, and turned as the picture's camera was. So `ground.mjs` dequantizes first, then finds the heading from the footprint (`heading.mjs`: an animal's long axis to +Z). Turned without the dequantize, the model draws black. Note that `grounded()` takes its yaw in radians. Judged in #3001 (comment 7802525353): Tripo won both, by a little on the Tusken and clearly on the bantha's coat.
- **The first farmer (17 December):** baking the 8K face took 3 to 5 minutes, and each 4K garment 10 to 70 seconds, at below-normal priority with 4 threads.
