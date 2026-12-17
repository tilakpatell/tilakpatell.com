# Models: what stands on the land

How a world's rocks, plants, buildings and machines are made, from source to a finished folder at their true size, for the 4K master world in Houdini first and the web after. Tatooine is the first world through it; its numbers are in `scripts/houdini/world/recipes/tatooine/models.json`, and a second planet needs only a recipe of its own. Why the sources are these: [the decision](../decisions/2026-12-17-models-from-scans-meshy-sketchfab-and-blender.md). People, droids and animals are another session's.

## The door every model goes through

| step | tool | in | out |
| --- | --- | --- | --- |
| source | a scan (Poly Haven: `polyhaven.py`; Sketchfab: `sketchfab.py`), Houdini (`rocks.py`, paused), Blender (`plants.py`), Meshy or Tripo | the recipe's entry | `models/_src/<source>/<id>/` or `models/<name>/work/high.*` |
| stone from a scan | `recolour.py` (Python), then Blender (`scan.py`, or `clasts.py` for many loose stones); `scans.py` runs the recipe's list | a scan and its credit | the full scan, a light version, maps, proxy, `meta.json`, `credit.json` |
| dress | Blender (`dress.py`), for a bought hard-surface model | its source | the model at its true size, in the site's frame, worn |
| finish | Blender (`finish.py`) | the high model | the low model, its maps, `<name>.usd` with its collision proxy, `proxy.usd`, `<name>.gltf`, `meta.json`, `credit.json` |
| look | Blender (`turntable.py`), `sheet.py`, `refs.py` | the finished model | frames beside a 1.8 m person, and beside a photograph |
| audit | Blender (`audit.py`) | a folder of `.glb` and a map to `sizes.json` | each file's bounds, triangles and texels a metre against its true size |

`models/` is the shared folder's (`C:\Users\tilak\tatooine-master\models\`), outside git. Heavy jobs go through `hython.ps1` and `blender.ps1`. `blender.ps1` hands each Blender job to the desktop's shared queue tool, `C:\houdini-space\tools\take_place.py` (`C:\houdini-space\QUEUE.md`), which waits its turn, takes a card place and gives it back, and sets four threads, below-normal priority, a memory ceiling and the lines in `queue.log`. An earlier `blender.ps1` kept places of its own and judged a holder dead by its process number; Git Bash's numbers never match Windows', so it twice took a place from a running job. Never write a place-taker of your own. When something is published, one line goes at the end of the shared folder's `NEWS.md` (time in UTC, who, what, path, what it replaces): placement and the scene pick it up from there.

## What a finished model has

- **Its true size**, from `planet/sizes.json` (tat-planet). Before it is published, its file's own bounds are measured and written in `credit.json` beside the true size: within 5% for a built thing, inside the stated range for a rock or a plant. A thing with no stated size does not pass.
- **Its detail**: texels a metre, written beside the size (PLAN.md asks 850 for what you walk up to).
- **The site's frame**: metres, y up, the origin on the ground under the middle of the footprint, front to +z (as `src/tatooine/land/propsDraw.js` reads it). Moving parts are named parts. A USD prim cannot hold a hyphen, so `cap-01.usd` has its default prim at `/cap_01`.
- **For placement**: `axes` {a, b, c} (longest, middle, shortest) in `meta.json`, and a convex collision proxy under 300 triangles at `/<prim>/proxy` (purpose guide) and in `proxy.usd`.
- **Maps baked from a high model** onto the low one: colour (no light in it), normal, height (metres, EXR and 16-bit PNG), roughness, metal, occlusion; 8,192 for what a visitor can walk up to, 4,096 for props, 2,048 for small stones.
- **Wear with a cause**: fresh breaks pale; old faces weathered and varnished in patches; joints stained; the half metre above the ground sandblasted; tops bleached; dust in hollows and on what faces up; on machines, paint worn to metal at edges, streaks under ledges, grime climbing from the ground.
- **`credit.json`**: source, author, licence, link, what was changed.

## Stones: scans of real ones, recoloured

