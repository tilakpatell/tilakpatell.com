# The rock baker

`scripts/asteroid-bake.mjs` turns a measured asteroid shape model, or a rock it generates itself, into one hero rock: a ladder of GLBs, the same rock at about 150,000, 30,000, 6,000, 1,200 and 250 triangles, each with its own PBR maps baked from the full measured surface. It runs on the processor only: no GPU and no Blender. The design is `docs/superpowers/specs/2026-12-14-asteroids-design.md`, part 1.

## Run it for Bennu

```
node scripts/asteroid-bake.mjs bennu --setup --fetch
```

- `--setup` makes the worker’s venv and installs its pinned tools. Without it, a missing venv prints the two commands that make it.
- `--fetch` downloads the source kernel (108 MB) with `curl`. Without it, a missing kernel prints the command. Nothing else ever touches the network.
- `--dir <folder>` is where the venv, the download and the work files live: `scripts/.cache/asteroid-bake` unless given, or `ASTEROID_BAKE_DIR`. It is not committed. The layout is `venv/`, `src/<id>/` (downloads only, no code beside them) and `work/<id>/`.
- `--small` bakes the 12.6 m model (12,288 plates) in about two minutes and leaves its GLBs in `work/<id>-small/out/`. It is for trying a change, never for the site.
- `--assemble-only` packs the GLBs again from the work folder’s baked maps, for a change of `--quality` (WebP, 90 unless given).
- `--ao-samples <n>` is the occlusion rays a sample over its hemisphere, 128 unless given.

It writes `public/models/universe/rocks/<id>-<triangles>.glb` for each level and `public/models/universe/rocks/<id>.json`, the rock’s record: each level’s file, triangles, vertices, bytes and map sizes, the source file, its plate count, licence and credit, and the rock’s size. The same inputs give the same bytes. Previews of the 30,000-triangle level’s normal, occlusion and height maps at 512 pixels go to `work/<id>/preview/`.

## What it does

1. **Source** (`bake.py source`). Reads the DSK’s vertices and plates with SPICE. The kernel is in kilometres, in the body’s own frame, plates wound anticlockwise seen from outside. The mesh is centred on the centroid of its volume and scaled so the sphere of equal volume has radius 1 (Bennu: 244.62 m, kept in the record as `meanRadiusM`); the spin pole, the body’s +z, becomes the GLB’s +y.
2. **Two layouts** (`bake.py unwrap`). The 150,000 and the 30,000-triangle levels are each cut from the source by quadric error and unwrapped by xatlas. The charts are cut on a copy of the mesh smoothed by 3 % of the radius, with the same triangles: cut on the rubble itself a 30,000-triangle Bennu falls into about 900 charts, and no cheaper level could keep that many seams.
3. **Three cheaper levels** (`cutLevel`). 6,000, 1,200 and 250 triangles are cut from the 30,000-triangle level with meshoptimizer’s simplifier, which only drops vertices: each one left keeps its position and its UV, so the four levels read one layout. A level whose cut cannot reach its count gets its own unwrap instead, and the record says so (`uv`).
4. **Maps** (`bake.py bake`), for every level, at 4096, 2048, 1024, 512 and 512 pixels. Each sample finds its point on the level, looks out and back along the level’s normal for the source (Embree), and takes:
   - the **normal**, in tangent space, +y up as glTF has it;
   - the **occlusion**: 128 rays over the hemisphere at the source point, each counted by its cosine, against the whole source. The directions are one fixed set, so the map has no grain;
   - the **height**: the signed distance from the level to the source along the level’s normal.
   A 4K texel takes one sample; the smaller maps take 4 or 16 and keep the mean, because a texel wider than the source’s plates would otherwise pick one plate of several. A texel no triangle covers takes its nearest covered one within a few texels of a chart, so the mips stay on the chart; past that the map is flat.
5. **GLBs** (`buildGlb`). gltf-transform; WebP pictures (`EXT_texture_webp`), meshopt compression (`EXT_meshopt_compression`), 16-bit attributes (`KHR_mesh_quantization`). Each is read back and checked before the record is written.

