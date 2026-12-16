# Terrain from the air: from scratch against the current

The owner, 16 December 2026, through the orchestrator: “Also add a session for how to make terrain that is generating and generated photorealistic and look really good from flying in atmosphere”, and, to every lane, to “rip apart the current stuff and see from scratch vs adding to current and compare to see whats best”, with “no polygons and low models and handmade” anywhere. This note does that comparison for the ground as a pilot sees it, from about 100 m to the top of the air, on a generated planet. It is written by the “Terrain from the air” lane; the measured findings it rests on are in `docs/superpowers/evidence/terrain-from-the-air/README.md` (pull request #3055). It decides nothing: the body and the ray march are the Astra planet lead's (`docs/superpowers/specs/2026-12-16-one-planet-from-orbit-to-standing-design.md`, pull request #3004), the forms are the terrain generation lead's.

## The two ways

- **The current: a ray march a pixel.** A hosted planet has no ground mesh. Astra's full-screen program (`src/astra/terrain.js`'s `intersectTerrain`, `trCloseHit`, `trShadeSolid`) finds, for each pixel, where its ray meets the height function and shades it there. The site's own things and the ground they touch are three.js meshes drawn into that frame.
- **From scratch: a mesh planet.** What flight games and planet engines of the last decade ship: a cube-sphere of quadtree tiles, each a grid of vertices made from the height function (on the GPU or in workers) as the camera nears, split by screen-space error, with geomorphing between levels so a vertex slides to its finer height rather than jumping; shading by tiled materials and textures blended by slope, height and biome. Public descriptions of this family: Ulrich's chunked LOD (2002), Strugar's CDLOD (2010), Losasso and Hoppe's geometry clipmaps (2004), Cesium's screen-space error on 3D Tiles, and the planet engines of Outerra, Elite Dangerous's planets and Star Citizen's planets as their developers have presented them.

## Judged on what shows from the air

| what the pilot sees | the current (ray march) | from scratch (mesh planet) |
| --- | --- | --- |
| polygons, facets, triangle silhouettes | none in the ground itself: there are no triangles. The polygons the owner sees are the site's meshes (the 4 to 8 m leaves the ship stands on, the scatter, the blocks) and, until `landforms` (#3032), the 8-bit crater atlases' facets in the height | the ground is triangles: silhouettes and grazing hills show them unless tiles are fine to a pixel, which costs vertices in proportion to the screen |
| ground that moves (“generating”) | **today it swims**: under about 400 m of clearance the near kilometre is a plane through the eye's foot, refitted every frame (10 to 21 m typical swing as a hill is passed at 50 m, up to 80 m); the near patch fades with the eye's height; the relief grows from 0 at 1.48 radii to full at 1.18 on the dive. All three are rules in the march, not limits of the method | pops at every split unless geomorphed; with geomorphing, vertices still slide as the eye moves (by design, small); a tile not yet made shows its parent or a hole while it streams |
| detail at the scale of a pixel | per pixel by construction: an octave is added where it is larger than the pixel's footprint (`relief` already drops octaves by footprint), at any height, with no streaming | detail below a triangle comes from normal and displacement maps, which must be streamed or generated per tile; geometry detail is capped by the tile budget |
| the same ground for the picture and for the ship | the CPU twin (`terrainHeight`) is the same function; they differ today only where the march draws the eye's plane instead of the function, and where the site's mesh sags between vertices | the same mesh can be the collision, if collision uses the tile the picture drew; a mesh of the same function at another level is other ground |
| shadow of hills on hills at a low sun | `trShadeSolid` reads the height toward the sun at eight spans from H·0.014 doubling by 2.46 (84 m to about 46 km on ice) within 0.09 radii: soft horizon shadow from the function itself, no map | shadow maps (cascades) over a mesh, or a baked horizon map a tile; cascades flicker and run out of reach at kilometres |
| aerial perspective | the air lane's march over the same ray; one model for ground and sky | the same models exist for meshes (Hillaire's aerial-perspective volume); one model either way |
| precision on a planet of 1,700 to 6,000 km | float32 on a unit sphere resolves about 0.6 m of position; the march works relative to the ground under the eye (`trReliefOffset`) so it reaches the metre | tiles relative to their centre and a floating origin: a solved problem |
| cost on a weak chip | every pixel marches, every frame; Low drops steps and resolution, so cost scales with pixels | vertices scale with tiles on screen; the shading of tiled materials is cheap; streaming costs worker time and memory |
| what the site's own meshes need | a depth the march does not give them (`hosted/depth.js` draws the leaves to depth) and Astra's air before the film (the air lane) | they share the mesh world's depth and fog |

