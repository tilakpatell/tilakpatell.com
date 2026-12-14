# Imperial fleet

The ship meshes, hull plating, cockpit graphics and orbital backdrop were built for the browser viewer. These are original interpretations of the film designs. No Battlefront files were used to make them.

- `star-destroyer-8k.glb` is the 1,600 m Imperial II, bow along −Z. Its panel colour texture is 8192 × 8192. Surface normals, roughness, machinery and emissive detail have their own maps. It uses glTF mesh instancing and Meshopt compression.
- `tie-*.glb` contains the fighter, interceptor, bomber, Advanced, Striker and Defender, pointing along +Z. The glass, seat, controls, solar panels and rear engine lights are part of each model. Fine detail uses geometry and repeating material maps.
- `-far` and `-lo` files are single-mesh versions for distant traffic. The flight code fits each mesh to its own bounds. Moving exhaust is drawn by the renderer.
- `interior/` holds the bridge and hangar metal from Rob Tuytel’s [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) and the passage wear from [ambientCG Metal 038](https://ambientcg.com/a/Metal038), both CC0. Full scans use lossless WebP. The `-sm` files serve smaller devices and data saving.