`scripts/asteroid-bake.test.mjs` covers the Node half (the ladder, the cut, the GLB and the record) and runs with `npm test`; the worker is tried by `--small`.

## A generated rock

```
node scripts/asteroid-bake.mjs frag-a --setup
```

A rock in `ROCKS` with `kind: 'generated'` has a seed and parameters instead of a kernel. Nothing is fetched. The driver draws the plan (`rockPlan`: every seeded choice as plain numbers, `work/<id>/plan.json`), `bake.py generate` carries it out and writes the same source arrays the DSK step writes, and the unwrap, the cuts, the bake and the packing run as they do for Bennu. The same seed and parameters give the same files. `--small` makes the same plan on a mesh a thirty-sixth the size.

`frag-a` is a collisional fragment, an S-type rock given a mean radius of 180 m (a name for its size, not a measurement). Its record’s `source` is `{ kind, seed, parameters, generator, sha256, plates, vertices, licence }`: `generator` is the generator’s version, `sha256` is of the generated mesh.

What the generator does, in order (sizes in mean radii):

1. **The mesh.** An icosahedron with each face cut 384 ways: 2,949,120 triangles, about what Bennu’s measured model has, so the two are baked from like sources.
2. **The body.** A ball cut by three to six planes that face well apart, each 0.5 to 0.8 of the radius from the centre, blended by a soft minimum (sharpness 24) so an edge is worn and not a knife; one or two wide shallow hollows; then stretched to the fragment’s proportions. Fragments of a catastrophic break have axes near 2 : √2 : 1 (b/a about 0.7, c/a about 0.5) in laboratory impacts and among small asteroids and boulders alike (Michikami and others: Fujiwara’s fragments, Itokawa’s and Ryugu’s boulders); b/a is drawn from 0.6 to 0.85 and c/b from 0.6 to 0.9, nearer the middle than the ends. `frag-a` drew 1 : 0.72 : 0.54.
3. **Its roughness.** Five octaves of plain gradient noise, 8.5 % of the radius either side at the first and half at each one after, read at each point’s place in space and pushed along the line from the centre. Ridged noise this large (generator 1) left long sharp creases that read on a flat break as the lines of a contour map.
4. **Craters.** 220, sizes from the cumulative law N(>D) ∝ D^-2.5 between 2 % and 45 % of the mean radius, one drawn from each equal share of the law so the few large ones are always there (`frag-a`: the largest 0.23, then 0.15, 0.11). Each is a parabolic bowl 0.12 to 0.15 of its diameter deep (the depth to diameter of fresh simple craters on Gaspra, Ida and Eros, against 0.2 on the Moon), with a rim 4 % of the diameter high that falls away over half a radius outside. A seeded age from 0 to 1 takes up to 55 % of the depth and 85 % of the rim and rounds the crest into a plain dip. A crater under 12 % of the radius is worn at least 0.9 × (1 − D / 0.12): the regolith shaken across a small body fills a small bowl first, and fresh small bowls read as the holes of pumice. Largest first; they overlap. The method, kernels stamped at power-law sizes, is Li, Weller and Zachmann’s (A&A 659, A176).
5. **Boulders.** The kernel turned over: half an ellipsoid (b/a 0.55 to 0.85) cut by one tilted flat, so a block has a face and an edge. 32,000, cumulative index -2.7 (measured: Itokawa -3.05, Ryugu -2.65, Bennu -2.5), 1 % to 8 % of the mean radius across (a block under 1 % is under three of the mesh’s triangles), and one block of 20 %, a tenth of the body, as Itokawa and Bennu each have: a rubble skin, not clay. They crowd in three to five seeded patches, about eight times as dense as the smooth seas between them (Itokawa’s Muses Sea) and are thinned to 15 % on the floor of a crater young enough to have cleared it. Where two overlap the taller shows.
6. **Grain.** Four more octaves of ridged noise, 0.4 % of the radius, down to a wavelength of about three of the mesh’s triangles.