## The verdict

**Keep the ray march; rip out the three rules that make it look generated.** A mesh planet from scratch would bring the one thing the owner names as wrong (polygons, and pops while tiles stream) into the ground, which has none today, and would put a year of Astra's ground (relief, cover, plants, air, cloud) behind a rewrite. What reads as “generating” from the air is not the method; it is three choices inside it, each measured or read from the code:

1. **The eye's plane** under 0.065 H of clearance: the near kilometre is drawn on a plane refitted every frame. To go: the function's own height at every ray point, relative to the ground under the eye, once `landforms` (#3032) has removed the 8-bit atlases the plane was there to avoid (`docs/superpowers/left/orbit-planets/astra-the-near-ground-moves-with-the-eye.md`).
2. **The near patch faded by the eye's height** (0.013 H to 0.025 H): stones and swells appear and vanish as the ship climbs. To go: fade by the patch's size in pixels at that distance.
3. **The relief scaled on the dive** (`reliefScale`, 1.48 to 1.18 radii): mountains grow out of a smooth sphere. To go: drop octaves by footprint, never scale the height.

**Take from the mesh family what it does better.** Its rules apply to the meshes the site still draws on a hosted planet, and to the worlds Astra does not host: split by error in pixels, geomorph inside a range, the touched ground refined under the ship until its sag is under a few centimetres (the planet lead's design says the same). And its materials discipline: the ground seen from 100 m to 10 km is shaded by scanned materials at their measured albedo and roughness, blended by slope, height, wetness and biome, with the macro variation of real ground (the owner's rule of 16 December: scanned, highest quality, nothing handmade or cartoon), never by noise painted as colour.

## What the air needs that neither way gives for free

- **Middle-distance texture.** From 300 m to 3 km a pixel covers 0.3 to 30 m: too fine for the planet-scale colour map, too coarse for a 2 to 4 m scan tile, which tiles visibly or averages to grey. Flight games answer with a far-material layer (the scan's own colour at a larger scale, stochastically tiled) and a satellite-like albedo field with variation at 50 m to 5 km. Astra's `trLand` has the planet-scale map and the near scans; the band between is the lane's next measurement.
- **Self-shadow at a low sun across the near kilometre.** `trShadeSolid` tests the horizon only beyond 84 m (on ice); the near patch's shadows come from the patch march. Whether the two join without a seam at the hand-over is to be seen in a flown pair.
- **One air for the ground and the site's things.** The air lane's pull request after #3033.

## Sources

- Ulrich, “Rendering Massive Terrains using Chunked Level of Detail Control”, SIGGRAPH 2002 course notes.
- Losasso and Hoppe, “Geometry Clipmaps: Terrain Rendering Using Nested Regular Grids”, SIGGRAPH 2004.
- Strugar, “Continuous Distance-Dependent Level of Detail for Rendering Heightmaps” (CDLOD), Journal of Graphics, GPU, and Game Tools, 2010.
- Cesium, 3D Tiles specification (screen-space error and hierarchical level of detail), Open Geospatial Consortium community standard.
- Hillaire, “A Scalable and Production Ready Sky and Atmosphere Rendering Technique”, Eurographics Symposium on Rendering 2020.
- Quilez, articles on ray marching height fields and on derivative-damped fractal noise (iquilezles.org).
- Outerra, Elite Dangerous and Star Citizen planet rendering: the developers' public talks and blog posts. Their internals are not published in full; what is said of them above is the family they belong to, not their code.
