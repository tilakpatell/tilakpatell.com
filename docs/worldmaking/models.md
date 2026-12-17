# Models: what stands on the land

How a world's rocks, plants, buildings and machines are made, from source to a finished folder at their true size, for the 4K master world in Houdini first and the web after. Tatooine is the first world through it; its numbers are in `scripts/houdini/world/recipes/tatooine/models.json`, and a second planet needs only a recipe of its own. Why the sources are these: [the decision](../decisions/2026-12-17-models-from-scans-meshy-sketchfab-and-blender.md). People, droids and animals are another session's.

## The door every model goes through

| step | tool | in | out |
| --- | --- | --- | --- |
| source | a scan (Poly Haven, Sketchfab: `sketchfab.py`), Houdini (`rocks.py`), Blender (`plants.py`), Meshy or Tripo | the recipe's entry | `models/<name>/work/high.*`, `meta.json` |
| dress | Blender (`dress.py`), for a bought hard-surface model | its source | the model at its true size, in the site's frame, worn |
| finish | Blender (`finish.py`) | the high model | the low model, its maps, `<name>.usd` with its collision proxy, `proxy.usd`, `<name>.gltf`, `meta.json`, `credit.json` |
| look | Blender (`turntable.py`), `sheet.py`, `refs.py` | the finished model | frames beside a 1.8 m person, and beside a photograph |
| audit | Blender (`audit.py`) | a folder of `.glb` and a map to `sizes.json` | each file's bounds, triangles and texels a metre against its true size |

`models/` is the shared folder's (`C:\Users\tilak\tatooine-master\models\`), outside git. Heavy jobs go through `hython.ps1` and `blender.ps1`, which follow `C:\houdini-space\QUEUE.md`: a card place for a render or a bake, four threads, below-normal priority, a line in `queue.log` at the start and the end.

## What a finished model has

- **Its true size**, from `planet/sizes.json` (tat-planet). Before it is published, its file's own bounds are measured and written in `credit.json` beside the true size: within 5% for a built thing, inside the stated range for a rock or a plant. A thing with no stated size does not pass.
- **Its detail**: texels a metre, written beside the size (PLAN.md asks 850 for what you walk up to).
- **The site's frame**: metres, y up, the origin on the ground under the middle of the footprint, front to +z (as `src/tatooine/land/propsDraw.js` reads it). Moving parts are named parts. A USD prim cannot hold a hyphen, so `cap-01.usd` has its default prim at `/cap_01`.
- **For placement**: `axes` {a, b, c} (longest, middle, shortest) in `meta.json`, and a convex collision proxy under 300 triangles at `/<prim>/proxy` (purpose guide) and in `proxy.usd`.
- **Maps baked from a high model** onto the low one: colour (no light in it), normal, height (metres, EXR and 16-bit PNG), roughness, metal, occlusion; 8,192 for what a visitor can walk up to, 4,096 for props, 2,048 for small stones.
- **Wear with a cause**: fresh breaks pale; old faces weathered and varnished in patches; joints stained; the half metre above the ground sandblasted; tops bleached; dust in hollows and on what faces up; on machines, paint worn to metal at edges, streaks under ledges, grime climbing from the ground.
- **`credit.json`**: source, author, licence, link, what was changed.

## Rocks: broken out of their own beds

Every stone at the canyon mouth fell from a bed of the wall above it, so `rocks.py` (hython) makes each family by breaking a block of that bed, then wearing the pieces:

1. **The block and its planes.** A box the size of a chunk of the bed (`block`) is cut by Houdini's Boolean Fracture along the bed's own planes: partings, two joint sets (spacing, strike, dip) and a few oblique fresh breaks. Each cutter is a grid with a long, low warp, so faces are near flat over a metre, never perfect. Every face keeps what made it (`kind`) and which plane (`cutid`).
2. **The pieces.** Those whose size fits the family are kept, spread over its range.
3. **The wear**, on a narrow-band distance field (VDB) of each piece, 2.5 to 4 mm a voxel for the big families: an opening of `wear.round` (cobbles and gravel are tumbled); hackly grain and steps on fresh breaks; pits on old faces; laminae, each band with its own hardness so a few weather back deeply and most hardly at all; drying cracks on marl; chips off the true edges.
4. **The high model**, back to polygons, each point marked `fresh`, `old`, `joint`, `chip`, `bedh`, `cavity`, laid on its broad face (long axis on x, short axis up, tipped a few degrees), and written as USD and PLY.
5. **The finish** (`finish.py`): a low model by collapse, unwrapped; the scan box-projected at its real size, its contrast halved (its own lichen and stains belong to another rock) and tinted to the family's colours by cause; baked.