The body and its roughness move a vertex only along the line from the centre, so the surface stays one closed sheet. A crater or a boulder pushes along the surface’s mean normal under it instead, held within 40° of that line, so a bowl sits square in a facet that leans; and only where the surface already faces the push, so nothing folds through itself. The undersides this leaves (about 5,000 faces of 2.9 million that a ray from the centre meets from behind) are overhangs, which the bake’s rays handle.

Nothing is baked into colour here either: flat base colour, roughness 1, metal 0.

To try a change of parameters without a nine-minute bake, run `bake.py generate` on a plan and draw the source itself: the generation takes half a minute, and a ray-traced picture of the full mesh is within a hair of the baked 150,000-triangle level’s. Generator 2’s parameters were chosen that way, against generator 1’s look (clay skin, pumice holes, contour lines).

## A shape model from a mesh

```
node scripts/asteroid-bake.mjs vesta --fetch
```

A rock in `ROCKS` with `kind: 'mesh'` is a body measured by someone else and published as a mesh, not a kernel: Pallas, from the VLT’s imaging via the MPCD, on Sketchfab under CC BY 4.0. (Ceres and Vesta are kernels: Dawn’s global shape models, from NAIF.) `--fetch` asks Sketchfab’s download API for the model’s GLB (the environment’s proxy signs the request) and writes it to `src/<id>/`; its hash must match the one in `ROCKS`. `meshSource` (Node, gltf-transform) lays every triangle of every mesh in the file in one list, each node’s world matrix taken and glTF’s +y made the body’s +z, and writes the arrays raw beside a record of the file. `bake.py mesh` reads them and ends as a kernel does (`write_source`). A mesh’s units are its maker’s, so the body is sized by its measured mean radius (`meanRadiusM` in `ROCKS`, with its paper). Only the shape is used: a texture in the file is not, as nothing is baked into colour (the site colours a body by its type). A file can hold the body as several overlapping shells, each with holes, rather than one closed surface: two Sketchfab models of Ceres and Vesta did, and their bakes came out full of black slits (holes to the space behind). `source.only` takes chosen primitives, but a shell with holes is no good either: such a model is not used. A source with fewer triangles than a rung gets no such rung (Pallas, 45,056: no 150,000); the site takes the next one down (`heroRocks.js`’s `loadBody`).

## A picture to judge by

```
<venv>/bin/python -I scripts/asteroid-bake/bake.py render --level <dir>/work/<id>/L150000 --out <file>.png --phase 60
```

draws one baked level with no renderer: a ray a sample from a camera six mean radii off (the same window for every rock), the level’s mesh with its normal map read through its tangents as three.js reads it, one far light at `--phase` degrees from the camera with a hard shadow, Lommel-Seeliger shading (`--shading lambert` for Lambert), grey on black. It is for looking at a bake; nothing ships from it.

## What a GLB holds

- `POSITION`, `NORMAL`, `TANGENT`, `TEXCOORD_0` and indices. Positions are quantised: the node carries the scale and offset that undo them, so take the node’s matrix with the geometry.
- One material, metal and rough:
  - `baseColorTexture`: four texels of mid grey (128). Nothing is baked into colour, no light, no cavity, no occlusion: the source has no albedo map, and the site colours a rock by its type as it draws it.
  - `normalTexture`: tangent space. Tangent space because the belt draws rocks as instances and three.js turns an object-space normal map by the object’s matrix only, not an instance’s. The file carries the tangents the map was baked against (per vertex, the sign in `w`), so the renderer and the baker use one frame and no tangent generator has to be matched. Leave the tangents in: without them three.js falls back to screen-space derivatives, which is close but not the baked frame.
  - `occlusionTexture` and `metallicRoughnessTexture`: one picture. Red is occlusion, green is roughness (1 everywhere), blue is metal (0 everywhere). `metallicFactor` is 0.
