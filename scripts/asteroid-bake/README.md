# The rock baker

`scripts/asteroid-bake.mjs` turns a measured asteroid shape model into one hero rock: a ladder of GLBs, the same rock at about 150,000, 30,000, 6,000, 1,200 and 250 triangles, each with its own PBR maps baked from the full measured surface. It runs on the processor only: no GPU and no Blender. The design is `docs/superpowers/specs/2026-12-14-asteroids-design.md`, part 1.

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

The site’s credits (`src/data/modelCredits.json` or `public/cc0/README.md`) take that line when the rock is first drawn.

## Tools and their licences

The Node half uses what the repository already has: `@gltf-transform/core`, `extensions` and `functions` (MIT), `meshoptimizer` (MIT) and `sharp` (Apache-2.0; libvips LGPL, linked, not changed).

The Python half lives in a private venv and is never shipped:

| tool | version | licence | does |
| --- | --- | --- | --- |
| spiceypy | 8.4.0 | MIT; it wraps NAIF’s CSPICE, free to use under NAIF’s own terms | reads the DSK |
| numpy | 2.5.5 | BSD-3-Clause | every array |
| scipy | 1.18.1 | BSD-3-Clause | the smoothing before the unwrap, the fill of empty texels |
| fast-simplification | 0.2.0 | MIT | the quadric cut to 150,000 and 30,000 triangles |
| xatlas (xatlas-python) | 0.0.11 | MIT | the UV unwrap |
| embreex | 4.4.0.post1 | BSD-2-Clause; Intel Embree inside, Apache-2.0 | every ray |
| pillow | 13.0.0 | MIT-CMU | writes the PNGs the Node half reads |

No GPL tool is needed: no Blender, no MeshLab.

## Adding a rock

Add it to `ROCKS` in `scripts/asteroid-bake.mjs` with its kernel, licence and credit. The worker reads a DSK’s first segment; a shape in another format needs a reader beside `read_dsk` in `bake.py`.
