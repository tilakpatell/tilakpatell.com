# Surfaces: what the ground and the rock are made of

Part of [making a world](README.md). Held by `tat-surfaces`, who writes it as the work is done.

How a planet’s surfaces are made so they hold up at 3840 x 2160 and 100 % beside a photograph: each surface is grown or built at its true size, with true depth at every scale, then judged on a test rig before it goes on the land. Tatooine is the worked example; another planet copies `scripts/houdini/world/recipes/tatooine/surfaces.json` and changes its numbers, not the code.

## The pieces

| file | does | runs in |
| --- | --- | --- |
| `scripts/houdini/world/recipes/<planet>/surfaces.json` | every number a surface needs, each with its source: sizes, spacings, heights, cover, albedo, the scans it uses, how it tiles | — |
| `scripts/houdini/world/surfaces/fetch_scans.py` | fetches the recipe’s photogrammetry scans from Poly Haven (CC0) at 8K, MD5-checked, with each scan’s true width into `credit.json` | the terrain venv |
| `scripts/houdini/world/surfaces/lib.py` | periodic fields (spectral noise, FFT blur and upsampling), scans read at a true texel density, the map writers, a quick lit preview with cast shadows | the terrain venv |
| `scripts/houdini/world/surfaces/ripples.py` | wind-rippled sand from a sand-transport model | the terrain venv (numba) |
| `scripts/houdini/world/surfaces/pavement.py` | desert pavement: clasts placed and pressed into a silt skin | the terrain venv |
| `scripts/houdini/world/surfaces/pavement_dense.py` | close-packed pavement of stones under 15 mm, in patches of cover, under the placement lane’s larger stones near the cameras | the terrain venv |
| `scripts/houdini/world/surfaces/ground.py` | a shot’s ground patch: 40 m of the land’s final height at 5 mm, the surfaces laid and blended by height, with the placement lane’s contact maps | the terrain venv (numba) |
| `scripts/houdini/world/surfaces/ground_usd.py` | a ground patch as a 2 cm mesh and a material that displaces the rest of its height from a 5 mm map | hython |
| `scripts/houdini/world/surfaces/rock_top.py` | the top of a hard bed: joints, slabs, chips, solution pans, sand in the lows | the terrain venv |
| `scripts/houdini/world/surfaces/library.py` | `surfaces.usda`: a MaterialX material a surface, hex-tiled, truly displaced | hython |
| `scripts/houdini/world/surfaces/rig.py` | the test rig, rendered with husk (Karma) | hython |
| `scripts/houdini/world/surfaces/develop.py` | the rig’s light, and its frames developed as one camera would take them (the sky lane’s camera response) | hython |

The terrain venv is `C:\Users\tilak\houdini-terrain\venv` (numpy, scipy, PIL, numba). Scans live outside git in `~/houdini-terrain/scans/<asset>/`. What the tools make goes to the shared folder, `~/tatooine-master/surfaces/<surface>/`: `height.png` (16-bit over the range `surface.json` states), `albedo.png` (sRGB), `rough.png`, `data.exr` (height in metres and roughness, for the material), `preview.png`, `surface.json` (true width, texels a metre, what was measured), and `rig/` (the rig’s frames and their settings).

## The rules every surface keeps

1. **True size.** A tile is 4 m at 2,000 texels a metre (half a millimetre a texel). Its width in metres and its height range are written in `surface.json`, measured from what was made.
2. **Depth at every size, as geometry.** 10-50 cm (a swell, a slab), 1-10 cm (a ripple, a stone, a joint), millimetres (grains, pits, the scans’ own relief), all in one height map displaced by Karma, which dices to about a pixel. No normal map stands in for relief.
3. **Blend by height.** Sand is where the surface is low: it fills joints and pans to a level, silt lies between stones, fines bank against their feet. Never a cross-fade.
4. **No light in the colour.** Albedo is set from measured reflectance (linear), and the scans give it only their grain-to-grain variation (a high-pass of their luminance), never their shading.
5. **No repeat.** Every tile is periodic and is laid by hexagons, each its own offset and turn (`hextiledimage`, scale fixed at 1). The luma weights are zero so colour, height and roughness blend with the same weights. A surface that must keep its direction (ripples follow the wind) turns only a few degrees; one whose lines must stay whole (joints) tiles plainly and takes its pattern from the land. In the shots' ground patches every tile is laid instead as one tiling bent by a warp, so the material can add the tile's finest detail back in place; the proof of no repeat is the autocorrelation of each patch (below).
6. **Judged on the rig, beside a photograph**, under a 10 degree and a 60 degree sun, before it goes on the land.

