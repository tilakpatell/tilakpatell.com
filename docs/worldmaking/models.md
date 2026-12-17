# Models: what stands on the land

How a world's rocks, plants, buildings and machines are made, from source to a finished folder at their true size, for the 4K master world in Houdini first and the web after. Tatooine is the first world through it; its numbers are in `scripts/houdini/world/recipes/tatooine/models.json`, and a second planet needs only a recipe of its own. Why the sources are these: [the decision](../decisions/2026-12-17-models-from-scans-meshy-sketchfab-and-blender.md).

## The door every model goes through

| step | tool | in | out |
| --- | --- | --- | --- |
| source | a scan (Poly Haven, Sketchfab), Houdini (`rocks.py`), Meshy, Blender | the recipe's entry | `models/<name>/work/high.*`, `meta.json` |
| finish | Blender (`finish.py`) | the high model | the low model, its maps, `<name>.usda`, `<name>.gltf`, `credit.json` |
| look | Blender (`turntable.py`), `sheet.py` | the finished model | frames beside a 1.8 m person, and beside a photograph |

`models/` is the shared folder's (`C:\Users\tilak\tatooine-master\models\`), outside git. Heavy jobs go through `hython.ps1` and `blender.ps1`, which run them at below-normal priority on five threads (`PLAN.md`, "The graphics card and the PC").

## What a finished model has

- **Its true size**, from `planet/sizes.json` (tat-planet), checked in its turntable beside a 1.8 m figure.
- **The site's frame**: metres, y up, the origin on the ground under the middle of the footprint, the lowest point at `-sink`, front to +z (as `src/tatooine/land/propsDraw.js` reads it). Moving parts are named parts.
- **Maps baked from a high model** onto the low one: colour (no light in it), normal, height, roughness, metal, occlusion; 8,192 for what a visitor can walk up to, 4,096 for props, 2,048 for small stones.
- **Wear with a cause**: fresh breaks pale; old faces weathered and varnished in patches; joints stained; the half metre above the ground sandblasted (no varnish, lighter, smoother); tops bleached; dust in hollows and on what faces up.
- **`credit.json`**: source, author, licence, link, and what was changed.

## Rocks: broken out of their own beds

Every stone at the canyon mouth fell from a bed of the wall above it, so `rocks.py` (hython) makes each family by breaking a block of that bed, then wearing the pieces:

1. **The block and its planes.** A box the size of a chunk of the bed (`block`) is cut by Houdini's Boolean Fracture along the bed's own planes: partings (level, `partings` apart), two joint sets (`joints`: spacing, strike, dip) and a few oblique fresh breaks (`obliques`). Each cutter is a grid with a long, low warp (Mountain, `relief`), so faces are near flat over a metre, never perfect. Every face keeps what made it (`kind`: outer, fresh break, parting, joint) and which plane (`cutid`).
2. **The pieces.** Those whose size fits the family are kept, spread over its range.
3. **The wear**, on a distance field (VDB) of each piece at `big / 320`, within the family's `voxel` range: an opening of `wear.round` (cobbles and gravel: `wear.tumble` of their thickness, the flood's work); grain on fresh faces; pits and laminae on old faces; drying cracks on marl; and chips off the true edges (where faces of two planes meet), many small and few large, each a conchoidal scar.
4. **The high model**, back to polygons, each point marked `fresh`, `old`, `joint`, `chip`, `bedh`, `cavity` for the finish step's wear.

| family | from | size | what makes it read right |
| --- | --- | --- | --- |
| `cap` | the hard cap | 0.5 to 3.6 m | flat faces, sharp corners, chipped edges, varnish on the old faces |
| `sandstone` | the hard sandstone beds | 0.35 to 2.4 m | square along joints, laminae standing out, rounder edges |
| `marl` | the soft beds | 0.15 to 1.1 m | slumped and crumbling, drying cracks |
| `shale` | the fissile partings | 6 to 40 cm | thin plates, stepped edges |
| `cobble` | cap and sandstone, tumbled | 6 to 32 cm | round, each still showing its bed |
| `gravel` | every bed | 1 to 6 cm | angular to sub-rounded |

The beds follow `make_beds()` in `scripts/houdini/tatooine/tatooine_region.py` (two caps 24 to 26 m thick, hard beds 5 to 14 m, soft 10 to 30 m) until the land lane publishes its list.

## What came before, and what is kept

Pull request 3280 (branch `claude/tatooine-assets-r2`) holds 23 models: 8 from Sketchfab, 15 from Meshy. Each was drawn on the turntable beside the 1.8 m figure in the morning light (frames in `models/_review/`):

| model | source | kept? | why |
| --- | --- | --- | --- |
| `vaporator` | Sketchfab, tegnemaskin, CC BY | the shape | crisp modelled parts (bolts, cables, panels), but clean white with no wear, and 4.6 m where the sizes table says 3.5 |
| `sandcrawler` | Sketchfab, tegnemaskin, CC BY | the shape | sound hull and tracks; needs its 877k small parts baked onto a shell, wear, and its length checked against 36.8 m |
| `espahouse` | Sketchfab scan of the Mos Espa set, CC BY | yes, cleaned | a real photogrammetry of the set: photoreal at once, but the scan carries its ground and a slab of backdrop that must be cut away |
| `honeycomb` | Sketchfab scan, CC BY | the source, not the cut | honeycombed sandstone is right for the canyon, but the cut's simplifier tore it (open triangles at 1 m) |
| `talus2` | Sketchfab scan, CC BY | no | grey granite with green grass in it: another desert |
| `talus1` | Sketchfab scan, CC BY | no | its scan carries a flat white plate, and pieces float |
| `boulder1`, `boulder2` | Sketchfab scans, CC BY | no | a dark granite and a white chalk, rounded: neither is a Tunisian canyon's stone, and `boulder1` carries fibres; their files hold a second mesh that doubles their bounds |
| `homestead` | Meshy | as a reference | the right form, but soft and 9 m across where the real dome is 5.5 m; rebuilt in Blender |
| `courtyard`, `dockingbay`, `eisleyarch`, `eisleydome`, `eisleytower` | Meshy | as references | soft, blurry at 1 m; the town is a kit made in Blender |
| `gx8`, `junk`, `stall`, `tanks`, `tuskshelter`, `tusktent`, `krayt`, `podengine`, `wreckhull` | Meshy | far away only | soft forms and textures that blur at a few metres; each to be remade before it is seen near |

## Checks

- `turntable.py` prints each model's size and how far it goes below the ground; the figure beside it is 1.80 m.
- A model passes when its turntable at 3840 x 2160, whole and from one metre, holds up beside a photograph of the same kind of thing (`sheet.py beside`).
