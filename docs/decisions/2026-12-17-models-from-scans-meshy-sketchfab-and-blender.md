# A world's models come from scans, Meshy, Sketchfab, Houdini and Blender

## Context

Until now a new model came from the owner's desktop: `scripts/gen3d`, the GPU worker that turns words or a picture into a GLB ([the desktop has a worker](2026-12-15-the-desktop-has-a-worker.md)). The house style named Meshy and CC0 kits beside it ([the house style](2026-12-06-the-house-style.md), "Models first").

Tatooine's master world is made at 3840 x 2160 in Houdini before anything is cut for the web (`C:\Users\tilak\tatooine-master\PLAN.md`). At that size a generated model fails on its own: rocks come out as round lumps, buildings as soft toys, and nothing has its true size, thickness, broken edges or wear. The owner, 17 December: "use meshy or sketchfab or blender to generate 4-8k models and stuff", and "make everything photorealistic and textures have depth ... Also that the models are taken and built and placed."

## Decision

A world's model comes from whichever source is best for that thing, in this order:

1. **A scan**, for anything natural: Poly Haven (CC0) or Sketchfab scans under CC0 or CC BY.
2. **Houdini**, for what a recipe can make better than a scan: rocks broken out of their own bed with Boolean Fracture along its joints and partings, so stone and wall match (`scripts/houdini/world/models/rocks.py`).
3. **Meshy or Tripo**, for a shape nobody has scanned. Read the credit balance before a batch, and report what each batch costs. (The owner, 17 December: "There's Tripo and meshy as well tripo is getting set up".)
4. **Blender**, for buildings and machines, and to finish every model whatever its source (`scripts/houdini/world/models/finish.py`): the low model, maps baked from the high one, wear with a cause, the USD for Houdini and the clean source for the web.

`scripts/gen3d` stays one source among these, not the only one. Every model's folder carries a `credit.json`: source, author, licence, link and what was changed.

## Consequences

- One door for every world: the recipe (`scripts/houdini/world/recipes/<world>/models.json`) names each model's source and numbers, and the scripts under `scripts/houdini/world/models/` take it from source to a finished folder. The next planet's models go through the same door with their own recipe.
- Meshy costs credits. A batch that would use more than a quarter of what is left waits for the manager's word.
- A CC BY model carries its author's name wherever it is shown, as `src/data/modelCredits.json` already does for the web.
- A model made from a film still is the film's: its pictures stay out of git and off the bucket, as before.

## Revisit when

A source makes better models than these for a kind of thing (a scan library of buildings, a generator that keeps true size and hard edges), or the web's cuts need something the finished folder does not hold.