## How each surface is made

**Rippled sand** (`ripples.py`). Nishimori and Ouchi’s model (1993) on a 2 mm periodic grid: every step every cell lifts a little sand and drops it a hop downwind, a longer hop from higher ground, then the bed creeps. Ripples grow from noise at a spacing set by the hop (spacing = 3.5 hops, near enough), with a gentle stoss, a steep lee, forks and dead ends. Tuned on a 1 m patch: hop 22 cells gives 7.7 cm, inside the measured 5-15 cm. The height is then set to the measured 5.5 mm (crest to trough, 2nd to 98th percentile). The bed is upsampled band-limited to 0.5 mm, then gets a swell, grains from three sand scans, coarse grains on the crests and granules in the troughs. The model is the slow part (about 8,000 steps on 2,000 x 2,000), so its bed is cached by its numbers.

- What failed: a wind that swings (6 degrees) made zigzag crests, not ripples; 1.5 degrees gives the long, forking crests of a real field. The saltation step first ran on one core (12 minutes a 2 m patch); it now runs in row blocks of 64, even blocks then odd, so no two threads write the same row. The sand scans’ relief above a millimetre is clods and footprints, and made fine sand read as grit at 0.3 m: only what is under a millimetre is kept, at 0.15 mm. Under a sun along the crests the ripples vanished: the rig’s sun now crosses the view at 45 degrees. The references show the darkest grains in a thin line along each trough (heavy minerals the wind leaves), so the albedo has it. At 4K from 0.3 m, 0.1 mm of grain relief under a 10 degree sun read as grit; it is now 0.05 mm, and each grain has its own tone instead (a few dark, a few bright, the rest within about 16 %).

**Every tile wraps.** A tile that does not wrap shows its edge as a line or a groove wherever it is laid, and inside every hexagon when it is hex-tiled. Two causes were found: a scan tiled at a width that does not divide the tile (it is now fitted a whole number of times, changing its size by a few per cent at most), and a linear ramp across the tile (the cap’s slab tilts, now about each slab’s own middle, measured round the wrap). `surface.json` records the mean step across the wrapped edges beside the mean step inside: 0.14-0.21 mm against 0.13-0.22 mm, where they were 5-8 mm.

**Desert pavement** (`pavement.py`). A silt skin (a gentle swell and a silt scan’s vesicular relief), then clasts with log-normal sizes placed largest first, each where it fits without touching another, until the measured cover is reached. Each is the convex hull of points on a jittered ellipse (subangular), with rounded edges and a flattish tilted top, sunk so only part of it shows, and its skin is a different window of one of three rock scans. Fines bank against the stones; granules lie between them. Colour by kind: old varnish nearly black, young varnish brown, a few fresh limestone and chert stones, and a paler band at the silt line where the varnish thins.

- What failed: outlines built from vertices sorted by angle were sometimes not convex and filled their whole bounding box (rectangular stones); a true convex hull fixed it. Stones first stood up to 2 cm proud and looked like cobbles; pavement clasts barely show above their silt, so the exposed height is now 8-20 % of the width, 1-8 mm. A flat top with a rounded shoulder read as biscuits, and a shoulder wider than the stone as little tents; the top is now convex over the whole stone (`1 - (1 - u)^p`, `u` from rim to middle, `p` 1.5-2.6 by stone). Taken from the distance to the nearest edge, `u` has creases where two edges' distances meet, and under a low sun every stone read as a shell with ribs; `u` now comes from a soft maximum of the edge planes (temperature a fifth of the radius), which keeps the outline and rounds the creases away. At 66 % cover the silt vanished at a low camera; the references (Mojave, Pilbara) show it plainly between stones of many rock kinds, so the cover is 56 % with six kinds.

