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

Run its tests beside the files: `python -m unittest discover -s scripts/houdini/world/weathering/traces`.

## What comes out

To be written with the first published layer: `tatooine-master/weathering/traces/<shot>/v001/`.

## How it is checked

To be written with the first frames.

## What failed, and why

- The first sheet of prints had seams across the dewback’s and the ronto’s pits, from pressure that stepped instead of ramping; and the dewback’s toes fanned evenly like a starfish. Ramped, and the toes given a lizard’s lengths (the fourth longest).
