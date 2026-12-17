# Materials in MaterialX for Karma

Part of [Houdini, step by step](README.md). How every material in the world is written: MaterialX Standard Surface authored with `pxr` straight into USD, read by Karma XPU on the card. Which nodes have been used and render, how relief becomes displacement in metres, how colour and roughness come from scans, how layers are blended, and the names Karma needs on a displaced mesh.

**Where it stands, 17 December.** Every node listed below is in a material that Karma XPU has rendered without error in a frame on 16 or 17 December: the surfaces lane’s rig frames, the stage’s frames with `ground_mouth.usda`, the town’s grey frames and the sky’s calibration frames. Whether each is *right* (whether the ground reads as real) is still being judged, so the recipes are **in test** unless said.

MaterialX is an open standard for describing a material as a graph of nodes; each node has an id such as `ND_image_color3` (“node definition: image, colour output”). Karma XPU compiles the graph for the card. A material written in MaterialX also opens in other renderers, which is part of why it was chosen over Karma’s own shaders.

## Writing a material without the window (proven)

Nobody builds these in Houdini’s Material Library. Each lane writes them with `pxr` (`surfaces/library.py:63`, `stage/ground.py`, `town/house_look.py`, `walls/long_publish.py:54`):

```python
mat = UsdShade.Material.Define(stage, '/World/Looks/<name>')
s = UsdShade.Shader.Define(stage, mat.GetPath().AppendChild('surface'))
s.CreateIdAttr('ND_standard_surface_surfaceshader')
s.CreateInput('base_color', Sdf.ValueTypeNames.Color3f).ConnectToSource(albedo.ConnectableAPI(), 'out')
mat.CreateSurfaceOutput('mtlx').ConnectToSource(s.ConnectableAPI(), 'out')
mat.CreateDisplacementOutput('mtlx').ConnectToSource(disp.ConnectableAPI(), 'out')
```

The outputs must be on the `mtlx` render context (`outputs:mtlx:surface`, `outputs:mtlx:displacement`), or Karma does not see them. Every material lives under `/World/Looks/` ([putting it together](usd.md)).

## The nodes in use (proven to render on Karma XPU)

| node | used for | where |
| --- | --- | --- |
| `ND_standard_surface_surfaceshader` | every surface | all lanes |
| `ND_displacement_float` | relief in metres along the normal, `scale` 1 | surfaces, stage, walls, town |
| `ND_image_color3`, `ND_image_float`, `ND_image_vector3` | textures | all |
| `ND_hextiledimage_color3` | tiling without visible repeats | `surfaces/library.py:90` |
| `ND_geompropvalue_float`, `ND_geompropvalue_vector2` | reading a mask primvar or `st` off the mesh | `stage/ground.py`, `walls/long_publish.py:57` |
| `ND_position_vector3` (`space` world or object), `ND_normal_vector3` | texture coordinates from position; triplanar weights | `library.py:74`, `house_look.py:150` |
| `ND_fractal3d_float`, `ND_worleynoise3d_vector2` | the wander of a border; cells | `stage/ground.py`, town |
| `ND_normalmap_float` | a scan’s fine normals (below) | `walls/long_publish.py:72` |
| `ND_ifgreater_float` | sinking the land under the close patches | `stage/ground.py:175` |
| arithmetic: `add`, `subtract`, `multiply`, `divide`, `max`, `clamp`, `mix`, `power`, `absval`, `smoothstep`, `dotproduct`, `separate2/3`, `combine2`, `convert_color3_vector3` | everything between | all |

Not yet tried in a frame: OpenPBR Surface (the wear tool maps to it when a clean shader is OpenPBR), `ND_triplanarprojection`, `ND_noise3d` for millimetre detail, volumes.

## Colour spaces (proven)

Set on each file input with `GetAttr().SetColorSpace(...)`:

- **Colour maps** (albedo): `srgb_texture`.
- **Everything else** (height, roughness, normals, masks, data EXRs): `raw`. A height map read as sRGB is bent by the gamma curve: its middle is moved and the relief is wrong in a way that looks like softness.
- **Karma 22 renders linear Rec.709**, the OCIO role `scene_linear` of its own configuration, **not ACEScg**. Albedo values are linear Rec.709. Reading Karma’s output as ACEScg made every frame redder (the surfaces lane’s red-over-blue of 1.79 was partly this).

## Relief as displacement in metres (proven as a recipe, the look in test)

The rule ([ground up close](ground.md)): every size of relief is in a height map in metres and is displaced, never only a normal map. The recipe:

1. **The map holds metres.** `surfaces` store height in metres in the red channel of a float EXR (`data.exr`), with roughness in green, so one texture fetch gives both and they cannot drift apart. The walls’ scans store 0 to 1 and are centred and scaled in the graph: (h − 0.5) × 2 × the largest displacement (`walls/long_publish.py:83`).
2. **`ND_displacement_float`** with `scale` 1, connected to `outputs:mtlx:displacement`.
3. **The mesh says how to dice it.** On every displaced mesh, as constant primvars:

| primvar | type | value | why |
| --- | --- | --- | --- |
| `primvars:karma:object:truedisplace` | int | 1 | “Displacement Style”: 0 shades displacement as bump only, 1 moves the surface, 2 turns it off. 1 is Karma’s default; it is stated anyway so nothing upstream can change it |
| `primvars:karma:object:dicingquality` | float | 1.0 | about one micro-polygon a pixel (Karma’s default is 0.5) |
| `primvars:karma:object:displacebound` | float | the largest displacement in metres × 1.05 to 1.1 | how far displacement may leave the mesh’s box; Karma’s default is 0 |

4. **Faces near a camera of 10 cm or smaller** (8 cm on the town’s houses, 2 cm on the close patches), so dicing has something to subdivide.
5. **Overhangs are geometry.** Displacement moves one way, along the normal.

**The bound’s name** (found 17 December by reading Houdini 22.0.508’s `houdini/RenderProperties.json` and `RenderPropertiesKA.json`): the object property is `displacebound`, “Displacement Bound”, default 0.0; `RenderPropertiesKA.json` lists `karma:object:dicingquality` (default 0.5) and `karma:object:truedisplace`. Three files write `primvars:karma:object:displacementbound`, which no file of the install names: `surfaces/rig.py:89`, `surfaces/ground_usd.py:107` and `weathering/weather.py:497` and `500`. The surfaces lane’s page states the same wrong name. `stage/ground.py:210`, `town/make_houses.py:339` and `walls/long_publish.py:43` use the right one. Not yet shown in a frame; if Karma ignores the unknown name, relief can be clipped flat at the mesh’s box on the rig and on the close ground patches, exactly where depth matters most. Render one `ground` crop with each name and compare.

The materials also carry their bound as custom data (`tat:displacementBoundM`, `library.py:128`) so a stage can set the mesh’s bound from the largest material on it (`stage/ground.py:126`).

## Roughness and colour from scans (in test)

- **Roughness** comes from the scan’s own roughness map (Poly Haven’s ARM, ambient-roughness-metal, green channel, or its `rough` map), read `raw` (`walls/long_publish.py:70`). For the grown surfaces it comes from the generator: grains rougher than polished pebble tops and desert varnish, written in `data.exr`’s green.
- **Colour** is never a scan’s colour as shot. A scan’s colour holds the light and the camera of its day. Each lane keeps only the scan’s variation and sets the mean: the surfaces lane high-passes a scan’s luminance and multiplies it onto measured reflectance (`surfaces/lib.py:147`); the walls move each scan’s log colour statistics to the rock’s target ([cliffs and rock](rock.md)); the town sets a tone a house and uses the scans only for light and dark ([towns](towns.md)).
- **Normal maps** have one place: a scan’s 8K normals carry detail finer than its displacement can be diced at a distance, through `ND_normalmap_float` (`walls/long_publish.py:72`). They are added to displacement, never used instead of it. Poly Haven’s normals are OpenGL convention (green up), which is what MaterialX expects.
- **IOR 1.55** for quartz and calcite (`library.py:117`); specular 1 on the grown ground, 0.5 on the walls.

