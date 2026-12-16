# Climate and biomes lane: pictures

Never merged. Pelara (`u1:mw:0:2`), equirectangular, from `src/astra/climate/` on `claude/astra-climate-biomes` (#3184), 64 cells a face.

- `pelara-biomes-64.png`: biome weights blended in colour (ice white, tundra grey-green, alpine grey, boreal dark green, temperate green, grassland yellow-green, savanna ochre, desert sand, rainforest deep green, wetland teal), shaded by height.
- `pelara-precipitation-64.png`: a year’s precipitation, log scale, red under 100 mm to green over 3,000 mm.

- `run49823172291-flight-temperate-sheet.jpg` and `run49823172291/`: desktop run 49823172291 (RTX 5090, main 7b1a1ae0d), `astra-cover-proof flight-temperate`. The sheet’s rows are orbit, 2 km, 100 m, standing, 8 m Ultra and 8 m Low. Its left column is the hosted switches (old) and its right adds relief, dunes and cover (new). The folder holds the run’s own 3840-wide webps.

- `foliage-1/`: plants on the ground as drawn, from `scripts/climate-shots.mjs` (branch `claude/astra-climate-shots`), software GL at 1920×1080. Pelara at 43.5° N 123° W, temperate forest. 4.29 M plants placed by `src/astra/climate/scatter.js` and drawn with the site's scanned northern red oak and black spruce (PlantCatalog, CC BY 4.0; near and mid models, then billboards of their far model), with grass tufts from the fields. Frames: `forest-from-2km`, `edge-and-meadow-from-200m`, `standing-in-grass`, and `sheet.jpg` with all three.