**Close-packed pavement** (`pavement_dense.py`). Placed one at a time, stones jam at about 55 % cover; real pavement reaches 60-95 % because the stones settled together as the silt grew under them. So the stones are the cells of a power diagram: points thinned to a lognormal size about the local size, moved a little toward their cells’ middles, each cell shrunk to the cover its patch asks for, `g = r (1 - sqrt(cover))`, with a soft minimum of the distances to its edges for a crease-free top. Patches (dense fine, coarser, open silt) meet over a few centimetres. No stone is over 15 mm: near the cameras the placement lane instances every stone over that, and its stones stand on this.

- What failed: equal cells read as crazy paving, all one size with a thin even gap; lognormal sizes and a power diagram fixed the sameness. Stones sunk 60 % of their height into the silt showed only their crowns (cover 0.20 for 0.9 asked); they now meet the silt at their rim. A collar of fines round every stone buried the dense patches and drew a pale ring round each stone; it now lies only in the gaps, as much as a noise allows. Shrinking each cell to its patch's cover by one fixed factor made every gap alike; each stone's gap now varies by half either way about its patch's. A stone's rim stands 0.2 mm over the silt, so its whole outline shows: 0.88, 0.79 and 0.51 by patch for 0.95, 0.88 and 0.3 asked, and with the placement lane's stones (about 4.5 %) near 0.92 and 0.83.

**The top of a hard bed** (`rock_top.py`). A systematic joint set across the tile, then cross joints that stop against it (T-junctions), each slanted up to 20 degrees, each joint with its own width, depth and wander (12 cm, at metres and decimetres), and a width that varies along it. Slabs between joints sit at their own level and tilt. Edges are rounded by weathering, then broken by angular chips whose faces are fresher and paler. Irregular, flat-floored solution pans, then the relief of three rock scans. Sand packs the joints to 0.4-2 cm under their brim, as on arid caprock, and dusts pan floors. Last, no face is left steeper than 65 degrees (`lib.limit_slope`: a chamfer pass, 2 s for 8,192 square). The colour is arid: buff to tan, mottled, with patches of thin dark-brown varnish on old faces (Dorn 1998), not the blue-grey of wet karst.

- What failed: chips from thresholded noise were round droplets, and pits as bowls read as craters with rims. Chips are now convex pieces cut along the edges with a fracture face dipping to the joint, and pans have steep sides and flat floors. Joints 6-22 cm deep and pan walls near vertical came out of displacement as streaked walls: displacement along the normal cannot draw a wall. Limiting the slope before the joints were filled cut each deep joint back into a V 20 cm wide whose lit face showed as a pale strip, so the cap read as laid paving; the joints are now filled first. Straight joints meeting square read as paving too, hence the slants and the wander. Two straight lines across the tile came from wrapping: a slant measured from the straight line under a wandering joint, and a slab's linear tilt cut where a slab spans the whole wrap (the tilt is now a sine, straight over a slab). The first colour copied an alpine Karren photograph: grey limestone of a wet climate, which read as concrete or snow.

## The ground in front of each shot (`ground.py`, `ground_usd.py`)

For `walk`, `ground` and `wall`, a 40 m square of the land is made at 5 mm, centred 18 m in front of the camera on the land’s grid: the land’s height by a cubic spline, plus the surfaces. Each surface is laid as one tiling turned to its own angle (sand to the patch’s mean wind) and bent by its own warp, twelve sine waves over the land (6-25 m, 0.35 m in all), so a 4 m tile never repeats in rows and two shots’ patches agree where they overlap. The surfaces then meet by height: each one’s height, lifted by its mask (the land’s 1 m masks by a cubic spline, their edges moved by noise from 8 cm to 6 m), the highest showing over 2 mm, so sand fills the lows between stones. The placement lane’s contact maps add fines at stones’ feet, sand tails in their lee, mounds round shrubs and the hollows floods scoured.

