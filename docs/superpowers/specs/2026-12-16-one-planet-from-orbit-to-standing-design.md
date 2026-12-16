# One planet from orbit to standing: the design

The owner, 2026-12-16, after flying low over a generated ice world on the live site: “it looks like a painted texture for the ground and nothing is photorealistic or good”, “This is for any generated planet we need it perfect”, and: “spawn 2-3 fable agents to work on making the entire flying atmospheres and stuff realistic. I don't know why it would be different than the ground and why there would be polygons and those weird things for that. Look at photorealistic libraries and stuff too to help you and accurate terrain and generation and how they can work together”.

Four lanes work on a generated planet as it is flown. This page says what a planet’s picture is made of, which lane owns which layer and which files, what each layer hands the next, and the order things land in. The standard every layer is held to is `docs/health/GRAPHICS.md` (“A planet’s ground”, “Air and depth”, “Every level”).

## 1. What is wrong today, measured from the code

A generated planet is drawn by three different things, read from `main` at `76efe0a05`.

| where | what draws the ground | its finest detail |
| --- | --- | --- |
| the map, from orbit | a sphere wearing a baked picture (`src/lib/land/flight/orbitMap.worker.js`) | 256 × 128 px on Low and Mid; 512 × 256, then 2,048 × 1,024 above 200 px on screen and 4,096 × 2,048 above 750 px: about 9 km a texel on a 6,000 km world |
| the flight on a generated planet or moon (“hosted”, every one since #2698) | no mesh: Astra’s ray tracer in one full-screen program (`src/astra/terrain.js`, `shader.js`), 5 draw calls and 6 triangles a frame | the far field stops at a 345 m octave; under the eye a 512 px noise tile at 1 to 2 m a sample (`trField`); one scan pair for the whole frame |
| the site’s own things on that planet (ship, rocks, blocks, landmarks, the ground the ship and walker touch) | three.js meshes drawn into Astra’s frame (`src/components/expanse/flight/hosted/hook.js`); the ground mesh to depth alone (`hosted/depth.js`) | a 256 m leaf of 33 × 33 vertices on Low and Mid (8 m triangles), 65 × 65 on High and Ultra (4 m); coarser by distance, no morph (`src/lib/land/flight/quadtree.js`, `leafMesh.js`) |

1. **The ground flown over is Astra’s baseline, not the lifted one.** `src/components/expanse/flight/hosted/levels.js` switches on `plants`, `sea-optics`, `air` and `clouds` at every level. `relief` (fourteen octaves, 6 km to 0.75 m, the same function at every distance: `src/astra/relief.js`), `cover` (up to two of six scanned materials a pixel by slope, height, wetness and biome, joined by their scanned heights: `src/astra/cover.js`) and `dunes` are merged and off, held for desktop measurements that never ran (`docs/superpowers/left/orbit-planets/astra-ground-relief-and-drainage-on-by-default-the-measurements-owed.md`). So trees, air and cloud are the lifted picture and the ground under them is the old one: that is why the ground differs from the rest.
2. **The polygons are the site’s meshes, not Astra’s ground.** The ship, the walker and every rock stand on 4 or 8 m triangles while Astra draws a continuous surface; what a hill hides is cut along triangle edges; the scatter and blocks are low meshes with their own maps and the site’s light and fog, not Astra’s air. On worlds Astra does not host (rogue and authored), the ground itself is that mesh.
3. **Stripes** on far slopes and in thin cloud: the march’s step budget at a level’s quality (`int(73+45*uQuality)` ground steps; the cloud march’s `samples`) or the baseline’s marking functions (`contour()`, the glacier bands). Not yet settled; section 6 says who settles it.
4. **Where the picture changes hands.** Map to flight at the dive. Inside Astra: a smooth sphere above 1.48 radii, relief fading in to 1.18, the near patch under 0.025 of the relief height (about 150 m), blended to 0.065.

## 2. The layers

A planet’s picture is six layers. Each has one owner; an owner changes its own files and asks the owner of another.

| layer | what it is | lane | files |
| --- | --- | --- | --- |
| 1. the body | one surface from orbit to standing: the ray march, its steps and precision, the levels’ switches, the ground the site’s things touch and are hidden by, the hand-over from the map | Astra one world in flight (lead) | `hosted/levels.js`, `hosted/depth.js`, `hosted/frame.js`, `hosted/hook.js`, `src/lib/land/flight/leafMesh.js`, `hosted.js`, `quadtree.js`; in `src/astra/terrain.js` the march alone (`trCloseHit`, `intersectTerrain`, `tangentRadius`, the far march); `scripts/astra-cover-proof.mjs`’s flight subjects |
| 2. landforms | what the height function makes, with cause, at every scale; the cause fields | Astra landforms | in `terrain.js` the height functions (`terrainHeight`, `baseHeight`, `reliefGround`, their GLSL twins); `relief.js`, `ranges.js`, `plates.js`, `erosion.js`, `dunes.js`, `glacier.js`, `geology.js`, `climate.js`, `biomes.js`, `src/lib/land/flight/astra*.js`; `drainage.js` after #2745 |
| 3. the surface | what the ground is made of near the camera: layered scans, micro-relief, roughness, wetness, snow and ice as materials, the fade to the far view | Astra ground up close | `cover.js`, the ground’s shading in `terrain.js` (albedo, roughness, `trScan`, the markings), `groundmap.js`; the flight’s `groundLook.js`, `astraSurface.js`, `astraStone.js` |
| 4. cover | what stands or lies on the ground | Astra ground and cover | `grove.js`, `sourced.js`, `woodland.js`, `canopy.js`, `ecology.js`, `deadwood.js`, `rocks.js`, `jungle.js`, `leaves.js`; the flight’s `kitClutter.js`, `rockKit.js` |
| 5. air, cloud, weather | the atmosphere, aerial perspective on everything in the frame, cloud flown through; weather as particles and lying snow | Astra air and sky in flight; Astra snow and weather | `air.js`, `airatlas.js`, `airtables.js`, `cloudpass.js`, `cloudlight.js`, `cloudgate.js`, the flight’s `aerial.js`, `astraAir.js`, `skyLook.js`; weather: `precip.js`, `weather.js`, `storms.js` |
| 6. light and shadow | the sun’s shadow on the ground and on the site’s things | Ground lighting | `flightSun.js`, `sunShadowRules.js`, `flightShade.js`, `src/astra/groundlight.js`, `penumbra.js` |

`terrain.js` is shared by layers 1, 2 and 3. Until it is split by function (a pull request of the lead’s, moving text and changing none), a lane changes only the functions the table gives it and names them in its comment on the coordination issue before it pushes. Where two lanes want one function, the lead decides and writes it in its comment.

## 3. What each layer hands the next

- **Landforms to the body: one height.** `h(direction)` in metres over the datum, with its gradient, the same function on the CPU (`terrainHeight`) and in the shader, at every level and every distance. A level may leave out octaves smaller than a pixel; it never draws different ones. Landforms states a bound on `h` and on its slope for each octave band, and the march steps against that bound. A change that moves the ground adds its name to `TERRAIN_ELEVATIONS` and goes on at every level in one pull request.
- **Landforms to the surface and to cover: cause fields.** At a point: slope at the metre scale, curvature, how much water flows through, how much sediment was left, the snow line, the wind’s direction and strength. The surface places its layers by them; cover asks the same on the CPU so a rock lies where the shader drew scree.
- **The body to the surface, at each pixel:** the hit point, the distance, the pixel’s footprint on the ground in metres, the height field’s normal filtered to that footprint, the metre-scale slope. The surface returns albedo, normal, roughness and a displacement in metres. Inside a distance the body names for each level, the march adds that displacement to `h`, so a stone hides what is behind it and casts into the light’s march; beyond it the displacement is a normal alone, and the two meet with no line.
- **The body to the site’s things: the same ground.** The leaf mesh the ship and walker touch is made from `h` at the spacing the body sets; a thing’s base is seated on `h` itself, not on the triangle, so nothing floats or sinks by a triangle’s sag.
- **The body to the air: depth and height.** For Astra’s pixels the hit distance and the hit point’s height; for the site’s meshes the hook’s depth. The air returns transmittance and in-scatter for a path, one function for both, so a rock at 2 km fades as the hill beside it does. The site’s fog on a hosted planet is that function and no other.
- **The air to light: the sun’s colour and the sky’s light** at a height, for the ground, the cover and the site’s things alike.

## 4. Level of detail, and why there is no mesh to tessellate

Astra’s ground has no triangles, so it has no cracks, no pops and no morph to design: its level of detail is the pixel’s footprint. What is held instead:

- **Error in pixels, not steps in distance.** The march ends when the remaining gap is under a share of the pixel’s footprint; an octave is dropped when its wavelength is under two pixels, faded over one octave so nothing appears at a line. Normals come from the height’s gradient at the pixel’s footprint, never from a coarser grid.
- **Precision.** Each octave’s lattice position under the eye is computed in doubles on the CPU and the shader adds the camera-relative offset (`reliefPhase`, as `relief.js` does now); nothing subtracts two radii.
- **Still in motion.** A ground that is right in a still and crawls in flight is wrong: the judge’s shimmer measure (`scripts/lib/photoreal.mjs`, `shimmerExcess`, limit 25%) is taken at 2 km, 100 m and 8 m at flight speed.
- **Every level.** Low is the same switches with fewer march steps, fewer octaves over a pixel’s share and a lower resolution; `levels.test.js` holds every level to the same list.
- **The site’s meshes.** The touched ground is refined under the ship and walker until a triangle’s sag is under 5 cm at 8 m; the depth-only ground is replaced by Astra’s own depth where the frame has it, so a hill hides a rock along the hill’s line.

## 5. Libraries: learn or adopt

Astra is the site’s own code ([the decision](../../decisions/2026-12-15-astra-is-the-sites-own-code.md) of 15 December); its hosted renderer is a GLSL program on three’s `WebGLRenderer`. Surveyed for this design:

| what | verdict | why |
| --- | --- | --- |
| Bruneton and Neyret’s precomputed scattering; Hillaire’s 2020 sky (transmittance, multiple-scattering, sky-view tables and an aerial-perspective volume) | learn | the air lane’s tables (`airtables.js`) are this family; one model must serve sky, ground and the site’s meshes |
| `@takram/three-atmosphere` (MIT, 0.19.1) | learn; an adoption would need a spike, a stack page and a decision | its TSL entry needs three’s WebGPU renderer and assumes Earth’s ellipsoid; Astra’s frame is GLSL on WebGL and its planets have any radius and gas |
| `@takram/three-clouds` | learn | GLSL on pmndrs `postprocessing`, its WebGPU port unfinished; worth taking: temporal upscaling at a sixteenth, a cascaded shadow map for cloud, layers packed in one read |
| Nubis (Horizon) and Frostbite’s cloud integration | learn | the reference for cloud flown through and energy-conserving steps |
| CDLOD, clipmaps, chunked level of detail, Cesium’s screen-space error | learn, for the site’s touched ground and the worlds Astra does not host | Astra’s ground is ray-marched; these apply to the leaf mesh: split by error in pixels, morph inside a range |
| 3D Tiles renderers, CesiumJS, iTowns, geo-three and the like | neither | they stream surveyed map data; a generated planet has none |
| stochastic tiling (Heitz and Neyret), height-blended layers, macro variation, parallax with self-shadow | learn | the surface lane’s; `trScan` is already a triangle-lattice read |

The survey’s sources and what it could not verify are kept with the lead’s evidence when the first change lands.

## 6. The order

1. **The ground Astra already has, on.** `relief`, `cover` and `dunes` named at every level in `levels.js`; saved builds re-seated on the new ground’s version; frames from orbit to standing, old against new, with cost (`node scripts/astra-cover-proof.mjs flight-ice`, `flight-temperate`). The body lane.
2. **The stripes settled**, each with a pair of frames: the far slope’s (landforms, with the body), the cloud’s (air).
3. **The surface up close**: displacement in the march near the eye, real roughness, ice and snow as scanned materials, Low’s parallax steps. The surface lane, on the interface of section 3.
4. **One air for everything in the frame**: the site’s meshes through Astra’s aerial perspective. The air lane, with the hook’s depth from the body.
5. **The touched ground**: refinement under the ship and walker, bases seated on `h`, Astra’s depth for hiding. The body lane.
6. **Relief with cause** by kind of world (ice first: it is the owner’s frame), as height. Landforms.
7. **The map’s hand-over**: the orbit picture and the first frame of the flight show one ground. The body lane.

The pilot worlds (Coruscant, the Rick and Morty world) gain first and must not break: a change that moves the ground is run on both before it is handed to the merge captain.

## 7. What is tested and how it is checked

- `levels.test.js`: every level names the same switches; a ground-moving switch is on at all or none.
- `tests/elevate-baseline.mjs` stays green: with every switch off the text is the baseline’s.
- The CPU twin against the shader’s height where a test already does so (`planets.test.js`, `hosted.test.js`), on the new ground.
- `scripts/astra-cover-proof.mjs flight-ice` and `flight-temperate`: seven heights, old against new, Ultra and Low, with draw calls, frame time, the judge’s repetition, straight-line and shimmer measures. Software frames are the lanes’ own check; the owner’s pictures are drawn on his GPU from a PICTURE REQUEST line.
- A bound, a blend or a curve that a layer relies on is proved in Lean as the rules say.

## 8. Not in scope

Cities (their own lane), named worlds’ landmarks, the sea’s waves, rogue and authored worlds’ own ground beyond what section 4’s last point gives them, and any new dependency.
