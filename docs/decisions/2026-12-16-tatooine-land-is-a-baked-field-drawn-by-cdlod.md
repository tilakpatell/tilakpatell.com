# Tatooine's land is a baked height field, drawn by a CDLOD quadtree with normals at every pixel

## Context

The owner asked for Tatooine to have "the terrain being correct and how it's supposed to be and accurate sand", photoreal and with "no simple polygons" (#3001, comments 7775265023 and 7775362922). It is built from scratch, so Astra's planet engine and the galaxy's surface code are out (Astra's pure generator functions are allowed). A world with one fixed landing region needs:

- the same ground for every player;
- the large forms made right, ahead of time: dunes grown by wind, canyons cut and softened;
- no facet or crack from 2 m on a dune crest to orbit.

## Decision

- **The land is a height field over one 24,576 m region with a fixed seed.** It is baked ahead of time; slice 1 fills it from a stand-in function.
- **It is drawn by CDLOD:** one grid patch instanced over a quadtree's patches, lifted in the vertex shader, with each vertex morphing onto its parent's grid as it nears its level's reach. No patch meets a neighbour more than one level coarser, and at the meeting edge the finer one has morphed fully, so no crack.
- **Height between samples is a Catmull-Rom bicubic,** continuous in slope, so the ground has no creases at the samples.
- **The normal is worked out at every pixel from the true surface,** the field's bicubic plus the detail octaves, not from the triangles. So silhouettes and shading carry no facets at any distance.
- **The detail is value noise on a 32-bit integer hash, written twice to the same sums:** once in JavaScript and once in GLSL. `tatooineGround(x, z)` is therefore the ground the other lanes place on.

## Consequences

- **Cost:**
  - Ultra draws about 130 to 170 patches of 8,192 triangles at a standing eye. That's about 1.3 million triangles, plus a 16-tap bicubic per vertex and per pixel.
  - Low has a quarter of the triangles and keeps the same normals, so it is the same picture, made cheaper.
- **The field is 16 MB of float heights in memory and on the GPU** at 2,049². The bake's 4,097² is 64 MB, and stays a single texture.
- **The light lane's shimmer pass reads linear depth.** The renderer uses reversed depth, so that pass must linearise to match.

## Revisit when

- The bake needs more than one region, or a globe-to-ground descent needs the field on a sphere (slice 4).
- Desktop frame times at 4K Ultra miss the budget.