**Detail finer than the patch.** 5 mm samples cannot hold a 1 cm stone, and at the foot of `ground` a pixel is 0.23 mm. So the patch lays each tile blurred by 0.75 of a cell (3.75 mm: no aliasing at 5 mm), and what the blur took off is written once per tile (`surfaces/<name>/detail/`: height as 16-bit, linear albedo as 8-bit, both added). The mesh carries each surface’s tile coordinate at every vertex (`tat_st_<i>`, from `st_<name>.npy`): the very mapping the patch was laid by, which is smooth, so 2 cm vertices hold it exactly. The material reads each detail through it, weights it by `which.png`, and adds it to the displacement and the colour: the stones the patch laid get back their own edges, at the tiles’ 2,048 texels a metre. Hexagons could not do this: a mapping that jumps at hexagon edges cannot be carried by a mesh.

`surfaces/ground/<shot>/` holds `height.npy` (float32, row 0 north, corner-aligned, region heights), `surfaces.npy` (float16, the surfaces alone, the land taken off), `albedo.png`, `rough.png`, `which.png` (R sand, G pavement, B cap), `st_<surface>.npy`, `ground.json` (the window: sample (r, c) is at east = eastM + c·cellM, north = northM + sizeM − r·cellM; how each surface is laid) and, from `ground_usd.py`, `ground_<shot>.usdc`: a 2 cm mesh of the smoothed height and a material that displaces the rest from `data.exr` (5 mm) and the detail. The placement lane settles its stones on `height.npy`. The land must leave the window out.

**No repeat, proved** (`proof_repeat.py`). The autocorrelation of each patch’s 40 m top view, the surfaces’ relief and the albedo, at 2 cm: zero-padded, under a Hann window, divided by the window’s own overlap. A repeat is a peak above the other lags at its distance, so the test is the excess over the mean of its ring of lags: under 0.25 anywhere from 0.5 to 15 m, and under 0.1 near the tiles’ own lags (4 m along each axis and the diagonal, looked for within 15 cm, as a bent tile moves). Measured on the land’s height plus the surfaces, the land’s own relief swamps it, hence `surfaces.npy`.

- What failed: hexagons laid with their own swell showed each at its own level, outlined; hexagons cut ripple crests in straight lines; a wide blend between hexagons let the higher of two stone fields win along every edge, in straight lines. And no laying by hexagons can carry the tiles’ finest detail, above. The cap laid plainly with a 0.25 m bend failed the proof: 0.44 over its ring at 4 m north on `wall`.

## The material library (`library.py`)

One file, `~/tatooine-master/surfaces/surfaces.usda`, a material a surface at `/World/Looks/<surface>`, written as UsdShade with MaterialX node ids (`ND_hextiledimage_color3`, `ND_standard_surface_surfaceshader`, `ND_displacement_float`), so any stage can sublayer it. The texture coordinate is world position (x, north) in metres: no uvs needed. `hextiledimage` exists for colour only in MaterialX 1.39.5, so height and roughness travel as the red and green of one raw EXR. Hexagons blend with `falloffcontrast` 4: under 1 the blend is soft, and relief averaged across a wide blend comes out flat in bands. Each material’s custom data carries `tat:displacementBoundM`, which a mesh using it sets as `primvars:karma:object:displacementbound`. Specular IOR 1.55 (quartz and calcite). Written beside the old file and renamed over it; the last two stay in `surfaces/old/`.

## The rig (`rig.py`)

A 6 m patch (a 2 cm grid Karma dices to about a pixel), a grey ball (18 %) and a chrome ball, a ColorChecker (its 24 published sRGB values, made linear) and a one-metre ruler in 10 cm bands. Cameras on a 36 mm sensor: `03` at 0.3 m (50 mm), `17` at 1.7 m (35 mm), `12` at 12 m (85 mm, the whole patch). The sun comes across the view, with a clear sky dome for its light only. Rendered by `husk` on Karma XPU.

