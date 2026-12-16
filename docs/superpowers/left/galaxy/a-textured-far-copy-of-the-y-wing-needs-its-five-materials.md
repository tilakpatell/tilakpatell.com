# A textured far copy of the Y-wing needs its five materials in one atlas

The A-wing's far copy is textured now (`scripts/galaxy-lod.mjs`'s `TEXTURED`, #3030). The Y-wing's is still the 1,500-triangle vertex-colour bake, because a textured copy cut from `public/models/galaxy/ywing.glb` keeps its five materials. That makes five draws and 1.5 MB, against the far copy's rule of one draw. At the switch size the current copy matches the near model reasonably, so the gain is smaller than the A-wing's.

To make it one draw, pack the materials into one atlas:
- **Materials:** `Mat_Ywing_01_Body_LOD`, `Mat_Ywing_01_Wings_LOD`, `R2D2_1001_MAT`, `R2D2_1002_MAT` (and drop `Mat_Ywing_01_Glass`: 40 triangles, no UVs).
- **Their maps:** a WebP colour map at 512 on the body and wings. Everything else is KTX2 at 256 or 512, which `sharp` cannot read here. Decode them in the browser (three's `KTX2Loader`, drawn to a canvas) or from the game's unpacked PNGs (`lab/assets/bf2017/unpacked`, not in a cloud container).
- **Wrapped UVs:** the UVs repeat outside 0 to 1 (body −0.83 to 1.00, wings −1.00 to 0.00, one droid 1.00 to 2.00). Give each material a padded cell that holds its texture wrapped a quarter beyond each edge. Shift each triangle by the floor of its smallest u and v into that cell. Check that no triangle spans more than the padding.
- **Then:** one material, cut to 6,000 triangles with maps at 512 (as `TEXTURED` does), and checked at the switch size against the near model and the old copy.

On the 16 December orchestrator list; not started for lack of a clear gain.
