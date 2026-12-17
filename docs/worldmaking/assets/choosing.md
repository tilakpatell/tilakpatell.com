# How to choose a scan

Part of [assets](README.md). What to look at before a scan, a texture or a downloaded model is accepted, in the order that saves the most time: the cheap checks first, from the source's own record, then the checks that need the files. Each check names the Tatooine asset that taught it.

A scan that fails one check is not always dropped: some faults can be cut away or measured out ([deriving](deriving.md)). The table at the end says which.

## 1. The licence and the record

Read the asset's own record before downloading anything: licence, authors, stated size, resolution. Poly Haven gives all four in `https://api.polyhaven.com/info/<id>`; Sketchfab gives the licence label in `https://api.sketchfab.com/v3/models/<uid>`. A model with no stated size cannot be checked for size later, so it needs a measurement of its own before it is trusted. Our fetchers refuse anything not CC0 or CC BY.

## 2. Resolution by real size

What matters is not the map's pixels but its **texels a metre**: the map's width in pixels over the real width it covers.

> texels a metre = pixels ÷ real width in metres

Examples, with the values put in:

- `clay_plaster`, 8,192 pixels over a 2.0 m tile: 8,192 ÷ 2.0 = 4,096 a metre, a texel of 0.24 mm.
- `cliff_side`, 16,384 over 1.83 m: 8,953 a metre; halved to 8K, 4,476 a metre, a texel of 0.22 mm.
- `coastal_cliff_01`, a whole 92 m cliff: its UV square covers 45.3 m, so 8,192 ÷ 45.3 = 181 a metre.
- `namaqualand_boulder_02`, 2.53 m long with an 8K atlas: about 2,400 a metre as measured, less than 8,192 ÷ 2.53 = 3,238 because the atlas's islands do not fill the square.

Then compare with what the nearest camera that will see it needs: one texel a pixel at that distance. The numbers for Tatooine's shots, and the formula behind them, are on [numbers and decisions](../numbers-and-decisions.md#1-size-and-detail): 4,250 a metre at the nearest ground of today's `ground` camera (the plan keeps 6,500 as a target with a margin), 850 for `walk` at 3.5 m, 190 for `wall` at 20 m, 14 for `over`. So the long cliff at 181 is right for `wall` and too coarse for `walk`, which is why a close-up layer goes over it.

If a scan is too coarse for its nearest camera, it is not enlarged or sharpened: that adds no information and shows as blur or halos. Either a finer scan covers that distance, or a close-up layer of real grain is blended over it (the surfaces lane's second layer, the cliffs' `cliff_side` layer).

## 3. Light baked into the colour

A photograph is the surface times the light. A good scan's colour map is processed to remove the light, but none removes all of it. Light left in the colour shows as shadows that do not move with our suns, and as a stone that looks lit from two sides at once.

How to look:

- **At the map itself**, flat, not on the model: dark bands under every overhang and in every crack that are darker than the material could be are baked shade (ambient occlusion). A little is real (dirt does gather in cracks); a lot is light.
- **Against its own relief**: if bright texels sit on faces whose normal points one way, and dark texels on faces that point the other, the sun is in the map. Grain-to-grain changes that do not follow the normal are the material.
- **By its mean**: measure the mean linear albedo over the stone and compare it with the target the world's surfaces recipe sets for that material (Tatooine's limestone cap renders at a mean of 0.347, 0.309, 0.262). A map whose mean is far below the material's measured reflectance holds shade.

What we do about it: the surfaces lane keeps only a scan's grain-to-grain variation (a high-pass of its luminance) and sets the level from a measurement; the stones keep the scan's luminance pattern but move its level and hue; the cliffs move the mean and spread of log luminance ([deriving](deriving.md), step 5). One trap, which failed on the first boulder: **set the level by the mean, not the median**. Its bright grains pulled the mean up, so a median-matched stone came out at albedo 0.51 against a bed of 0.40.

## 4. Real shape, or only relief

A texture with a height map holds relief: depth along one direction, from a few millimetres to a few centimetres. It cannot hold an overhang, a block standing proud, or a ledge. A scanned model holds shape.

- For ground seen from above, relief is enough.
- For a wall, a stone, or anything with a silhouette, take a model. Tatooine's cliffs looked poured because they were a height map with one point a metre; they now take scanned models.
- Check the relief is real: open the height or displacement map. A scan's height should show the same cracks as its colour. A height made from the colour's brightness shows paint as relief, and every stain becomes a bump.
- Check its range: Poly Haven's `clay_plaster` height spans about half of its 0 to 1 range; `beige_wall_001` only a tenth. The span in metres decides whether it reads at all at the camera's distance.

