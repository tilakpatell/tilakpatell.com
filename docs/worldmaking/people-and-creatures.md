# People and creatures

Part of [making a world](README.md). Held by Tatooine's people builder, who writes it as the work is done. The people, aliens, droids and animals that stand and walk on the world's ground: what each is made from, its true size beside a 1.8 m person, the tool that made it, its cuts, and how it is handed on to be rigged and placed.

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

**Meshy and Tripo, judged on the same picture.** For the first body of each kind, the one lifted picture goes to both: Meshy's image to 3D (`latest`, 300k triangles, 8K PBR, remeshed) and Tripo's (HD v3.5, detailed geometry, 300k faces, extreme 8K PBR textures, lighting removed). Both are scaled to the same true size and drawn side by side, whole and at 100%, with their triangles, maps, credits and minutes. The winner makes the rest of that kind.

## What comes out

Each body in five cuts of one source: Ultra (300k triangles, 8,192 maps), High (120k, 4,096), Mid (60k, 2,048), Low (20k, 1,024) and a crowd cut (5k, 512) for the far third of a herd or a camp. Metres, Y up, facing +Z, feet on y = 0, transforms applied ([`SCALE.md`](../health/SCALE.md)). Large files go to the bucket under `tatooine-people/`, never to git.

## How it is handed on

One line on the coordination issue moves each model (the orchestrator's decision, #3001 comment 7800292138): `MODEL · <name> · body ready` (this builder, once the Tatooine manager has judged it) → `rigged` (the saber and rigging lane) → `ready to place` (the Tatooine manager) → `placed`; `sent back` with the reason at any step. The people builder's STATE comment holds the one table of the whole cast.

## How it is checked

- Its size: `node scripts/scale-check.mjs <file>` against its row.
- Its picture: three views in neutral light (`node scripts/glb-shot.mjs`), and 100% crops beside the reference, judged by the Tatooine manager.

## What was there before, and what was wrong (17 December 2026)

Three sets of animal bodies stood on `main`: the galaxy surface's (512 maps, 10k triangles, all but the bantha static), the 2017 game's bantha and dewback (the right design, a clean skeleton and clips, 1,024 maps), and generated ones (`public/models/gen3d/tatooine-*`: 4K maps and 300k triangles, but every one fitted to 1.9 m on its longest side, so the bantha stood 1.33 m tall against its true 2.5 m, and the dewback was a generic lizard). The generated aliens in `public/models/galaxy/crew/` carry one colour map and a centimetre rig with its 0.01 left on the root. The audit's pictures and verdicts are in the coordination issue (comment 7801505190).

## How long it took, and what failed

Written as the first pairs are made.
