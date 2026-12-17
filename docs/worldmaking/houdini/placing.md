# Placing thousands of things

Part of [Houdini, step by step](README.md). How a million stones, blocks and plants are put where their causes left them, rested on the ground and on each other, and handed to Karma as instances with light copies for distance. The placement lane’s own page is [placement](../placement.md) (fuller on `claude/tatooine-placement-fee6e0`); references here are to `scripts/houdini/world/placement/` on that branch, with the numbers in `recipes/tatooine/placement.json`.

**Where it stands, 17 December.** The mouth tile is placed (`M/placement/mouth/`, 1,212,306 instances, 48 MB `mouth.usd`, under five minutes). Stones near the three low cameras are laid on the 5 mm ground patches. The laying is **proven by measurement**; the stones’ look depends on the scanned models now going in, and is **in test**.

## The idea: by cause, never by noise

No noise places a thing. Each kind of thing has a cause in the land’s maps, and where it ends is where that cause left it. Noise only turns a path or spreads a value a little.

| what | file | the cause | mark |
| --- | --- | --- | --- |
| blocks off the walls | `rockfall.py` | a block breaks from a steep face of bare rock, its size bounded by its bed’s joints, rolls down the steepest way and stops where its energy line meets the ground, at a reach angle that falls with size (Evans and Hungr, 1993: shadow angles of 22 to 30° for the outermost blocks) | proven by measurement |
| the apron under a wall | `apron.py` | many small falls; the apron is sorted fine at the top and coarse at the toe | proven by measurement |
| loose stone on open ground | `scatter.py` | cover of stones D or larger is k e^−(1.79 + 0.152/k)D (Golombek and others, 2003), k from 0.05 on fans to 0.4 on rubble; none where sand lies 0.5 m deep | proven by measurement |
| washes | `wash.py`, `channel.py` | bars and lags where the flow map says water ran and slowed | in test |
| desert pavement | `pavement.py` | counted from a public-domain photograph of Mojave pavement (`photocount.py`, 0.0117 cm a pixel): 1,383 stones a square metre over 8 mm, log-normal, median 4.9 mm, σ 0.63; stones of 15 mm and over are instanced within 40 m of a camera, the rest is the surface’s own | proven by measurement |
| plants | `plants.py` | where water gathers and sand is not moving | in test |

Every random draw comes from the recipe’s seed (1977 for Tatooine) and the place (`M/PLAN.md`), so a part made again lays the same stones.

The sizes of the blocks are worked out, not guessed. A bed t metres thick has joints s = 4.51 t / (6.76 + t) apart (`rockfall.jointA`, `jointB`), and a block is up to 1.4 times that across (`blockOverSpacing`), with a Weibull spread of shape 1.6. Across the whole apron the number of blocks larger than D falls as D^−1.8 (`b`), which is what talus counts give.

## Laid without overlap: pack (proven)

`pack.py` (numba in the venv; a plain loop in `hython`) sets every stone down, largest first, on a height buffer of the tops of the ground and the stones already there, on a 5 cm grid (`pack.cellM`). A stone is a squat body: a disc of diameter D in plan, `flat` × D high. It rests on whatever is under its footprint. One that would perch high on a single stone rolls on down the slope a step at a time, up to eight tries (`rollTries`), so small ones end in the gaps and at the feet of big ones. The result is a start with no two stones inside each other, not the final pile.

**What failed.** At first `pack.py` judged perching at the stone’s centre; stones balanced on edges and the apron showed 5.5% cover where photographs show far more. It now judges by the footprint. A thin apron came from a momentum of 0.85, a wander of 0.1 and a reach angle of 32° for all sizes; the reach angle now falls with size (`phiSizeExp`).

## Resting on the ground: Bullet (proven)

Stones of 0.3 m and over (`settle.simMinM`) are dropped 4 cm and settled by Houdini’s Bullet solver; smaller ones stay where `pack.py` set them. `settle.py:55` to `142`, in `hython`:

1. **The stones**: a Python SOP makes points from the arrays parked in `hou.session`, with `orient`, `pscale` and `name` naming the model (`settle.py:64`). **Copy to Points 2.0** copies the models’ light copies (`proxy.bgeo.sc`, from `protos.py`) onto them, packed, the pivot at each model’s origin, `name` choosing the piece (`settle.py:76`). A wrangle then names each packed primitive `s<number>` so it can be found again.
2. **The ground**: the land (or the 5 mm patch) under the box on a 0.1 m grid (`groundCellM`), made in a second Python SOP (`settle.ground_mesh`) and wired to the solver’s fourth input, the collision ground.
3. **RBD Bullet Solver** (`settle.py:104`): 10 substeps, density 2,300 kg/m³, friction 0.8, bounce 0.05, collision margin 5 mm, `collision_bullet_georep` `concave`, sleep after 0.5 s still.
4. **72 frames stepped** with `hou.setFrame(f)` and a cook each; the transforms read back from each packed primitive’s `fullTransform()`.

