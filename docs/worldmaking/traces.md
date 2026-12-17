# Traces on the ground

Part of [making a world](README.md). Held by the erosion and weathering session, who writes it as the work is done. Status: **in test** (17 December 2026).

What use and small erosion do to the ground, below 1 m: footprints, animal and machine tracks, worn paths and trodden streets, oil, soot and the ring a landing ship blows clear, dried mud with its cracks, thin crusts, salt, and the small rills where water last ran. Every trace has a cause, and the cause decides where it lies. Nobody else makes these: the land stops at 1 m, the surfaces make clean ground and ripples, placement sets the stones ([who makes which size](README.md#who-holds-what)).

## What goes in

| input | from | used for |
| --- | --- | --- |
| the land’s 1 m heights and masks (`sand`, `silt`, `gravel`, `deposit`, `pavement`, `talus`, `rock`, `ledge`, `salt`, `flow`) | `land/mouth/` | which ground takes the print, the routes, where mud, salt and rills can be |
| the clean ground in front of each camera, 5 mm a sample | `surfaces/ground/<shot>/` | the layer is laid over it, in its own `st` |
| Mos Eisley’s streets, squares, bays and places | `town/plan.json` | the streets’ wear, the bays’ stains |
| the crew’s way, as a line of points | `town/people.json`, its last row | the freshest prints in town |
| the landing place in the canyon, (5318, 1421) | the brief, `stage/cameras.usda`’s `ship` shot | the blast ring, the gear pads, the start of the crew’s way |
| true sizes of every walker and machine | `planet/sizes.json` | the size of each print and track |
| the numbers in this page’s tables | `scripts/houdini/world/recipes/tatooine/traces.json` | everything; code holds no world’s numbers |

## The numbers, and where each came from

Eight searches, then the primary pages they led to. A number we chose is marked ours, with its reason in the recipe’s note.

| what | number | source |
| --- | --- | --- |
| a person’s step, stride, speed | 0.67 m, 1.35 m, 1.32 m/s | gait tables on PubMed Central as quoted by a search (PMC7388584, PMC8217618); the tables themselves sat behind a bot check, so this is to be read again in a browser |
| step width | 0.12 m (ours) | older adults measure 0.18 to 0.24 m (PMC1866234, quoted the same way); the films’ crew are young, so less |
| boot length, width | 0.29 m, 0.105 m | ours: foot length is about 15% of stature, 0.26 m for the 1.75 m Luke (`sizes.json`), plus a boot |
| boot depth in loose dry sand | 18 mm (ours) | an elephant’s 1,390 kg forefoot on a 0.32 m pad (about 170 kPa) pressed 20 to 26 mm into a prepared sand bed (Schanz et al. 2013, PLoS ONE, PMC3812993); a walker presses about 40 kPa, and loose dune sand gives way more than the prepared bed |
| bantha print | 0.38 x 0.36 m fore, 0.42 x 0.31 m hind, 40 mm deep | A New Hope’s bantha was an Asian elephant in costume (`sizes.json`, the Databank’s 2.5 m), so the elephant’s print, Schanz et al. 2013’s 0.32 x 0.30 m, scaled by height; depth doubled for loose sand (ours) |
| bantha train | single file | the film: Sand People ride single file to hide their numbers (A New Hope) |
| sandcrawler treads | four treads 2.3 m wide, shoes every 0.46 m, 0.11 m deep | the Databank’s 40 x 20 m crawler; treads from NASA’s crawler-transporter (40 x 35 m, 2,721 t, eight tracks of 57 shoes, Wikipedia), each shoe 7.5 ft across the tread and 1.5 ft along it (NASA Kennedy fact sheet, as quoted by a search); depth ours |
| dewback, ronto, eopie | see the recipe | sizes from `sizes.json`; shapes ours, after a monitor lizard (dewback), the bantha (ronto) and a dromedary’s two-padded foot (eopie, Sci. Rep. 2020, s41598-020-60795-9) |
| a footpath | 0.55 to 0.75 m wide, 2 to 4 cm below the ground beside, packed, larger stones moved off, 2.7% brighter | Nir et al. 2023, Front. Earth Sci., Judean Desert paths (feart.2023.1148101); old paths 0.76 to 1.6 m |
| mud cracks | spacing about 3 x the layer’s thickness, cracks 3 to 51 mm wide | Goehring, arXiv 1211.6762 (lab clay); US Army ERDC TR-01-4 (playas) |
| rills | 0.05 to 0.3 m wide, up to 0.3 m deep | Knighton 1998, as cited in a geomorphology chapter; ours the shallow end for a wash that last ran months ago |
| walls of a print | dry sand’s angle of repose, 33° (ours) | loose sand slumps to it; silt holds a near-vertical cast, as the Namibian Holocene footprint study found for firmer ground |

What the searches did not give, and is ours until a photograph says otherwise: how fast blown sand fills a print and takes its rim (`age` in the recipe), the rim’s share of the pressed-out volume, the colour of turned sand.

## The tool

`scripts/houdini/world/weathering/traces/`, plain Python with numpy, no Houdini needed for the maps:

| file | what it owns |
| --- | --- |
| `field.py` | noise and Voronoi hashed from the seed and the place in metres (two tiles agree at their edge), blurs |
| `stamps.py` (tested) | one print: its pit, wall and rim. Each shape is a signed distance built from ellipses and capsules: a lugged boot with heel strike and toe push-off, the bantha’s round pad with toenail nicks and the cracked sole of an elephant, the dewback’s five clawed toes, the ronto’s three, the eopie’s two pads. The wall runs at the ground’s angle of repose; the rim holds exactly the share of the pit’s volume the ground pushes out, counted on the samples |
| `ways.py` (tested) | where traces go: least effort over the land with Tobler’s hiking function (Tobler 1993), dearer over scree and rock; every foot put down along a way at the walker’s step, stride, step width and toe-out |
| `exr.py` (tested) | OpenEXR files written from numpy, a band of rows at a time (the PC’s Python has no EXR library); checked against Houdini’s own reader |
| `look.py` | a quick lit look at a height map with cast shadows, for rounds between renders, never for judging |
| `ground.py` | every trace that is not a single print, and the sum of all of them over a window of ground: worn paths and trodden streets (with churned bowls where a street is busy), the crawler’s, wheels’ and tails’ grooves with their berms, dried mud plates and cracks, salt, rills down the land’s fall, the landing ring with radial grooves and gear pads, the bays’ oil, soot and scorch. It reads the land’s 1 m masks only for the block it needs |
| `layer.py` | the USD layer: overs on the surfaces’ clean material that add the traces’ height to its displacement, scale its roughness and darken or stain its colour; nothing of the clean ground is copied |
| `traces.py` | the command: builds the causes (routes, walkers, machines, ship and bays), cuts the ground into bands for four processes, writes the maps and the layer, and publishes |
| `frames.py` | the frames with and without the traces, in Houdini’s Python, on the weather lane’s sky, camera and air |

Run its tests beside the files: `python -m unittest discover -s scripts/houdini/world/weathering/traces`.

Run it (heavy: through the PC’s queue):

```
python traces.py canyon --shot walk --workers 4 [--land mouth-v2]
python traces.py town --shot street --workers 4
python traces.py canyon --shot walk --crop=5370,1560,10,7.5 --look look.png   # a look at 10 x 7.5 m, under a minute
```

It takes about 3 s for each million samples on four processes; the far map of one 40 m patch at 5 mm is 64 million samples, the near box at 2 mm 130 million.

## What comes out

`tatooine-master/weathering/traces/<shot>/v001/`, never overwritten; `<shot>/current.json` names the live version and `<shot>/traces.usda` points at it.

| file | what is in it |
| --- | --- |
| `far_A.exr`, `far_C.exr` | over the whole clean patch, at its own grid (5 mm in the canyon, 1 cm in the street): A = height in metres (R), how much of the clean ground’s own relief is flattened (G), roughness factor (B), colour factor (A); C = a stain, premultiplied (oil, soot, scorch, salt) |
| `near_A.exr`, `near_C.exr`, `cover.exr` | the same at 2 mm over the box the camera sees within 20 m, and where it applies |
| `masks.exr` | path, prints, turned, mud, salt, rill, blast, oil, soot, scorch, 0 to 1, for whoever needs to know where a trace lies (placement, dust) |
| `traces.usda` | the layer; put it above the clean ground of its shot in `stage/layers.json` |
| `causes.json` | every route, walker and machine, so a trace can be traced back to why it is there |
| `meta.json`, `preview.png` | frames, sizes, seed, land version, and a lit look of the far map |

## How it is checked

To be written with the first frames.

## What failed, and why

- The first crop of 10 x 7.5 m took three minutes: every line was measured at every sample, and noise was made again for every step. Lines are now cut to 1 m pieces and kept only near the window, the noise is drawn once for a whole line, and the land is read at 10 cm instead of 2 mm. Now about 3 s a million samples.
- The town first made 821,888 prints, for every street in the town; the streets are now cut to the patch and 30 m round it (14,282).
- Karma reads the displacement bound as `primvars:karma:object:displacebound`; the first layer said `displacementbound`, which Karma ignores.
- Land version 1’s canyon floor is a closed pit; the canyon’s routes wait for version 2 (`--land mouth-v2`).
- The first street layer (v001) wrote its material’s `over "World"` and its mesh’s `over "World"` as two root prims; USD refuses a layer that does, and Karma drew the clean ground without a word. The layer now writes one tree, and a test reads it back.
- The first street frame used the town’s test houses from before the plan moved its street camera, so it looked into a wall. The frames now take the town lane’s working town (`town/work/grey.usd`), its camera and its person, and cut a hole in its ground under the stand-in.
- Wall drifts first took the nearest wall’s height, so every corner had a step; each wall now builds its own bank and the highest wins.
- The first sheet of prints had seams across the dewback’s and the ronto’s pits, from pressure that stepped instead of ramping; and the dewback’s toes fanned evenly like a starfish. Ramped, and the toes given a lizard’s lengths (the fourth longest).