The owner, 17 December: "Nothing should look like wax". A stone grown in Houdini (below) still read as made at one metre, so the stones now start from photogrammetry of real ones. Only their colour moves, to the bed they fell from. Their size is a measurement and is never scaled.

**Choosing a scan.** It must be a single free-standing stone or a scatter of loose ones (not a cliff face), CC0, at least 8K, from arid ground, with angular breaks rather than river-rounded faces, and with little lichen. Poly Haven's Namaqualand set (South African semi-desert: granite and gneiss boulders, split along joints) fits best. The Tatooine manager named the list; it is `rocks.scanned.items` in the recipe:

| scan (polyhaven.com/a/…) | authors | scanned size, m | our bed | for |
| --- | --- | --- | --- | --- |
| `namaqualand_boulder_02` | Greg Zaal, Rico Cilliers | 2.53 × 1.23 × 0.88 | limestone | a fallen block, split in place |
| `namaqualand_boulder_03`, `_05` | Jenelle van Heerden, Dario Barresi | | limestone and sandstone | boulders |
| `namaqualand_boulder_04` | Jenelle van Heerden | | limestone | boulder |
| `namaqualand_boulder_06` | Greg Zaal, Jenelle van Heerden | | limestone | boulder |
| `boulder_01` | Rico Cilliers | | limestone | boulder |
| `namaqualand_rocks_01`, `namaqualand_stones_01` | Greg Zaal, Jenelle van Heerden | | sandstone | rocks; clasts for the desert pavement |
| `stone_01` | Dario Barresi, Rico Cilliers | | sandstone | stone |
| `sand_rocks_small_01` | Rob Tuytel, Rico Cilliers | | sandstone | small rocks half in sand |
| `coast_rocks_05` | Rob Tuytel | | sandstone | rocks |
| `coast_land_rocks_02`, `_04` | Rob Tuytel, Rico Cilliers | | limestone | broken ground |

All are CC0 1.0 (polyhaven.com/license). No credits were spent.

**1. Fetch.**

```
python -I scripts/houdini/world/models/polyhaven.py C:/Users/tilak/tatooine-master/models/_src/polyhaven <ids…> --res 8k
```

It asks `api.polyhaven.com/files/<id>` for the glTF and its files, and `api.polyhaven.com/info/<id>` for the authors and the measured `dimensions` (mm). It writes `<id>/source/` (mesh `.bin`, `.gltf`, `diff`, `nor_gl` and `arm` maps at 8,192) and `<id>/source.json` (id, authors, licence, link, size). Each scan is 100 to 175 MB; the thirteen took about 20 minutes. (`scripts/houdini/tatooine/fetch_scans.py` fetches the same stones at 4K for the older Houdini renders.)

**2. Recolour** (`recolour.py`, Python with numpy and PIL, about a minute an 8K map):

```
python -I recolour.py <diff_8k.jpg> <out.jpg> --fresh 0.52 0.47 0.39 --weathered 0.34 0.305 0.26 --keep 0.12 --contrast 0.85 --report recolour.json
```