Measured: 584 blocks in 6 minutes; a 60 m wash, 93,517 stones laid in 2 s and its 152 large ones settled in 3 s. The solve is the slowest part of placement, so it is kept to the stones whose lean shows.

## Set into the ground: embed (proven)

A stone on the ground has sunk by a share of its height that depends on what it lies on (`embed.py`, `embed` in the recipe): sand 0.35, soil 0.15, gravel 0.18, talus 0.10, rock 0.02, the share spread by 0.35. A stone resting on other stones sinks with them. **The contact map** beside it is for the surfaces lane: a collar of fines at every stone’s foot, 0.35 of its radius wide, and a tail in its lee three stone heights long, on a 5 cm grid. Near a camera every tool reads the 5 mm patch (`--ground`), so stones sit in the ground that is rendered ([ground up close](ground.md)): on the first real patch 233,241 pavement stones sit a median 2.7 mm into it.

## Which stones are kept at which distance (proven)

`merge.py` joins every part into one placement and keeps, within 40 m of a stage camera (`scatter.nearM`), stones of 15 mm and over (`nearDmin`), and beyond, only those of 0.2 m and over (`farDmin`): a smaller one is under a pixel there. The rule comes from the texels-a-metre arithmetic on [ground up close](ground.md). Parts must not overlap; two boxes laid over each other keep both.

## Instances in USD (proven)

`usd.py` (`hython`) writes one **PointInstancer** a model at `/World/Placed/<tile>/<model>` (`M/PLAN.md`’s prim paths). A PointInstancer is one USD prim that draws one prototype at many points; Karma keeps one copy of the mesh on the card however many times it is drawn.

- Its one prototype references the model’s own file, with a translate that puts the bottom centre of its box at the origin and a −90° turn about X when the file is Z-up, both as `protos.py` measured them.
- Per instance: `positions` (float32), `orientations` (`quath`), `scales`, and `primvars:size` and `primvars:sink` (`usd.py:60`), so a material can read a stone’s size and how deep it sits. **A trap, found by reading**: they are made with `CreateAttribute`, which sets no interpolation, and a primvar with none is `constant`: one value for the whole instancer, not one an instance. Make them with `UsdGeom.PrimvarsAPI(inst).CreatePrimvar(name, type, UsdGeom.Tokens.vertex)` before any material relies on them. Not yet tested in a frame.
- Model names pass through `Tf.MakeValidIdentifier` (`usd.py:42`): a hyphen in `cap-01` once broke the write.
- The old file is moved to `old/` before the new one is renamed in.

**The precision trap again** (in test): positions are region coordinates in float32 (`usd.py` docstring). At 5 km out that is 0.5 mm steps, fine for a stone’s place but not for a stone sitting 2.7 mm into a 5 mm patch. Place each tile’s instancer under an Xform with a double-precision translate to the tile’s centre, and write positions from there.

## Light copies for distance (in test)

`protos.py:22` (`measure`) opens each model in `hython`, measures its box and up axis, and makes a light copy with **PolyReduce 2.0** to a polygon count (`protos.py:78`, `target` = `poly_count`). A trap: the light copy in a model file is often marked purpose `proxy` or `guide`, which Houdini’s USD import leaves out unless its purpose parameter includes them (`protos.py:69`); set it to `default proxy render guide` or the copy is empty. The plan for distance: the full model within 40 m, the light copy beyond, both referenced from the instancer’s prototype with a variant set `lod` like the walls’ ([cliffs and rock](rock.md)). Not yet switched by distance in a render.

## The site

`merge.py` also writes `instances.bin` and `instances.json` for the website: eleven little-endian float32 numbers an instance (44 bytes; `merge.py:43`), so the mouth’s 1,212,306 are about 53 MB. The game’s ground already reads an `instances.bin` (`src/tatooine/land/ground.js:85` on `main`). How many of the million it can draw on a laptop is not measured ([faster](faster.md)).

## For another world

Hoth: snow-buried rocks, ice blocks calved from a face (the same rockfall with ice’s reach angle), drifts against every stone from the contact map; a scatter whose k comes from how wind-scoured the snow is. Kamino: boulders on wave-cut platforms, sorted by the sea’s energy; driftwood and wrack lines where the tide stops. Coruscant: litter, crates and vents by cause: where people walk, where wind eddies, where nobody cleans ([wear](wear.md)). What every world keeps: placement by cause, pack then Bullet only for what shows, embed by substrate, the contact map, the distance rule from the shots, PointInstancers with a double-precision origin.