## 5. Repeats

A tile repeats every tile width. At 2 m tiles, a frame looking 100 m across holds fifty repeats in a row. The eye finds a repeat when one feature (a dark stone, a crack) stands out.

- Prefer the largest tile that still has the texels a metre the camera needs. `snow_field_aerial` covers 80 m; `concrete_floor_damaged_01` 5 m.
- Reject a tile with one feature much darker, brighter or larger than the rest, or blend it with others.
- Lay tiles by hexagons, each with its own offset and turn (MaterialX `hextiledimage`, scale fixed at 1), as the surfaces lane does, and blend the hexagons with `falloffcontrast` 4 or more. Under 1 the blend is soft and relief averaged across it comes out flat in bands.
- Where a pattern must keep its direction (ripples follow the wind) or its lines (joints), tile plainly and take the variety from the land's masks.
- Prove it from far: the autocorrelation of a 40 m top view should show no peak at the tile's period (planned on Tatooine).

## 6. Seams

A tile that does not wrap shows its edge as a line wherever it is laid, and inside every hexagon when it is hex-tiled.

- **Measure it**: the mean step in height across the wrapped edges, against the mean step between neighbours inside the tile. On Tatooine's tiles they were 5 to 8 mm across the edges; after the fix, 0.14 to 0.21 mm against 0.13 to 0.22 inside (**proven**, recorded in each `surface.json`).
- The two causes found: a scan laid at a width that does not divide the tile (fit it a whole number of times, changing its size by a few per cent at most), and a slope across the tile (remove the tilt about each slab's own middle, measured round the wrap).
- On models, look at the UV island edges under a low light: a seam shows as a line in the normal map. The cliffs keep the scan's island edges (`uvseams.npz`) to treat them.

## 7. The wrong place

A scan carries the place it was made in.

- **The wrong rock.** Grey granite is not limestone; a river-rounded stone is not a stone broken off a cliff. Tatooine's stones were chosen from arid ground, broken along joints. A Sketchfab talus scan was grey granite with grass in it: dropped.
- **Life in it.** Lichen, moss and grass. Measure the green share: on `rock_face_02` 5.0% of texels were green, and they were taken out. Where green covers about a quarter or more, too much rock under it has to be invented, so take another scan (a limit of ours, not yet tested).
- **Its ground and backdrop.** Scans of stones come with the soil they lay on; scans of sets with the stage. A flat apron round a stone's foot is the scan's ground (cut away). A white plate under a talus scan, with pieces floating above it: dropped.
- **Broken meshes.** Open triangles, holes, pieces floating. A honeycombed sandstone was right for the canyon, but the cut made for the web had torn it: use the source, never someone's reduced copy.
- **Wet or dry.** A wet scan is darker and smoother than the dry material. The coastal scans' stains are deeper than a dry limestone's, so their contrast is lowered for a desert and kept for a sea world.

## 8. Size against the record

Measure the file's own bounds and compare them with the record. Within 5% passes. `namaqualand_boulder_02` measured 2.532 × 1.234 × 0.883 m against Poly Haven's 2.533 × 1.235 × 0.883. A scan whose bounds differ is in other units, has other things in it, or was scaled by its author; find out which before using it. For a built thing, compare with the world's sizes table, never with the model: Sketchfab's vaporator was 4.6 m tall against 3.5, and the sandcrawler 12.6 m wide against 20.

## What can be fixed, and what cannot

| fault | fix it | or drop it |
| --- | --- | --- |
| too coarse for the nearest camera | a close-up layer of real grain, or a finer scan for that distance | if it is the only thing the camera sees |
| some light in the colour | move the level by the mean; keep only the high-pass | if shadows of other things are in it |
| relief from the colour's brightness | rebuild height from the normal map (Frankot and Chellappa) | if there is no normal map either |
| one feature repeats | hex-tile, blend with others | if it is the whole tile |
| tile does not wrap | refit and remove the tilt | — |
| wrong colour | recolour to the bed | — |
| green under about a quarter | take it out | about a quarter or more (ours, untested) |
| its own ground | cut faces near the lowest point | if the ground is fused into the shape |
| wrong rock, wrong shape | — | always |
| torn mesh | fetch the source | if the source is torn |