- In linear light, each texel's luminance is taken relative to the scan's median, raised to `contrast` (0.85, so the scan's own stains count for a little less), and set around the bed's middle luminance. The middle is scaled so that the stone's *mean* lands there. Scaling by the median made the first boulder 0.51 albedo against a bed of 0.40, because its bright grains pulled the mean up.
- The hue runs from the bed's weathered colour (dark texels) to its fresh colour (light texels), by the texel's luminance percentile (5th to 95th). That is how a real weathered face reads: the dark is the old surface, the pale is the fresh break.
- `keep` (0.12) is how much of the scan's own colour stays, so the grains still differ from each other.
- Green is anything with G above 1.04 times the mean of R and B. It loses all its colour and most of its contrast, so lichen goes and moss reads as stain. Texels of the atlas's empty padding (luminance under 0.002) are left out of the sums.
- The bed's colours come from the surfaces lane's `surfaces/<bed>/surface.json` (`albedo.fresh` and `albedo.weathered`) when it is published. Until then they come from the recipe: sandstone 0.55, 0.44, 0.33 fresh and 0.40, 0.31, 0.23 weathered, the ochre of the Tamerza walls.

**3. Make the stone** (`scan.py`, Blender, about 5 minutes for a 98k-triangle scan):

```
powershell -File blender.ps1 scan.py --source <id>_8k.gltf --credit source.json --colour <out.jpg> --out models/<id>-<bed> --name <id>-<bed> --bed <bed>
```

- It imports and joins the scan at the size it was scanned at.
- It measures the axes before anything is cut. `credit.json` holds that size against Poly Haven's `dimensions`; within 5% passes. `namaqualand_boulder_02` measured 2.532 × 1.234 × 0.883 against 2.533 × 1.235 × 0.883.
- It **cuts the scan's own ground**: faces whose normal is within about 35° of up and which lie within 4 cm (`--skirt`) of the lowest point. On that boulder this was 1,439 faces. Left in, they showed as a flat apron round its foot.
- It sets the stone on the site's frame (origin on the ground under the footprint's middle). The scan's own up is kept: a scanned stone already lies as it fell.
- It swaps in the recoloured colour map and copies the normal and the roughness/metal maps as they are.
- **Full version** (`<name>.usd`): the whole scan with 8K maps, about 2,400 texels a metre on a 2.5 m stone. It is for any stone that can lie within 10 m of a camera.
- **Light version** (`<name>_light.usd`, `<name>.gltf`): collapsed to 2,500 triangles, with its normal baked from the full scan (cage 1% of the size, rays to 3%) and the other maps scaled to 2,048. That gives about 600 texels a metre, enough beyond 10 m. It is for the thousands.
- A convex proxy under 300 triangles; `meta.json` (axes, b/a, c/b, both versions' triangles and texels a metre, `sink` = 6% of c, how far placement should bed it); and `credit.json`.

`scans.py [--first N] [--only <id>-<bed>]` runs steps 2 and 3 and the turntable for each item in the recipe, one after another.

**Many loose stones** (`clasts.py`, for the desert pavement). A scan of a scatter such as `namaqualand_stones_01` is split into its loose parts. Each part becomes its own clast:

- laid where its centre stands lowest (its flattest face), c axis up;
- given new UVs, and its colour, roughness and normal baked from the scan at 1,024;
- made darker and warmer on what faces up (varnish) and paler beneath, as a pavement's clasts are;
- given a light version of 300 triangles at 512 and a hull of about 48 triangles.

Placement asked for b/a 0.4 to 0.8 and c/b 0.4 to 0.7 (measured on a Mojave pavement photograph: median b/a 0.48), so parts inside that window are chosen first. Placement scales clasts by b from 1.5 to 6 cm.

## Rocks grown from their own beds (paused)

The route below made `cap-01` and `sandstone-01` and is kept for a world with no suitable scans. At one metre it read as made, and four rocks took 50 minutes, so the stones above replaced it on 17 December.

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
| grown rocks read as made at one metre | a field of noise is not a history of weather | stones from scans, recoloured |
| a flat apron round a scanned stone's foot | the scan's own ground came with it | flat faces within 4 cm of the lowest point are cut |
| a scanned stone too pale (0.51 against 0.40) | its bright grains: the median set the level, not the mean | the bed's middle is the stone's mean |
| `scans.py` could not start Blender | `powershell -File` read `--source` as one of its own parameters | the command is passed quoted, through `-Command` |
| a card place taken from a running job | a place-taker of our own, judging by process numbers | the desktop's `take_place.py` only |

## Checks

- `turntable.py` prints each model's size and how far it goes below the ground; the figure beside it is 1.80 m.
- `credit.json` says whether the measured size is within the true size, and how many texels a metre the model carries.
- A model passes when its turntable at 3840 x 2160, whole and from one metre, holds up beside a photograph of the same kind of thing (`sheet.py beside`). Failed frames are kept in `models/_test/frames/` for the guide.