- The **height** map. glTF has no slot for one, so it is a fourth texture that no slot names, and the material’s extras say where it is:

  ```
  material.extras.height = { index, texCoord, scale, offset }
  ```

  `index` is into the file’s `textures`. A texel `t` (0 to 1) stands `offset + scale * t` off the level’s surface along its normal, in the mesh’s units (mean radius 1). three.js’s loader puts the extras in `material.userData` and gives the texture by `gltf.parser.getDependency('texture', index)`.
- `asset.copyright` is the credit line.

The pictures are sampled clamped and trilinear. All of them are linear data except the base colour.

## The source, its licence and its credit

Bennu’s shape is NASA’s OSIRIS-REx global shape model from laser altimetry (OLA), version 21, as SPICE DSK kernels in the mission’s archive at NAIF:

- `https://naif.jpl.nasa.gov/pub/naif/pds/pds4/orex/orex_spice/spice_kernels/dsk/`
- the bake: `bennu_g_00880mm_alt_obj_0000n00000_v021a.bds`, 3,145,728 plates, 0.88 m a plate edge;
- for trials: `bennu_g_12600mm_alt_obj_0000n00000_v021a.bds`, 12,288 plates.

NASA’s science data is released under CC0: <https://science.data.nasa.gov/about/license>. The credit line, in every GLB and in the record:

> Shape model: NASA/Goddard/University of Arizona (OSIRIS-REx), via NAIF

Eros and Itokawa are Robert Gaskell’s shape models from their missions’ cameras, as SPICE DSK kernels in NAIF’s generic kernels (`https://naif.jpl.nasa.gov/pub/naif/generic_kernels/dsk/asteroids/`), 3,145,728 plates each (`_512q`), with a 49,152-plate `_64q` for trials:

- 433 Eros (NEAR Shoemaker MSI): NASA science data, CC0. Credit: *Shape model: R. Gaskell, NASA/JHUAPL (NEAR Shoemaker MSI), via PDS and NAIF*. A plate edge is about 30 m on a body 34 km long, so its relief is the large craters and grooves, not boulders.
- 25143 Itokawa (Hayabusa AMICA): JAXA’s data, free to use with the credit (<https://global.jaxa.jp/policy.html>). Credit: *Shape model: R. Gaskell et al., ISAS/JAXA (Hayabusa AMICA), via PDS and NAIF*.

`public/models/universe/rocks/credits.json` holds one entry a rock (`source`, `name`, `authors`, `license`); the driver writes its rock’s entry from `ROCKS` on every full run. A generated rock is the site’s own and needs no credit.

## Tools and their licences

The Node half uses what the repository already has: `@gltf-transform/core`, `extensions` and `functions` (MIT), `meshoptimizer` (MIT) and `sharp` (Apache-2.0; libvips LGPL, linked, not changed).

The Python half lives in a private venv and is never shipped:

| tool | version | licence | does |
| --- | --- | --- | --- |
| spiceypy | 8.4.0 | MIT; it wraps NAIF’s CSPICE, free to use under NAIF’s own terms | reads the DSK |
| numpy | 2.5.5 | BSD-3-Clause | every array |
| scipy | 1.18.1 | BSD-3-Clause | the smoothing before the unwrap, the fill of empty texels, the generator’s neighbour searches |
| fast-simplification | 0.2.0 | MIT | the quadric cut to 150,000 and 30,000 triangles |
| xatlas (xatlas-python) | 0.0.11 | MIT | the UV unwrap |
| embreex | 4.4.0.post1 | BSD-2-Clause; Intel Embree inside, Apache-2.0 | every ray |
| pillow | 13.0.0 | MIT-CMU | writes the PNGs the Node half reads |

No GPL tool is needed: no Blender, no MeshLab.

## Adding a rock

Add it to `ROCKS` in `scripts/asteroid-bake.mjs`: a measured one with its kernel, licence and credit, a generated one with `kind: 'generated'`, a seed, its parameters (`GENERATED`, or a copy with changes) and a size. The worker reads a DSK’s first segment; a shape in another format needs a reader beside `read_dsk` in `bake.py`. A change to what `bake.py generate` does with a plan raises `GENERATOR_VERSION`.