The frame is developed as one camera would take it (`develop.py`), with the response every lane uses (`sky/camera.py`): the Daylight white balance at 5,500 K, an incident meter that puts a level 18 % card at 0.18, and a camera’s tone that keeps every value under 0.75 and rolls the highlights to white about 3.5 stops over grey. A low sun stays warm, as it does in a photograph.

- What failed: the first tone map read Karma’s output as ACEScg. Houdini 22’s OCIO `scene_linear` is Linear Rec.709, and Karma renders in it, so every colour came out wider and warm ones redder: the “red like Mars” of the old frames. The source space is now read from the config’s `scene_linear` role. Then each frame was white-balanced 85 % of the way to the light on the card and put through ACES 2.0 SDR; the sky lane measured that ACES pulls a chart’s greys 4.5 L* toward the middle (frames read flat beside photographs), and a balance to each light hides a low sun’s colour, so the rig now uses the shared camera.
- What failed in the colour: the sand’s red over blue was 1.79, a sand with 2 % goethite (1.72) or more. Clean quartz sand measures 1.21; the pale wash sand is now 1.65, and dry silt from straight above is about 0.48 in red and 0.28 in blue.

```
python fetch_scans.py                                   # once: the recipe's scans, about 270 MB each at 8K
python ripples.py && python pavement.py && python pavement_dense.py && python rock_top.py     # 4 m tiles; --small for a quick patch
python ground.py ground walk wall                       # the shots' 40 m patches (and each tile's detail/); --size 4 --out DIR for a quick one
python proof_repeat.py ground walk wall                 # the autocorrelation proof: repeat.json, repeat.png
hython ground_usd.py ground walk wall                   # their meshes and materials
hython library.py                                       # surfaces.usda
hython rig.py desert_pavement --cam 03,17,12 --sun 10,60 --res 3840x2160 --spp 128 --lock --minutes 30
hython develop.py FRAME.exr                             # develop a frame again
```

The desktop is shared. A card job takes one of its three card places (`C:\houdini-space\gpu.lock`, `gpu-2.lock`, `gpu-3.lock`: `QUEUE.md` there), writes a line in `queue.log` as it starts and ends, and runs below normal priority; numpy and numba get 4 threads (`OMP_NUM_THREADS`, `OPENBLAS_NUM_THREADS`, `NUMBA_NUM_THREADS`, set before Python starts), and every generator lowers its own priority as it imports `lib.py`.

Timings on the desktop (RTX 5090, 16 cores): ripples about 10 minutes (the model), pavement about 6, the cap about 3, the library under a minute, a 960 x 540 rig frame about 75 s on XPU.

## Sources

Ripples: Bagnold 1941, *The Physics of Blown Sand*; Sharp 1963, *J. Geol.* 71; Nishimori and Ouchi 1993, *Phys. Rev. Lett.* 71. Pavement: McFadden, Wells and Jercinovich 1987, *Geology* 15; Wells et al. 1995, *Geology* 23. Varnish: Potter and Rossman 1977, *Science* 196. Joints: Narr and Suppe 1991, *J. Struct. Geol.* 13. Karst: Ford and Williams 2007. Scans: Poly Haven, CC0 (each scan’s `credit.json` names its page and authors).

## Left

- Albedo from USGS splib07 spectra convolved to linear Rec.709, replacing the first targets in the recipe.
- The rest of the canyon mouth’s surfaces: wash gravel, cobble bar, silt with curled cracks, fine rubble, weathered shale, sandstone, marl and gypsum beds, dust on ledges, wind-packed sand; then dune sand, salt crust, cracked salt flat, plaster and mud brick.
- Rock by its bed: a triplanar material per `bed`, laid along the bedding, varnish, fresh breaks, streaks and salt at the foot.
- The close-up layer: a 1 m tile at 8,192 a metre of real grains and chips within 3 m of the camera. At the rig's 0.3 m camera the 2,048 a metre tiles still show a 1 cm stone as a soft cushion with combed flanks.