A trap to check: the walls’ displacement is a PNG (`disp_8k.png`, `long_publish.py:83`). If it is 8-bit, a 10 m face displaced by up to 0.5 m has steps of 4 mm, which show as terraces under a low sun. Keep displacement in 16-bit PNG or float EXR.

## Tiling without repeats: hextiledimage (proven as a node; settings in test)

`ND_hextiledimage_color3` (MaterialX 1.39.5) lays a tile in hexagons, each turned and shifted at random, and blends their edges. Lessons from the surfaces lane (`library.py:88`):

- It exists **for colour only**. Height and roughness travel as red and green of one raw EXR and are split with `ND_separate3_color3`.
- Set **`scalerange` to (1, 1)**. Its default, 0.5 to 2, scales each hexagon, so relief changes size from cell to cell and the true size is lost.
- Set **`lumacoeffs` to (0, 0, 0)**, so the blend does not weigh by brightness and every map (colour, height, roughness) blends at the same places.
- Set **`falloffcontrast` to 4**. Under 1 the blend is soft and averages two reliefs to half their depth in bands along every hexagon edge: flat stripes, the wax look in a pattern.
- `falloff` 0.25; `rotationrange` per surface (ripples turn only a few degrees, stones freely); `tiling` 1 / tile size in metres.
- Texture coordinates from world position: (x, −z), so they run east and north (`library.py:74`). **A precision risk** (found by reading, not seen yet): the plan says textures read an `st` primvar in metres from the patch’s own corner, not world position (`M/PLAN.md`, “The frame”), because between 4 and 8 km from the origin a float32 position moves in steps of about 0.5 mm, which is one texel of these tiles. The mouth is about 5 km out. If close-up grain looks blocky or shimmers, this is the first suspect; the fix is an `st` in metres from the tile’s own corner.
- **Not for rippled sand or jointed rock**: a hexagon edge cuts a ripple crest or a joint in a straight line. Those are laid as one bent tiling ([ground up close](ground.md)).

## Blending layers (in test)

**Blend on the inputs, never two finished surfaces.** Two Standard Surfaces mixed after shading average their lighting, and their displacements cannot be mixed at all. So every blend in the world mixes the inputs (colour, roughness, displacement) with the same weights, and feeds one surface (`M/PLAN.md`).

**Blend by height.** Where two grounds meet, the higher one shows, grain by grain. `stage/ground.py:113`:

- score of a surface = its mask weight (the sum of its masks, clamped 0 to 1, never under its floor: 0.15 for pavement, so bare ground is never empty) + 0.6 × its own displacement ÷ its 99th percentile height + a 3 m fractal of amplitude 0.35, 3 octaves;
- weight = max(score − (highest score − 0.08), 0), normalised over the surfaces;
- colour, roughness and displacement each multiplied by the weight and summed.

So pavement stones stand out of sand and sand lies in the gaps, and the border wanders over metres. EDGE 0.08 sets how sharp it is: lower is harder. With a soft cross-fade the border was a band of half-height relief.

**Wear layers** are mixes over the clean values, written as overs in a separate USD layer ([wear](wear.md)).

## For another world

The nodes and rules carry over unchanged. What a new world adds: snow and ice need subsurface scattering (`subsurface`, `subsurface_radius` on Standard Surface, untested on Karma XPU here) and sparkle from facets; wet ground needs a wetness layer that darkens albedo, lowers roughness and adds a thin `coat`; city materials need metals (`metalness` 1, roughness from scans of worn metal) and emission for lit windows. Test each new node on the surfaces lane’s rig before it goes in a world.
