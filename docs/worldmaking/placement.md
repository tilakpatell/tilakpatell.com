# Placement: where everything stands, and why

Part of [making a world](README.md). Held by `tat-placement`. Two pages go with it: [every number, and where it came from](placement-numbers.md), and [the run, step by step](placement-in-houdini.md), with the commands, the costs, what failed, and what changes on another planet.

How a world's stones, plants and built things are put on its land, so that each one is where it is for a reason. Written as the work is done, for Tatooine first; another planet changes the recipe's numbers, not the tools. The plan this serves is the Tatooine master plan (the shared folder's `PLAN.md`; step 1 is the canyon mouth).

## The rule

Nothing is placed by noise. Every thing has a cause, and the cause decides where it lies, how big it is, how it is turned and how deep it is set:

| what | the cause | the tool |
| --- | --- | --- |
| fallen rock | a block breaks from a face, falls and rolls, and stops where its energy line meets the ground | `rockfall.py`, then `pack.py` and `settle.py` |
| wash stones | a flood moves them and leaves them in trains, jams and bars | `channel.py`, `wash.py` |
| desert pavement | wind takes the fines; stones settle edge to edge, flat side up | `pavement.py` |
| loose stone on open ground | floods left it on fans and terraces; the wind has not buried it | `scatter.py` |
| set into the ground | a stone sinks into what it lies on; sand gathers at its foot and in its lee | `embed.py` |
| plants | water lingers in washes, rills and hollows; roots compete for it | `plants.py` |
| built things | a farmer's reasons and the shots (`planet/places.json`, `planet/sizes.json`) | `siting.py` |

## The tools

All in `scripts/houdini/world/placement/`. The numbers are in `scripts/houdini/world/recipes/tatooine/placement.json`; the code holds none of a world's numbers.

| file | runs in | does |
| --- | --- | --- |
| `tile.py` | Python or hython | reads the land: the land lane's tile (`height.npy`, masks as `.npy`, `meta.json`) or the stand-in (the old 2 km canyon tile, EXR and PNG masks); samples height, masks, slope and normal in region coordinates |
| `sizes.py` | Python | size curves: power law (broken rock) and log-normal (water-sorted gravel, pavement), and their fit to a count |
| `rockfall.py` | Python | faces, block sizes, the runout |
| `pack.py` | Python (numba) | lays stones biggest first on the ground and on each other; a stone that would perch rolls on downhill |
| `protos.py` | hython | measures each model: turned Y-up, origin at the bottom centre of its box, its a, b, c axes, a light proxy for the solve |
| `settle.py` | hython | the Bullet rigid-body solve: stones dropped a few centimetres, settled until they sleep |
| `apron.py` | Python | a rubble apron: rockfall, pack, and the split into stones the solve takes and small ones it does not |
| `channel.py` | Python | a wash as a line: thalweg, frame along it, curvature (the inside of a bend), and a stand-in channel cut for the old tile |
| `embed.py` | Python (numba) | how deep each stone sinks, by what it lies on; the contact map |
| `frames.py` | Python | turns, and the three frames (region, Houdini/USD, the site's list) |
| `finish.py` | Python | settled and loose stones to the placement: sinks, `placed.npz`, `instances.bin`, the contact map |
| `merge.py` | Python | joins finished parts (each `finish.py` out folder) into the tile's one placement |
| `usd.py` | hython | point instancers at `/World/Placed/<tile>/<model>` |
| `clay.py`, `tonemap.py` | hython, Python | a clay render (one grey, a sun and a sky) of a placement, from the eye and from straight above |
| `scatter.py` | Python | loose stone on open ground by the cover formula, near and far from the cameras |
| `plants.py` | Python | shrubs where water lingers, counted against a photograph, spaced by competition |
| `siting.py` | Python | a built thing's site, chosen for reasons, its footing, drift and the track worn from it |
| `swap.py` | Python | scanned models in for the stand-in blocks near the cameras, at their true size |
| `photocount.py` | Python | counts the stones in a photograph taken straight down (scale from a thing of known size in it): sizes, stones a square metre, cover; draws its size curve beside a placement's |

### One apron, from the start

```
hython protos.py WORK/protos MODEL.usd [MODEL.usd ...]
python apron.py TILE WORK/protos WORK/apron --box X0 Z0 SIZE --blocks 400000
hython settle.py WORK/apron/settle_in.npz WORK/protos WORK/apron/settle_out.npz
python finish.py TILE WORK/protos WORK/apron --out WORK/apron/out --box X0 Z0 SIZE
hython usd.py WORK/protos WORK/apron/out/placed.npz OUT.usd --tile mouth
hython clay.py TILE OUT.usd WORK/apron/clay --box X0 Z0 SIZE --eye X,Z,UP --look X,Z,UP --top
python tonemap.py WORK/apron/clay/eye.exr WORK/apron/clay/top.exr
```

`python` is a Python with numpy, scipy, numba and PIL (`houdini-terrain/venv` on the desktop); `hython` is Houdini's. Run the solve at a low priority when the processor is shared. `clay.py --shot NAME` renders from one of the stage's cameras (`stage/cameras.usda`: walk, ground, wall, over, far) in place of `--eye` and `--look`. The pure parts (size fits, turns, bed limits, the check against the land) have tests: `python -m unittest scripts/houdini/world/placement/test_placement.py`.

## Fallen rock

**In:** the land's height, `rock` and `bed` masks, and the land's list of beds (`meta.json`: each bed's top, bottom and hardness). The stand-in has no list: each bed gets a joint spacing between `bedJointM`'s bounds.

**How:**

1. *Faces.* A cell drops rock when it is barer than `faceRockMin` and steeper than `faceSlopeDeg`, or steeper by `overStandDeg` than the angle its bed stands at (the land's `standsAtDeg`: a marl that stands at 34 degrees and is cut to 45 sheds its chips). It drops in proportion to its face area.
2. *Sizes,* bed by bed. A hard bed (`hardness` of `hardMin` or more) parts along joints; their spacing s grows with the layer's thickness t as s = `jointA` t / (`jointB` + t) (fifteen sandstone beds of the Moenkopi: 0.31 m at 0.5 m, 1.03 m at 2 m; doi 10.1016/j.jrmge.2022.11.003). The land lists whole units (a 48 m caprock), while joints follow the mechanical layers inside a unit, so t is capped at `layerMaxM` (2 m: an assumption, until a photograph of the walls measures it). Talus blocks below a cliff have a median middle axis of `blockOverSpacing` (1.4) times the spacing and follow a Weibull curve (fifteen cliffs, no sandstone among them; doi 10.5194/esurf-9-1073-2021): each hard block is drawn from a Weibull of shape `weibullShape` about that median, to `dmax`; `fragmentShare` of them broke on landing, into pieces by a power law (exponent `b`) under their size. A soft bed (shale, marl) breaks into chips by the power law, no bigger than `softMaxM`. The land's `block` map lies on the talus, not on the faces: it is what the land expects to find there, and the run is checked against it (`againstLandBlock` in `apron.json`: the land's size beside the 90th percentile of the blocks that stopped in each 10 m cell), not forced to it. A count from a photograph overrules all of these. Each block is given a model of its bed's family (caps from the caprocks, sandstone from the other hard beds; marl and shale from the soft ones when those models exist).
3. *Runout.* Every block starts on its face and steps downhill (on the land blurred by `pathSmoothM`, so it sees the slope and not each pit), keeping `momentum` of its direction and wandering by `wander`. It stops where its energy line, drawn from where it fell at the reach angle phi, meets the ground. Each time it lands from a face on gentler ground it keeps only `impactKeep` of the height it fell (spread by `impactSpread`, bigger blocks a little more by `impactSizeExp`), and its energy line starts again from there: without that, every block from a high cliff flew over the benches, which the land's talus mask and `block` map show catching blocks (the first run at the `wall` camera left the bench in its frame bare). 0.3 is an assumption, checked against where the land's talus lies. A block never stops on a slope over `reposeDeg`; and no block lies below a line falling `shadowMinDeg` (22 degrees) from the top of the apron on its path, the first ground under it gentler than a face (measured from the apron's top, not the cliff's: Wieczorek and others, USGS open-file report 99-578). `apron.json` reports the shadow angles of the blocks that stopped more than 5 m out (`shadowFromApronTop`). phi is lower for bigger blocks, tan phi going as (D / `phiRefM`)^-`phiSizeExp`: so the apron is sorted, fine at its head and coarse at its toe, with the biggest blocks out on the floor beyond it (Evans and Hungr, 1993, give shadow angles of 22 to 30 degrees for the outermost blocks).
4. *Laying.* Biggest first, each block rests on what is under the inner 80% of its footprint. One that would sit more than `perch` of its height above the ground rolls on downhill by its radius, up to `rollTries` times; one that finds no place is left out (it fell into a gap, out of sight).
5. *Settling.* Blocks of `simMinM` and over go to Bullet, dropped `dropM` above where they were laid, turned at random with a tilt (`tiltSdDeg`) and a share on edge (`edgeShare`). They settle on the land's mesh and on each other until they sleep (`sleepS`), with sandstone's density and a rough friction. Smaller ones lie square to the ground where they were laid.

**Out:** each stone's model, transform, size and sink.

**Cost** (the stand-in tile, the first apron, 90 m square, on the shared desktop): rockfall and laying for 400,000 blocks take 13 s; Bullet settles 584 blocks in 6 minutes at low priority (most of it the first twelve frames).

## Washes

**In:** a start point on the wash and a length; the land's `flow` (drainage) map and height; the recipe's `wash` block.

**The line.** `channel.trace` walks down the drainage map cell by cell, each step to the lowest of the most-drained neighbours (the height blurred by a few metres, so the pits of a 1 m grid do not turn it back), and blurs the staircase into a course. `Channel` gives every point along it its distance s, the direction downstream, the left, and the curvature (positive turning left; the inside of a bend is where it points). The stand-in tile's washes are straight one-cell grooves, so `--meander WAVELENGTH AMPLITUDE` bends the line (real washes bend at 10 to 14 widths) and `--carve` cuts a flat-floored channel with soft banks, fading in and out at its ends. The land lane's tile has its own washes and needs neither.

**The stones, by cause, in the order they are laid:**

1. *Keystones*: the biggest stones a flood barely moves, near the thalweg (`across`), spaced by a gamma renewal process (`spacingM`, `spacingShape`), sizes by a power law. Each is a cluster, as a flood leaves one (Brayshaw 1984, cluster bedforms): one to three smaller stones (`stoss`, `stossShare` of its size) lodged against its upstream side at angles scattered `stossSpreadDeg` either side of straight upstream, their tops leaning upstream by `dipDeg` (imbrication); a wedge of finer stones caught in its lee (`lee`: a few, `share` of its size), narrowing downstream over `tailHeights`; and in front the scour the flood dug, which `scourClear` of the gravel that falls there leaves empty.
2. *Jams*: where the curvature passes `bendK`, boulders against the outer bank.
3. *Bars*: on the inside of each bend, cobbles packed to `cover`, log-normal sizes, imbricated, their long axes across the flow. A bar fades in from half of `bar.bendK` to twice it, so it has no first stone on a line; it thins to its edges; and it is coarse at its head and finer down it (`fining`: sizes times exp(-fining (u - 0.5)), u from 0 at the bend's start to 1 at its end).
4. *The inner bend*: finer gravel at the bar's bank side.
5. *The bed*: gravel sheets drawn out along the flow (`sheetLengthM`, `sheetAspect`), coarse at their heads and fining to their tails, over sand. A sheet's stones are spread as a gaussian (a third of its length and width), so it is thick in the middle and frays out at its edges. Lone stones lie out on the sand between the sheets, `strayCoarsen` times the sheets' size.

Over the wash's first and last `endFadeM` the gravel thins to nothing (a smoothstep), and none lies past the banks.

They are laid by `pack.py` biggest first; those of `simMinM` and over are settled by `settle.py`; the rest keep their imbrication. `marks.npz` keeps each keystone and the flow's direction there; `finish.py` turns them into the contact map's `scour` channel (the hollow the flood cut in front of each keystone, `scourHeights` of its height upstream) and adds the sand tail behind it (`tailHeights` downstream) to `lee`.

**Cost:** 60 m of wash, 93,517 stones (52,402 of 2 to 5 cm), laid in 2 s; 152 settled by Bullet in 3 s.

**What failed** (the manager's look at the second wash, 17 December): the gravel lay in carpets you could cut out with scissors, some ending on a straight line, and the slabs stood round the boulder like petals. Causes: a sheet's stones were spread evenly inside an ellipse, so its edge was a cut; everything stopped at the wash's first and last metre and bars began where the curvature crossed a threshold, so ends were lines; and two to five stoss slabs at 22 degrees in a row upstream of each keystone, with nothing behind it, made a flower, not a cluster. Fixed as above: gaussian sheets, faded ends and bars, one to three stoss stones at scattered angles and lower dip, a lee wedge downstream, a cleared scour upstream, coarser lone stones out on the sand.

## Desert pavement

**The cause.** Wind takes the fines from between the stones of an old surface and dust settling under them lifts them, so one layer is left, packed until the stones touch, flattest face up, on silt. Heat and salt break the big ones down, so there are few.

**How** (`pavement.py`, the recipe's `pavement` block): stones are dealt to reach `cover` with log-normal sizes (`d50`, `sigma`), and laid biggest first by `pack.py` with no perching, so a stone that falls on another slides aside to the nearest room (`slideTries`). The room it needs is `nest` of its width: rounded edges pass each other as real ones do. Each lies square to the ground with a small tilt (`tiltSdDeg`) and is sunk by `sink` of its height into the silt. Where: the land's `pavement` mask; on the stand-in, `--mask` takes the reg away from the washes and the rock.

**The count it is fitted to.** `photocount.py` on the `ground` reference (`refs/ground/DesertPavementMojave2010.jpg`, public domain), scaled by the boot in it (about 11 cm across, so 0.0117 cm a pixel, good to some 15%): 1,383 stones a square metre with a b axis over 8 mm, 680 over 1 cm, 77 over 2 cm, 8 over 4 cm, the largest 6.4 cm; log-normal, d50 4.9 mm, sigma 0.63. The first patch (d50 3 cm) had five times the photograph's stones over 5 cm: the recipe now takes the photograph's d50 and sigma and its count over `dmin` (`perM2AboveMin`). Under `dmin` (8 mm) is half the photograph's cover: that gravel is the surface's own (the surfaces lane's displacement), not instances. The count's limits: the threshold misses grey stones as pale as the sand (the cover it gives, 35% over 2 mm, is low), and the watershed that parts touching stones cuts a few big ones in two.

**Cost:** a 6 m square at 1 cm: 19,411 stones, 65% cover, laid in 6 s. A square metre of 3 cm pavement is about 540 stones: pavement is instanced only near the cameras (the ground and walk shots); farther out it is the surfaces lane's texture.

**A floor, not rubble.** The first frames read as rubble at a slope's foot: sinking each stone by a share of its own height left the big ones standing proud. On a pavement the silt rises round the stones until their tops lie nearly level. So each stone is now sunk until its top stands `topAboveM` (6 mm, spread `topSdM`) above the ground, kept between `sinkMin` and `sinkMax` of its height, and tilted only `tiltSdDeg` (2.5 degrees). On a 4 m test patch on the drawn ground, tops stand 4.7 mm proud for stones of 15 to 20 mm and 9.2 mm for 50 to 80 mm; before, 4.6 and 16.1 mm.

**What failed:** the first patch laid 5.5% cover. `pack.py` judged a stone perched by the ground at its centre, so on any slope the uphill side of its own footprint counted as a stone beneath it. It now compares with the highest ground under the footprint.

## Loose stone on open ground

**The cause.** A fan's or terrace's surface is the stones its floods left and the wind has not buried: more on old, coarse ground, none on deep sand, bare rock, salt or silt.

**How** (`scatter.py`, the recipe's `scatter` block): the share of ground covered by stones of size D or larger is k exp(-(1.79 + 0.152/k) D) (Golombek and others, 2003, from stony deserts and the landing sites of Mars), and a stone of size D covers about pi/4 D squared, which gives how many stones of each size a square metre. The total cover k runs from `kFan` (0.05) on deposits and gravel to `kRubble` (0.40) on talus, and falls to nothing as sand deepens to `sandBury`, on bare rock and on salt and silt. Each cell of the land gets its count by a Poisson draw, the sizes by the curve for its k; each stone lies square to the ground with a small tilt and is sunk by `embed.py` through `finish.py`. Within `nearM` (40 m) of a stage camera it lays stones of `nearDmin` (15 mm) and over, leaving pavement to `pavement.py`, the talus to `apron.py` and any box given by `--exclude` to the tool that laid it; beyond, only `farDmin` (20 cm) and over, talus included, where it stands in for aprons not yet run. The cameras are read from `stage/cameras.usda`.

**Cost** (the mouth tile, 4.2 km2): near the cameras 142,175 stones over 2.7 ha in 1 s; far, 885,845 stones of 20 cm and over (4,751 of 1 to 2 m) in 3 s.

## Plants

**The count.** On `refs/walk/Sidi-Bouhlel-1.jpg` (a gravel fan in southern Tunisia), the camera's own record gives 10.8 mm on a 6.17 mm sensor, so 2,800 pixels of focal length; with the lens 1.6 m up and the horizon at row 700, rows 880 to 1200 are the ground 9 to 25 m away, 135 m2 once the road is left out. 28 shrubs stand on it: 0.21 a square metre (a lower bound: the far ones are hard to see), crowns 20 to 40 cm, thicker along the rills. Good to some 25% (the camera's height and the horizon).

**How** (`plants.py`, the recipe's `plants` block): wetness is the land's `flow` between `flowDry` and `flowWet`, or a hollow (`hollowDepthM` under the land blurred over `hollowM`). Density is `perM2` times (1 + `wetGain` x wetness), cut by pavement (`pavementCut`), bare rock (a ledge keeps `ledgeShare`), salt, sand deeper than `sandMoving` and slopes over `maxSlopeDeg`. Candidates are drawn at `overDraw` times that, each with a log-normal crown (`crownD50`, `crownSigma`), larger where wetter (`wetCrownGain`); then thinned biggest first so that no two stand closer than `spacingCrowns` crowns: roots compete for water, so arid shrubs stand more evenly than chance at a few metres and gather by water at tens. Each stands upright, turned at random about up.

**Checked:** on the mouth tile's dry gravel fan near `walk` it gives 0.20 a square metre (the photograph 0.21); along the wettest ground 0.14 a square metre with crowns up to 77 cm, so fewer but larger plants there. Whether wash sides should carry more plants as well as larger ones waits for a count of a wash. `spacingCrowns` 4 gave 0.10, half the photograph's, so it is 2.5. Models: the models lane's brush, scrub and tuft are not made yet; `plants.npz` holds the places, turns and crowns until they are. Each shrub traps blown sand: `finish.py --plants` adds a third channel to the contact map, `mound`, reaching `moundReach` of the crown's radius past its edge, and adds its tail (`moundTail` mound heights of `moundHeightOverCrown` of the crown, down the land's `wind`) to `lee`.

## Built things: the vaporator's site

**The reasons** (`siting.py`, the recipe's `sites.vaporator`): a farmer sets a vaporator on old flat ground a flood will not reach, and the shots must see it. A cell passes when the land blurred over `flatM` slopes under `maxSlopeDeg`, its surface is pavement (`pavementMin`: an old, packed terrace), it is out of the washes (`flow` under `flowMax`) and off bare rock; when the vaporator's foot and top (`heightM`, 2.7 m as filmed, from `planet/sizes.json`) are in the frame of every camera in `seenBy` and the line from each lens to its middle clears the land; and when it stands about `distanceM` from the first camera. The flattest, most paved, most varnished (oldest) cell nearest that distance wins.

**Use:** a footing `footingM` across, levelled to the ground; sand banked on its lee (the land's wind there); and a track worn from it toward the homestead (`toward`: from the canyon mouth to the Lars homestead in `planet/places.json`, nearly due south), the cheapest path on a `trackCellM` grid where slope costs as (slope / `trackSlopeDeg`) squared, slopes over `trackMaxSlopeDeg` are shut and a wash crossing costs `washCost` more.

**On the mouth tile:** (5369, 1619), 60 m from `walk` and in its frame and `over`'s; slope 0.26 degrees, pavement 1.0, varnish 0.9; 2,332 cells passed of 252,367 flat old terrace. The track runs 317 m south. Written to `placement/sites/vaporator.json` (the site, why, the runners-up, footing, drift, track) for the models, built and surfaces lanes; the vaporator itself is placed once the models lane has made it.

## Scanned stones in place of the stand-ins

The first rocks were grown in Blender and read as wax; the models lane now scans real stones (Poly Haven, CC0) and publishes each at its scanned size. A scan is never scaled up: a 1.2 m boulder is not made into a 4 m block. `swap.py` runs after `merge.py`: a placed block within `--near` (40 m) of a camera whose b axis is between `--min` (0.8 m) and `--max-over-b` (1.5) times a scan's takes that scan at scale 1, the nearest in size when there are several. It keeps the block's base where it settled and the same share of its height sunk, and turns it about its own up axis by a random angle, so one scan does not repeat. The full scan is used within its `use_within_m` (10 m) of a camera, the light one (2,500 triangles) beyond. Blocks with no scan near their size keep the stand-in, and `instances.json` counts them. `--sink-extra` sinks every scan a little more: 0.10 m while boulder 02 still has a flap of scanned ground at its foot.

The first, `namaqualand_boulder_02-limestone` (2.53 x 1.23 x 0.88 m), on the 17 December placement: 54 blocks of 0.80 to 1.84 m swapped, one of them within 10 m of a camera. Bases moved by the change in sink only, 12 cm down to 2 cm up, and each stone's up stayed within 0.04 degrees. 83 blocks of 1.9 to 5.9 m wait for bigger scans. The swapped stones are larger than the 0.8 m blocks they replace, so some may now touch a neighbour; the swap is done again, with every scan at once, when the rest are published.

## Set into the ground

A stone on the ground (its lowest point within `touchM` of the land) sinks by a share of its height that depends on what it lies on: `sand` in sand of `sandFullM` or more, `gravel`, `talus`, `soil`, `rock` on bare rock, blended by the land's masks, each stone spread by `spread` (log-normal). A stone resting on stones sinks as much as the most-sunk stone under it.

**The contact map** is for the surfaces lane: two rasters over the placement's box at `contactCellM`, rows south first, 0 to 1. `collar` is the fine sand and dust at the foot of each stone on the ground, out to `collar` of its radius past its edge. `lee` is the sand tail on the side away from the wind, `tail` stone heights long, narrowing downwind; the wind is the land's `wind` map. Files: `contact.npy` (two channels) and `contact.json`.

**On the drawn ground.** Near a camera the surfaces lane draws the ground finer than the land: `surfaces/ground/<shot>/height.npy`, 40 m at 5 mm, the land's height plus the surface's, row 0 north, with a json giving its south-west corner (`eastM`, `northM`), `sizeM` and `cellM`. Every tool that lays or finishes near stones (`pavement.py`, `scatter.py`, `apron.py`, `wash.py`, `finish.py`) takes `--ground` with that folder: inside the patch every height is read from it at its full resolution, so stones rest on and sink into the ground that is rendered, not the land under it; outside it, the land. The apron and wash hand Bullet that ground on a grid of `settle.groundCellM`: 0.25 m, finer than any stone that is settled (`simMinM`, 0.3 m), which is all a collision needs. At 0.1 m the 88 m apron became a 1.5 million-triangle floor and its settle ran 10 minutes without ending, where it had taken 140 s. Checked with a stand-in patch 10 cm above the land: the stones came out 9.7 cm higher, the same 3 mm sink measured from the patch. On the first real patch before `ground` (v0), 233,241 pavement stones sit with their origins a median 2.7 mm into the drawn ground (1st to 99th percentile 8.2 mm in to 1.5 mm out).

### The tile's placement

Each part is laid and finished in its own work folder (the apron under `wall`, the wash before `walk`, the pavement before `ground`, the scatter near and far, the scatter told by `--exclude` to leave the others' boxes); `finish.py --no-contact` finishes the tile-wide scatter without a contact map 40,000 samples wide; `merge.py` joins the parts and holds every part to the distance rule (within `scatter.nearM` of a stage camera stones of `nearDmin` and over, beyond it `farDmin` and over); `usd.py` writes `placement/mouth.usd` beside itself under a new name and renames it over, keeping the last two in `old/`.

**The first `mouth.usd`** (17 December 2026, land v0, two models): 1,212,306 stones. The apron below `wall` 7,812, the wash before `walk` 886 (its gravel lies 40 to 140 m from the lens, so only its stones of 20 cm and over stay), the pavement before `ground` 224,195, the scatter near the cameras 94,877 and far 884,536. By size: 303,148 of 1.5 to 5 cm, 22,594 of 5 to 20 cm, 814,900 of 20 to 50 cm, 66,667 of 0.5 to 1 m, 4,873 of 1 to 2 m, 124 over 2 m. 48 MB; laying, finishing, joining and writing take under 5 minutes on the shared desktop.

## What is written

| file | for | holds |
| --- | --- | --- |
| `placement/<tile>.usd` | the stage | one PointInstancer a model at `/World/Placed/<tile>/<model>`, its prototype a reference to the model turned Y-up and set on the bottom centre of its box; region coordinates, Y up, metres; `primvars:size` (b axis) and `primvars:sink` |
| `instances.bin`, `instances.json` | the site (step 4) | eleven little-endian float32 a stone, as `src/tatooine/land/instances.js` reads them: model, x, y, lift, front xyz, up xyz, scale; x east, y north, z up; `instances.json` names the models and counts them by size |
| `contact.npy`, `contact.json` | the surfaces lane | the contact map; published as `placement/contact/<shot>.npy` and `.json` |
| `placement/sites/<thing>.json` | the models, built and surfaces lanes | a built thing's site and why, its footing, drift and track |

## Checked how

- At every step: a clay render from the eye and from straight above, beside photographs of the same kind of place, at 100%.
- The size curve of what was placed, against the size curve counted on a photograph.
- The settle: how far each stone moved and turned in the solve (a stone that flew is a bad start), and how many rolled over.

## What failed, and why

- *The first apron was a thin line of stones at the foot of the wall.* Blocks wandered along the benches of the stepped wall and stopped there: `momentum` 0.75 and `wander` 0.18 let a path turn along the contours. Raised to 0.85 and lowered to 0.1, and phi lowered from 34 to 32 degrees.
- *Too few big blocks.* With b at 2.3 there were nine blocks over a metre in 8,100 m2. Real talus shows many more at its surface; b is 1.8 until the count from photographs fits it.
- *The stand-in rocks are rounded granite.* Sandstone breaks along its beds and joints into tabular, angular blocks. The models lane makes those; until then every frame is judged for where the stones lie, not what they look like.