| family | from | size | what makes it read right |
| --- | --- | --- | --- |
| `cap` | the hard cap | 0.5 to 3.6 m | flat faces, sharp corners, chipped edges, varnish on the old faces |
| `sandstone` | the hard sandstone beds | 0.35 to 2.4 m | square along joints, laminae standing out, rounder edges |
| `marl` | the soft beds | 0.15 to 1.1 m | slumped and crumbling, drying cracks |
| `shale` | the fissile partings | 6 to 40 cm | thin plates, stepped edges |
| `cobble` | cap and sandstone, tumbled | 6 to 32 cm | round, each still showing its bed |
| `gravel` | every bed | 1 to 6 cm | angular to sub-rounded |

A block of 2 m cooks in 1 to 6 minutes on four threads; a marl lump or a shale chip in seconds. The finish takes about 5 minutes at 4,096. The beds follow `make_beds()` in `scripts/houdini/tatooine/tatooine_region.py` until the land lane publishes its list.

## Plants: grown by rule

`plants.py` grows what lives at a Tunisian chott's edge: `scrub` (Halocnemum, Zygophyllum: a dense cushion of fleshy jointed stems, grey-green going rusty), `brush` (dead Nitraria and Tamarix: bleached, fibrous, leafless) and `tuft` (Stipagrostis, Lygeum: blades from a matted base). A branch is a chain of segments that bends a little at each step; children leave at the recipe's angles, thinner by da Vinci's rule; wood is a tube with its UVs along the bark.

## What came before, and what is kept

Pull request 3280 (branch `claude/tatooine-assets-r2`) holds 23 models: 8 from Sketchfab, 15 from Meshy. Each was drawn on the turntable beside the 1.8 m figure (frames in `models/_review/`), measured by `audit.py` (`models/_review/audit.json`), and judged by the manager:

| what | models | measured against `sizes.json` |
| --- | --- | --- |
| stay, for about 5 m and further | `tanks`, `junk`, `podengine` | no rows yet; 677, 815 and 568 texels a metre |
| finish | `homestead`, `vaporator`, `gx8`, `wreckhull`, `stall` | `homestead` 9.0 m across against 5.5; `vaporator` 4.6 m against 3.5 (ours is set to 3.5); `gx8` 4.6 m, within 3 to 5 |
| make again | `sandcrawler` (in Blender), `dockingbay`, `courtyard`, `tuskshelter`, `tusktent` | `sandcrawler` long enough but 12.6 m wide against 20; `dockingbay` 42 m against 50; `courtyard` 22 m against 9.5 |
| drop | `eisleyarch`, `eisleydome`, `eisleytower`, `honeycomb`, `talus1`, `talus2`, `boulder1`, `boulder2`; `espahouse` (offered to surfaces as a plaster reference) | the wrong stone, a scan's backdrop or a torn mesh |

`krayt` (46 m against 30) went with the creatures.

## What went wrong, and the fix

| seen | cause | fix |
| --- | --- | --- |
| a rock lay on its side | Houdini is y up; the PLY importer took z | import with forward -z, up y; USD carries its own up axis |
| rocks read as blobs | smoothing, and cutter relief of short wavelength | no smoothing except for tumbled stones; cutter warp over a metre |
| rocks too smooth at 1 m | 7 mm voxels and a filled interior | a narrow band at 2.5 to 4 mm, stronger grain, steps on fresh breaks |
| a finished rock creased like foil | the height map (distance from the faceted low) used as bump | the height map is kept for true displacement only |
| sandstone like stacked plates | laminae of even depth and spacing | a warped height and a hardness for each band |
| frames washed out, then too dark | a fixed exposure | metered from the suns' light, set by eye against the Tunisian photographs |
| the USD failed to write | a hyphen in the prim name | `/cap_01` for `cap-01` |

## Checks

- `turntable.py` prints each model's size and how far it goes below the ground; the figure beside it is 1.80 m.
- `credit.json` says whether the measured size is within the true size, and how many texels a metre the model carries.
- A model passes when its turntable at 3840 x 2160, whole and from one metre, holds up beside a photograph of the same kind of thing (`sheet.py beside`). Failed frames are kept in `models/_test/frames/` for the guide.
