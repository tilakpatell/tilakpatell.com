# Numbers and decisions

Part of [making a world](README.md). How every number of the first world was worked out, and why every decision went the way it did, so that the next world can work its own out instead of copying ours. Tatooine is the worked example. Written on 17 December 2026, while Tatooine is being made, and brought up to date as the parts land.

**Where Tatooine stands, honestly.** Nothing on Tatooine passes as photoreal yet. The canyon’s light and size are right. Its ground and cliffs looked like wax until the night of 16 to 17 December; the cause was found (a plain colour lay over the real materials, below), and real materials and scanned rock are going in now. So every recipe on this page carries one of three marks:

- **proven**: a picture or a measurement shows it, and the page says which;
- **in test**: being tried now;
- **planned**: not tried.

Nothing here is called working that has not been seen to work. What failed is written down with its cause, because it is as useful as what worked.

Words of the trade, at first use: a **texel** is one sample of a texture; a **sample** of the land is one height in its grid; **displacement** moves a surface’s points by a height map at render time, so the relief is real geometry; a **normal map** only bends the shading and moves nothing; a **mesh** is the surface as triangles or quads; **Karma** is Houdini’s renderer, and **Karma XPU** its version that uses the graphics card; `husk` is the command that renders a USD stage with it; **USD** is the scene format every part publishes in. Paths in the shared working folder on the desktop (`C:\Users\tilak\tatooine-master\`, outside git) are written from that folder, for example `stage/cameras.usda`.

## Contents

1. [Size and detail](#1-size-and-detail): the first place, the pixel, the ground’s samples, textures, mesh against material, triangles
2. [The real world’s numbers](#2-the-real-worlds-numbers): rest angles, stones, beds and joints, ripples, shadows, haze, brightness, and the table of 24
3. [The camera](#3-the-camera): exposure, the response curve, the lens, samples and noise, why raw pictures look wrong
4. [The planet](#4-the-planet): radius, day, the region on the globe, the places
5. [The decisions](#5-the-decisions)
6. [What fooled us](#6-what-fooled-us)
7. [Working the numbers out again for another world](#7-working-the-numbers-out-again-for-another-world)

## 1. Size and detail

### The one number everything starts from: the size of a pixel on the ground

Every shot is 3,840 x 2,160 pixels on a full-frame sensor 36 mm wide (`horizontalAperture = 36`, `verticalAperture = 20.25` in `stage/cameras.usda`, so the pixels are square). One pixel on the sensor is

> p = 36 mm / 3,840 = 9.375 µm.

A lens of focal length f, looking at something d metres away along the ray, spreads one pixel over

> q = d · p / f metres, so the texels a metre needed for one texel a pixel are T = 1 / q = f / (d · p).

That one formula gives every texture size, every sample size of the ground and every triangle count on this page. It is the plan’s rule of “one pixel a texel”: fewer texels than pixels and the picture is soft; more help nothing, because the renderer filters them away, and only cost memory.

Worked for six of the shots (`ship` is as `walk`), with the cameras as `stage/cameras.usda` held them on 17 December (the eye’s height, the pitch read from each camera’s matrix, and the bottom edge of the frame, which is the nearest ground for a camera looking out over level ground):

| shot | lens | nearest ground, and how it was found | q there | T needed there |
| --- | --- | --- | --- | --- |
| `ground` | 50 mm | eye 0.3 m up, pitched 2.4° down; the frame’s lower half is atan(10.125 / 50) = 11.45°, so the bottom ray falls 13.8° and meets level ground at 0.3 / sin 13.8° = 1.25 m | 0.235 mm | 4,250 a metre |
| `walk` | 28 mm | eye 1.7 m up, pitched 0.6° up; lower half 19.9°, bottom ray 19.3° down, ground at 5.1 m. The plan’s figure takes 3.5 m, for ground rising toward the eye | 1.17 mm at 3.5 m | 850 (the plan’s), 580 on level ground |
| `people` | 50 mm | the people, 5 to 12 m away | 0.94 to 2.25 mm | 1,070 to 440 |
| `wall` | 35 mm | the rock face, 20 to 30 m | 5.4 to 8.0 mm | 190 to 125 |
| `over` | 28 mm | eye 120 m up, pitched 13.7° down; bottom ray 33.5° down, ground at 217 m | 73 mm | 14 |
| `far` | 35 mm | eye 2,000 m up, pitched 36.5° down; bottom ray 52.6° down, ground at about 2,500 m | 0.67 m | 1.5 |

**Proven** as arithmetic, and it reproduces the plan’s own figures: `people` 1,070 at 5 m, `walk` 850 at 3.5 m, `wall` 190 at 20 m. Two of the plan’s figures were worked on older cameras and are kept as targets with a margin: `ground` 6,500 a metre at its nearest (an earlier `ground` camera pitched further down, whose bottom ray met the ground at 0.82 m) and 2,700 at 2 m; `over` 20. `notes/numbers.md` gives 0.23 mm and 4,340 a metre for `ground`: the same camera, with the real ground under it, which is not level.

Two consequences that are easy to miss:

- **The footprint is longer than it is wide.** Along the ground at a grazing angle θ, one pixel covers q / sin θ. At the bottom of `ground` that is 0.235 / sin 13.8° = 0.98 mm. So a texture needs its full density across the view and about a quarter of it along the view there. Karma filters each way on its own, so detail is never wasted, but the width is what decides the texture.
- **Points must sit near their own origin.** A 32-bit float has 24 bits of precision, so between 4,096 and 8,192 m from the origin the smallest step is 2¹² × 2⁻²³ m = 0.49 mm, twice a `ground` pixel. That is why a tile, a wall or a ground patch keeps its points near its own corner and a 64-bit translate puts it in place (PLAN, “The frame”). A rule from arithmetic; no frame has shown the fault, because it was set before anything was made.

### How big the first place is, and why 2,048 m

The first place is a 2,048 m square centred on (5000, 1800) in the region, with the canyon mouth at about (5280, 1540) (PLAN, step 1; the land’s `meta.json`). The plan states the size without its reasons; these are the ones that hold, and the next world can test its own against them:

1. **It holds every judged frame.** The six eyes near the ground stand within about 300 m of the mouth; `far` looks in from 2 km away and is judged only inside the square. What lies beyond (the `walk` camera’s horizon is 4.2 km away, below) comes from the region at coarser samples.
2. **It holds every kind of ground once:** cliff, apron, bench, canyon floor, active channel, terrace, fan, pavement. A canyon mouth with its fan is about a kilometre from the last wall to the toe of the fan, so 2 km holds the whole sequence with a margin.
3. **It divides the region.** 24,576 m = 12 x 2,048 m, so the region is 144 such squares, and a recipe proven on one can be run on the others with the same grid.
4. **It fits the machine.** At 1 m the square is 2,049 x 2,049 = 4.2 million samples; height and 16 masks (wind is two) as 32-bit floats are 4.2 M x 4 bytes x 18 = 302 MB. At 0.1 m the same square would be 1.7 GB a layer and 30 GB for the set, more than the graphics card’s 32 GB less the 6 GB kept free. So 1 m everywhere, and finer only near the cameras.
5. **It is a power of two**, which most tools prefer, with one more sample than cells so that two neighbouring squares share their edge.

What would change it: a world whose first place needs more kinds of ground in sight than 2 km holds (a city block and its skyline, an ice shelf and its sea), or a smaller card.

### The ground’s samples, from 24 m down to a tenth of a millimetre

No one grid can hold a canyon and a sand grain. The ground is a ladder of layers; each holds shapes from about three of its own samples upwards (Houdini’s Heightfield Erode makes nothing narrower than three cells), and hands everything smaller to the layer below.

| layer | sample | holds shapes of | who makes it | where | mark |
| --- | --- | --- | --- | --- | --- |
| drainage net | 24 m | where the canyons run | land, `layout.py` | the region | in test |
| the region | 6 m (4,097 samples over 24,576 m) | hills, canyons, the seam to the planet | land; planet sets it in | everything beyond the tile | in test |
| the tile | 1 m | landforms over 3 m | land | the 2 km square | in test: v0, “rough” by its maker |
| the crop | 0.5 m | joints, aprons, gullies | land, `walls.py` | 600 m round the mouth | in test |
| the wall volume | 0.2 m voxels | faces, overhangs, partings, fallen slabs | land, `walls3d.py` | 120 m boxes round `wall` and `walk` | in test |
| near patches | 0.1 m | rills of 0.3 to 1.5 m | land | the nearest 100 m of `walk`, `ground`, `wall` | planned |
| ground patch mesh | 2 cm | what the 5 mm map displaces from | surfaces, `ground_usd.py` | 40 x 40 m before each low camera | in test |
| ground patch height | 5 mm | stones, ripples, cracks, sand banked by stones | surfaces, `ground.py` | the same 40 m | in test |
| the ripple model | 2 mm | wind ripples, grown | surfaces, `ripples.py` | a 4 m tile | in test |
| the surfaces’ tiles | 0.5 mm (2,000 texels a metre) | grains, pits, a scan’s own relief | surfaces | every ground material | in test |
| a close-up layer | 0.12 mm (8,192 a metre on a 1 m tile) | real grains and chips | surfaces | within 3 m of `ground` | planned |

**How the rungs were chosen.** Each rung must be at least as fine as a pixel at the nearest distance it is used, and coarse enough to fit in memory. From T = f / (d·p): the region’s 6 m samples are a pixel or less only from 6 m x 35 mm / 9.375 µm = 22 km out (at 35 mm); the tile’s 1 m from 3.7 km out. Nearer than that, the land’s mesh is smooth between its samples, and the relief between comes from displacement or from the next rung. That is why the 5 mm patches exist: a 0.5 mm texel is right for `ground`’s 0.235 mm pixel only with the close-up layer under it, and a 5 mm height map is the finest that 40 m of ground can be at (8,000 x 8,000 samples, 256 MB as 32-bit floats).

**A gap found while writing this page** (not yet tested in a frame): shapes between about 1 and 3 m are held by no rung outside the cameras’ near patches. The 1 m tile holds 3 m and up; the surfaces’ tiles are laid in hexagons that lose everything over a metre (the surfaces page says so: the land must carry it). From `over`, at 217 m, a pixel is 7 cm, so a 1 to 3 m shape is 14 to 40 pixels across and would show if it were there. Expect `over` and the far half of `walk` to read smooth in that band until the land or the weathering tool carries it. Owner of the fix: the land, with the weathering tool.

### How large a texture must be: a wall seen from 2 m and from 200 m

T = f / (d·p), at the `wall` camera’s 35 mm:

- **From 2 m:** 0.035 / (2 x 9.375 µm) = 1,870 texels a metre. One 8K map (8,192 texels) covers 4.4 m of wall at that density.
- **From 200 m:** 18.7 texels a metre. A 2K map (2,048) covers 110 m.

So a wall needs two layers: a broad one that carries the face’s own colour and form over tens of metres, and a close-up one tiled under it. The scanned cliffs being laid now show the sum (sizes from each scan’s `credit.json` in `walls/scans/`; the density is an upper bound, 8,192 over the square root of the face’s area, since an atlas never uses all its texels):

| scan, all CC0 from Poly Haven | real size | its 8K map gives at most | holds a texel a pixel at 35 mm from | for |
| --- | --- | --- | --- | --- |
| [coastal_cliff_01](https://polyhaven.com/a/coastal_cliff_01) | 92 x 11 m | 260 a metre | 15 m | long faces |
| [namaqualand_cliff_02](https://polyhaven.com/a/namaqualand_cliff_02) | 20.2 x 7.2 m | 680 | 5.5 m | the limestone cap |
| [mountainside](https://polyhaven.com/a/mountainside) | 10.2 x 10.5 m | 790 | 4.7 m | broken sandstone |
| [rock_face_01](https://polyhaven.com/a/rock_face_01) | 7.1 x 5.0 m | 1,380 | 2.7 m | sandstone ledges |
| [rock_face_02](https://polyhaven.com/a/rock_face_02) | 4.9 x 4.7 m | 1,710 | 2.2 m | sandstone ledges |
| [cliff_side](https://polyhaven.com/a/cliff_side), a 16K texture | 1.83 m tile | 8,950 | 0.4 m | the close-up layer |

The `wall` shot at 20 m needs 190, so every scan holds there. A person walking up to a cliff at 2 m needs 1,870, which only the small faces and the close-up layer give. Mark: **in test** (the walls are being laid; no judged frame yet).

Memory, so the choice is not made blind: an 8K map of four 8-bit channels is 8,192² x 4 = 268 MB uncompressed and 358 MB with its smaller copies (mip levels, a third more); a 16K map is four times that. Keep 6 GB of the 32 GB card free (`notes/machine.md`).

### When a shape must be in the mesh and when relief in the material is enough

Karma’s true displacement dices a surface to about a pixel at render time (dicing quality 1), so a displaced shape is real geometry in the picture: it throws a shadow and breaks the outline. A normal map does neither. The rule every part keeps:

| the shape | where it goes | why |
| --- | --- | --- |
| it overhangs, or is undercut (curled mud, a brink’s lip, a cave) | the mesh | displacement moves a point only along its normal, so it cannot fold back; Karma XPU cannot displace an overhang (found by the surfaces lane) |
| it is taller than a pixel at its nearest view, and does not overhang | displacement, in metres, from a raw height map | it must cast a shadow and break the outline; the mesh under it needs faces of 10 cm or less near a camera, and the material’s displacement bound must hold its largest height or it is clipped |
| it is smaller than a pixel at its nearest view | the normal map may carry it | nobody can see its outline; at `ground`’s nearest, that is under 0.24 mm, so for the ground almost nothing qualifies |

“No normal map stands in for relief” is the surfaces lane’s rule. **Proven** by its opposite: the 16 December sand, a tiled photograph with a 6 cm gravel displacement over a 1 m mesh, read as smooth wax at 0.3 m (the owner, 17 December: “the sand texture is really bad … so smooth”), and the first `ground` frame was 99% flat by the judge’s measure, against 0 to 2% in the photographs.

### Triangles for a thing, by its distance

A curved outline drawn with straight edges is off by the chord’s sagitta, L² / (8r), for an edge of length L on a curve of radius r. It is invisible while it stays under half a pixel, q / 2:

> L ≤ √(4 r q).

Covering a body of radius r (area about 4πr²) with equilateral triangles of that edge (each (√3 / 4) L²) takes

> N ≈ 4πr² / ((√3 / 4) · 4 r q) = (4π / √3) · r / q ≈ 7.3 · r / q.

Worked, for a boulder of about 1 m radius (`namaqualand_boulder_02`, 2.53 x 1.23 x 0.88 m as scanned):

| distance and lens | q | triangles |
| --- | --- | --- |
| 10 m, 28 mm | 3.35 mm | 2,200 |
| 1 m, 28 mm | 0.34 mm | 22,000 |
| 1.25 m, `ground`’s nearest, 50 mm | 0.235 mm | 31,000 |

The models lane chose, before this formula was written, a light version of 2,500 triangles for every stone beyond 10 m and the full 98,000-triangle scan within 10 m (`models.md`). The formula agrees. This counts the large form only: a broken edge with a radius of a centimetre needs its own triangles wherever it is outlined against the sky. Mark: the formula is ours and **planned** as the rule for every lane; the models lane’s numbers are **in test**.

Characters follow the same law with a smaller radius at the face: the owner’s rule is 300,000 triangles and 8K maps up close (PLAN, 09:43), and the models lane’s Ultra cut for the website is 120,000 for a person and 200,000 for a large animal.

## 2. The real world’s numbers

Each number with its source and what it does in the recipe. A number without one is marked **ours**.

### The angle at which dry sand and loose rock rest

- **Dry sand** rests at about 30 to 35°, a dune’s slip face at about 34° (Bagnold 1941, *The Physics of Blown Sand*). **Loose rock** rests steeper, 35 to 40°, because angular blocks lock.
- **Measured on real ground:** on 1 m lidar of Factory Butte, Utah, 7.4% of the cliff land lies between 32 and 37°, the band of talus slopes at rest; ours had 10.8% (the land page). Compare only at a 1 m cell: at 0.5 m the same ground has more steep cells.
- **Used:** the land’s aprons are concave, about 38° under the wall easing to 26° at the toe (ours, set to the lidar). Placement stops no block on a slope over its `reposeDeg`. For people walking, the proposal to the open-world lane is 35° on rock and 30° on sand (ours).
- **If it is wrong:** too steep and talus reads as poured concrete; too gentle and it reads as a sand ramp.

### How stones are shared out by size

Four laws, one for each way stones come to lie:

| how they were made | law | numbers | used by | mark |
| --- | --- | --- | --- | --- |
| fallen from a jointed cliff (talus) | Weibull, median middle axis 1.4 times the cliff’s joint spacing | long / middle / short axis about 2.5 / 1.4 / 0.66 times the spacing (medians over 15 cliffs, none of them sandstone or limestone) | placement, `rockfall.py` | in test |
| broken rock in general | a power law, exponent b | b = 1.8; at 2.3 there were only nine blocks over a metre in 8,100 m², far fewer than real talus shows | placement | in test |
| sorted by water or wind (pavement, gravel) | lognormal | d50 4.9 mm, sigma 0.63, from 1,383 stones a square metre counted on a public-domain photograph of Mojave pavement, scaled by a boot in it | placement, `pavement.py`; surfaces, `pavement_dense.py` under 15 mm | in test |
| loose stone scattered on open ground | the share of ground covered by stones of size D or larger: C(D) = k · exp(−(1.79 + 0.152 / k) · D), D in metres | k from 0.05 on fans to 0.40 on rubble | placement, `scatter.py` | in test |

Worked, the last law: on a fan (k = 0.05) stones of 20 cm and more cover 0.05 · exp(−4.83 x 0.2) = 1.9% of the ground, and stones of 1 m and more 0.04%; on rubble (k = 0.40), 26% and 4.6%. The number of stones of each size a square metre follows from it: a stone of size D covers about (π / 4) D², so the count between D and D + dD is −C′(D) dD / ((π / 4) D²).

**Who lays which size** is a decision (below): the land everything over 0.5 m of the ground’s form; placement every loose stone of 15 mm and more within 40 m of a camera, and of 20 cm and more beyond; surfaces everything smaller. Placement’s first file held 1,212,306 stones laid that way, in under 5 minutes on the shared desktop.

### How beds and joints are spaced

- **Joints inside a bed** of thickness t (metres): s = 4.51 t / (6.76 + t). Worked: 0.31 m in a 0.5 m bed, 0.58 m in 1 m, 1.03 m in 2 m, 1.22 m in 2.5 m. From 15 sandstone beds of the Moenkopi; it fits loosely (R² 0.56), so a photograph overrules it.
- **The spread** within one bed is lognormal, more regular than random.
- **What t is.** The land lists whole units (a 48 m caprock), but joints follow the mechanical layers inside a unit, so placement caps t at 2 m (ours, until a photograph of the walls measures it). The land’s laminae run 0.12 to 2.5 m, lognormal about 0.5 m; partings (bedding planes inside a bed) 1.5 to 12 m apart. A few master joints, tens of metres apart, cut the whole cap. Joint bearings 33°, 118° and a patchy 74° are ours.
- **If it is wrong:** joints too even read as tiles; joints that run through every bed read as organ pipes (below).

### Ripples, cracks and salt

- **Wind ripples in fine sand:** height over wavelength about 0.04; about 13.5 cm apart in 0.18 mm sand. Gravel ripples are 0.3 m to several metres apart, with wavelength over height under 15 (sand ripples over 15).
- **What ours are:** the surfaces lane grew ripples 7.7 cm apart (inside the measured 5 to 15 cm) and set their height to 5.5 mm, measured from its references. That is a height over wavelength of 0.071, or a wavelength 14 times the height: by the second rule, the proportion of a gravel ripple. By the 0.04 rule a 7.7 cm ripple stands 3 mm. To settle against a low-sun photograph of ripples with a scale in it. Mark: **in test**.
- **Mud cracks** are about three times as far apart as the dried layer is thick: 3 cm for a 1 cm skin.
- **Salt-crust polygons** are mostly 1 to 2 m across (0.5 to 3 m), and 24% of their area is ridge.

### How the sun’s disc softens a shadow

A shadow’s edge is soft over the width the sun’s disc covers, seen from the ground: for an edge a distance D from where the shadow falls,

> penumbra w = D · tan α, α the disc’s angular diameter.

Our Sun is 1,919 seconds of arc across at 1 AU, 0.533° ([NASA’s Sun fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html)), so w = 9.3 mm for each metre: about 1 cm a metre. Tatooine’s suns are 0.66° and 0.48° across (radii 0.33° and 0.24°, Legends, as the site’s `suns.js`): 11.5 and 8.4 mm a metre. They stand 2.6° apart, so every shadow is doubled, the two offset by 45 mm for each metre.

Worked: a 10 cm pebble’s shadow is sharp (about 1 mm soft, five pixels at `ground`’s nearest); a 1.8 m person’s head, about 2.1 m from where its shadow falls at noon, gives an edge 2.4 cm soft and a second shadow 9 cm off the first; the edge of a cliff 40 m from where its shadow falls, 46 cm soft and doubled 1.8 m apart. **Proven** in the light: each sun is a distant light of its true angular size, and its intensity in Karma XPU was measured (a white card square to a light of intensity 1 and 0.53° returns 2.13 x 10⁻⁵, its solid angle over π). Not yet judged in a frame beside a photograph: **in test**.

### Haze by distance

The land’s light that reaches the camera through d metres of air is T = exp(−σd), and the air adds its own light in front. The distance at which a black object’s contrast falls to 2%, the visual range, is Koschmieder’s V = 3.912 / σ. From the weather lane’s air at noon, looking level from 1.7 m:

| distance | the land’s light through | the air adds |
| --- | --- | --- |
| 1 km | 92% | 1.0 kcd/m² |
| 5 km | 66% | 4.4 kcd/m² |
| 20 km | 21% | 10 kcd/m² |
| 60 km | 2% | 12.5 kcd/m² |

Worked: 21% at 20 km gives σ = −ln 0.21 / 20 km = 0.078 a kilometre and V = 50 km; 2% at 60 km gives 60 km; the weather lane gives 53 km. A clear desert. **Proven** against measured skies (the weather page’s tables) and on test boards at 1 to 60 km; **in test** in the judged frames. A frame is never shown without this air: it is added after the render from Karma’s camera depth, by one formula for every lane, L = L_land · T + L_air.

### The brightness of a desert at noon

- **Light on level ground** at noon, suns 60° up, a clear day: 100 klux from the suns and 25 klux from the sky, 125 klux in all (the weather lane, measured on its grey card).
- **The sand’s luminance**, a matte surface of reflectance ρ: L = ρ E / π = 0.45 x 125,000 / π = 17,900 cd/m². The sky at the zenith is about 4.9 kcd/m² (the model, against a measured 2 to 8).
- **Sun to shade on level ground:** 5.0 at noon, 2.5 in the morning, 1.1 at sunset (measured in the weather lane’s calibration renders).
- **The sky’s colour:** open shade is bluer than sun, 1.16 in blue over red at noon, less than Earth’s 1.32 because the suns are redder and the sand throws back red.

### The 24 numbers to judge by

Kept from `notes/numbers.md`, each with its source. Where a photograph of the place being made says otherwise, the photograph counts.

| what | number | source |
| --- | --- | --- |
| One pixel of `ground` at the bottom edge of the frame (ground 1.25 m from the lens); at least 4,340 texels a metre there | 0.23 mm | calculated from the stage’s cameras (section 1) |
| Relief over 8 m with the slope taken out, 1 m lidar at Factory Butte, Utah: cliffs / shale badlands | 1.06 m / 0.15 m | USGS 3DEP 1 m, measured by the land lane |
| Same lidar, cliffs: land between 32 and 37°; land steeper than 75° (compare only at a 1 m cell) | 7.4%; 1.1% | the same |
| Joint spacing in a sandstone bed of thickness t (15 beds of the Moenkopi, loose fit, R² 0.56) | s = 4.51 t / (6.76 + t) m: 0.31 m at 0.5 m, 1.03 m at 2 m | [doi 10.1016/j.jrmge.2022.11.003](https://doi.org/10.1016/j.jrmge.2022.11.003) |
| Spread of joint spacing within one bed | lognormal, more regular than random; normal and exponential rejected | [Solid Earth 11, 2535](https://se.copernicus.org/articles/11/2535/2020/) |
| Talus blocks against the joint spacing of the cliff above, medians over 15 pairs, no sandstone or limestone (long / middle / short axis) | about 2.5 / 1.4 / 0.66 times the spacing; large spread between sites | [doi 10.5194/esurf-9-1073-2021](https://doi.org/10.5194/esurf-9-1073-2021) |
| Farthest fallen blocks: the line falling from the top of the talus, not of the cliff (Yosemite granite) | 22° at the least | [USGS open-file report 99-578](https://pubs.usgs.gov/of/1999/0578/report.pdf) |
| Growth of a wash’s width with drainage area A | A^0.35 to A^0.4 | [USGS PP 282-A](https://pubs.usgs.gov/pp/0282a/report.pdf) |
| Desert pavement patches: mean stone and cover (pavement is over 65% cover) | 12 mm at 95%; 22 mm at 87%; 45 mm at 69%; patch edges 10 cm or less | [Wood, Graham and Wells 2005](https://www.resolutionmineeis.us/sites/default/files/references/wood-graham-wells-2005.pdf) |
| Share of ground covered by rocks of size D (metres) or larger, k the total cover | k exp(−(1.79 + 0.152 / k) D), k 0.05 to 0.40 | [NASA, Golombek and Rapp](https://ntrs.nasa.gov/citations/20030111177) |
| Wind ripples in fine sand: height over wavelength, field | about 0.04 (wavelength about 13.5 cm in 0.18 mm sand) | [arXiv cond-mat/0506758](https://arxiv.org/abs/cond-mat/0506758) |
| Gravel ripples: wavelength; wavelength over height | 0.3 m to several metres; under 15, where sand ripples are over 15 | [arXiv 2208.00888](https://arxiv.org/abs/2208.00888) |
| Mud-crack spacing against the thickness of the dried layer (lab layers 2.6 to 6.9 mm) | about 3 times | [arXiv 1211.6762](https://arxiv.org/abs/1211.6762) |
| Salt-crust polygons: size; share of area that is ridge | mostly 1 to 2 m, full range 0.5 to 3 m; 24% (± 8) | [arXiv 1902.03600](https://arxiv.org/abs/1902.03600) |
| Reflectance of sand, red / green / blue (satellite bands, not screen colours): clean quartz; quartz with 2% goethite | 0.49 / 0.45 / 0.40; 0.65 / 0.55 / 0.38 | [USGS spectral library 7](https://doi.org/10.5066/F7RR1WDJ) |
| Reflectance of dry playa mud, red / green / blue (Stonewall Playa, lab) | 0.49 / 0.38 / 0.28 | the same |
| Reflectance of desert varnish, red / green / blue | 0.06 to 0.09 / 0.06 / 0.05 | the same |
| Dust optical depth at 500 nm at the Sahara’s edge, May and June: an ordinary day; the highest of that campaign | 0.28; 0.83 | [ACP 14, 11753](https://acp.copernicus.org/articles/14/11753/2014/acp-14-11753-2014.pdf) |
| Saharan dust asymmetry (forward scattering) at 550 nm | 0.75 | [ACP 11, 10733](https://acp.copernicus.org/articles/11/10733/2011/acp-11-10733-2011.html) |
| Height over which the flux of blown sand falls to about a third | 4.9 cm in 0.25 mm sand, up to 10.7 cm in 0.53 mm sand | [arXiv 1609.09458](https://arxiv.org/pdf/1609.09458) |
| Dust devils: mean width; height; time of day | about 7 m; half are 3 to 50 m tall; seldom before 10:00 or after 17:30 | [Balme and Greeley 2006](https://www.eoas.ubc.ca/~mjelline/453website/eosc453/E_prints/newfer06/2005RG000188.pdf) |
| Haboob walls measured in Arizona | 1,500 to 1,800 m (2011) and 2,400 m (1972) | [ACP 14, 3211](https://acp.copernicus.org/articles/14/3211/2014/acp-14-3211-2014.pdf) |
| Speed of two Saharan haboob fronts | 11.6 and 16.2 m/s | [EGU 2013-197](https://meetingorganizer.copernicus.org/EGU2013/EGU2013-197.pdf) |
| Horizon on a 5,232.5 km planet, from 1.7 m / 120 m / 2,000 m | 4.2 / 35 / 145 km | calculated (section 4); radius from [Jedipedia](https://jedipedia.net/wiki/Tatooine) |

How the colour numbers are used: red over blue is the quick test. Clean quartz sand is 0.49 / 0.40 = 1.22; with 2% goethite, 1.71. Our first sand was 1.79, redder than either; the pale wash sand is now 1.65. Satellite bands are not screen colours, so the final targets are the spectra run through the eye’s response into linear Rec.709 (the surfaces lane’s next step).

## 3. The camera

One camera for every lane, owned by the weather lane (`camera.py`, `aerial.py`), so that any two frames can be set side by side. The parts and their numbers:

### Exposure

An incident meter, as a photographer holds one: a level 18% grey card in the setting’s light lands on middle grey (sRGB 118). For illuminance E in lux on level ground,

> EV100 = log₂(E · 100 / 250), 250 being the incident meter’s calibration constant.

| setting | suns up | E on level ground | EV100 |
| --- | --- | --- | --- |
| morning | 18° | 22.5 + 15.0 = 37.5 klux | log₂(15,000) = 13.9 |
| noon | 60° | 100 + 25 = 125 klux | log₂(50,000) = 15.6 |
| sunset | 4° | 0.4 + 4.2 = 4.6 klux | log₂(1,840) = 10.9 |

Check against the photographer’s “sunny 16” rule: f/16 at a shutter of 1/ISO on a sunny day, EV100 = log₂(16² x 100) = 14.6, and one stop more, f/22, on sand or snow, EV100 15.6. Noon here is 15.6. **Proven** on the calibration chart. At sunset the meter reads mostly sky (4.2 of 4.6 klux) and the frame looks overcast; at −1.5 stops it reads as a sunset. Whether that −1.5 belongs in the one response waits for a desert sunset photographed with a meter reading: **in test**.

### The units the renderer is given

Every light carries an exposure of −13, so a render holds candelas a square metre times 2⁻¹³, and the developer divides by 2⁻¹³ before it meters. The reason is Karma’s colour limit of 10 on indirect samples: in absolute units a noon sky is thousands of cd/m², every bounce was clamped, and the first frames were 200 times too dark. **Proven.**

### The response curve

1. **White balance:** a camera’s Daylight preset, Bradford adaptation from 5,500 K on the daylight locus to D65. Fixed, never balanced to each light, so a low sun stays warm, as in a photograph.
2. **Tone:** scene values under 0.75 are kept as they are; above, a shoulder rolls to white about 3.5 stops over middle grey (0.18 x 2^3.5 = 1.02), on each pixel’s largest channel, so hues hold.
3. **Encoding:** sRGB.

Why not the ACES 2.0 view: on the chart at noon it kept colour (mean ΔE 8.5) but pulled the greys 4.5 L* toward the middle, and frames read flat beside photographs. This response gives ΔE 3.6 with the greys within 0.3 L*. **Proven** on the chart (`renders/2026-12-17-calib-clear-960b/`, `beside-photos.jpg` against `beside-photos-v2.jpg`).

### The lens

Full-frame 36 mm sensor. Angles of view across and up: 28 mm 65.5° x 39.8°; 35 mm 54.4° x 32.3°; 50 mm 39.6° x 22.9°. The lengths were chosen as a person would carry them: 28 mm for a walk and the whole of a place, 35 mm for a wall and a distance, 50 mm for people and the ground, near the eye’s own sense of size.

**Depth of field.** The cameras are pinholes (`fStop = 0`), sharp everywhere; a real lens is not. Allow two pixels of blur (c = 18.75 µm) and the hyperfocal distance is H = f² / (N c) + f. For `ground`, 50 mm focused at 1.25 m: at f/8, H = 16.7 m and the sharp band is 1.16 to 1.35 m; at f/16, 1.09 to 1.47 m. A photograph of ground taken like ours is sharp only in a strip, so the judge compares only the part of a photograph that is in focus, and the credits record each photograph’s f-number (the check of 17 December). A rendered depth of field is **planned**, for the last pictures only.

### Samples and noise

Karma traces rays at random, so a pixel’s noise falls as 1 / √N with N samples: 512 samples are √8 = 2.8 times less noisy than 64. Form is worked at 960 x 540 and 64 samples (21 to 33 s a shot on the stand-ins, 20 s of it loading); frames to be judged are 3,840 x 2,160 at 512 samples (5 to 15 minutes estimated; to be measured on the first). Light paths: diffuse 4, volume 2, reflection 6.

**No denoiser** on a judged frame: it smooths exactly the grain and the crack edges that are being judged. Noise itself reads as fine detail and could let a smooth frame pass, so the judge measures detail on what two renders with different seeds share (one spectrum times the other’s conjugate), which takes away about 97% of the noise. **Proven** on the judge’s tests.

### Why raw pictures look wrong

Each of these was seen on Tatooine, and each makes a frame that cannot be judged:

| what you see | why | the fix |
| --- | --- | --- |
| everything red, “like Mars” | Karma in Houdini 22 writes linear Rec.709 (its OCIO `scene_linear`), and the frame was read as ACEScg | read the space from the config’s `scene_linear` role |
| 200 times too dark | the colour limit of 10 on absolute units | the lights’ exposure of −13 |
| every frame a different brightness, one to two stops under the photographs | each frame exposed on its own average (an automatic exposure) | the incident meter on the setting’s light |
| flat, grey, washed out | the ACES 2.0 view | the photographic response above |
| far land as sharp and dark as near land, a band at the horizon | no air: the render holds the land, the air is added after | `apply_aerial.py` from the camera depth |
| the sun 30 times too dim and a black-looking sky | Karma’s distant light reads its intensity as radiance over the disc unless `normalize` is on | `normalize` on, and the sky’s own units |
| a black beauty pass once a depth pass was added | the beauty must be the light path expression `C.*[LO]` | as Houdini’s Karma Render Settings writes it |

## 4. The planet

### Radius, gravity and day

| | value | source | what it sets |
| --- | --- | --- | --- |
| radius | 5,232.5 km | Legends (diameter 10,465 km), via Jedipedia | the horizon, distances between places, the planet’s samples |
| gravity | 1 g | “standard” in Legends; no canon number | relief the crust holds (as 1 / g), the air’s scale height |
| density this implies | 6.7 g/cm³, 1.22 times Earth’s | ρ = 3g / (4πGR) = 3 x 9.81 / (4π x 6.674 x 10⁻¹¹ x 5.2325 x 10⁶): an iron-rich world | **ours**, a check that the two numbers can live together |
| day | 23 hours | the recipe, from the sources | the suns’ path |
| year | 304 local days | the same | the seasons |
| axial tilt | 12° | **ours**, as the site’s flight code had it; no source gives one | weak seasons, the films’ one hot season |
| air | 0.97 bar | the recipe | Rayleigh scattering |

**The horizon.** From a height h over a sphere of radius R the horizon is d = √(2Rh + h²) away: from 1.7 m, √(2 x 5,232,500 x 1.7) = 4.2 km; from 120 m, 35 km; from 2,000 m, 145 km. So `walk` sees past the 2 km square (the region must stand behind it), and the `horizon` shot needs land to 145 km, which is why the planet lane makes a curved backdrop from the region’s edge outwards.

**How far the ground drops.** Over a distance x the surface falls x² / (2R) below a flat plane: 14 m at the region’s edge (12,288 m from its centre) and 29 m at its corners. Inside the 2 km square it is under 0.25 m and can be ignored; across the region it shows from 2,000 m up. A flat region is fine for every shot but `horizon`; for that one the region must be bent or the backdrop must meet it lower. Not yet tested: **planned**.

**A question for the weather and planet lanes**, found here: the region’s centre is at 33.6° N, and the weather lane solves its sky for a declination of −6°. At noon the sun then stands 90 − 33.6 − 6 = 50.4° up, not the 60° the `noon` setting uses. 60° at that latitude needs a declination of +3.6°, which a 12° tilt allows in summer. Either the date or the setting changes; until then, `noon` is a sun at 60° on a day the recipe does not name.

### How the region lies on the globe

The land lane’s 24,576 m region has its centre at 33.6° N, 8.0° E, with x east and z true north, on an azimuthal equidistant map about that centre (distances from the centre are true). Why there (**ours**): the latitude of the Chott el Djerid, on whose north-west tip the homestead’s set stands, so the suns climb as they did over the filming; the longitude is Nefta’s, and the planet’s prime meridian is ours. The map’s scale error at the region’s corner, 17.4 km out, is about (ρ / R)² / 6 = 2 x 10⁻⁶, a few centimetres: none.

Set into the planet’s map (4,096 samples a cube face, about 2 km each), the region is lifted by one datum, +319 m: the planet’s median height in a ring 4 to 20 km outside the square, less the region’s median along its own edge. The step across the square’s edge between neighbouring samples is 5.8 m at the median, 76 m at most, and no larger than the region’s own ground makes. **Proven** by measurement on the 4,096 map; the frame from orbit still fails beside the films (the planet page).

### How places were set

Every named place is in the planet’s recipe as region metres, or as a bearing and distance from an anchor, or as an area, and `places.py` prints which areas each falls inside so that it can be checked against the sources (Mos Eisley south-east of the Jundland, the homestead on the chott, Ben’s house in the Jundland with the Western Dune Sea round it). The canyon mouth is where the rebuilt land put it, (5280, 1540), not where an older list said. Mos Eisley’s middle, the wreck, is at region (−1600, 2600).

## 5. The decisions

Each with the choices there were, what was seen, the date, and what would change our mind. Dates are 17 December 2026 (UTC) unless said. The owner’s words are on GitHub issue 3001.

### One place perfect first

- **Choices:** the whole region at once at a medium quality; one place at full quality, then the region from the same recipe.
- **Evidence:** the old 24 km frames were all equally soft, and nobody could say which part failed. A 2 km square holds every kind of ground once and renders in under a minute at 960 x 540, so each part can be seen in place within minutes of being published.
- **Taken:** one place, the canyon mouth (04:52; PLAN step 1). **Would change it:** the place passing while the region, made from the same recipe, fails; then the recipe holds hand work and must be found.

### Houdini first, the website after

- **Choices:** build in the browser and improve it; build a 4K master in Houdini and cut the website’s version from it.
- **Evidence:** the owner, 04:10 to 04:35: “how we can make a 4k realsitc world first then we can see how to port to web”. A browser’s budget hides whether a fault is the world’s or the budget’s; a master shows the world alone. Karma XPU on the desktop renders 3,840 x 2,160 with no watermark or cap on the Education licence, and six renders at once met no licence refusal (`notes/machine.md`).
- **Taken:** Houdini first (04:52). **Would change it:** a part that cannot be carried to the web at all; then it is redesigned in the master, not faked on the site.

### Sources in an order of trust

- **Order:** the film as seen, then the series, the Databank and reference books, Legends, the real filming places, and last our own choice, marked `ours`. The fandom wiki refuses scripts; its pages are read on starwars.archivum.wiki.
- **Evidence:** sources disagree. Mos Eisley has 362 docking bays in Legends; at 60 m a plot they fill 1.3 km² (362 x 3,600 m²), the whole of the old town pad, where the film shows a town of a few dozen. The sandcrawler is 40 m in the Databank. The homestead pit is 18 m across and 7 to 10 m deep, measured at the Sidi Driss hotel.
- **Taken:** 10:00 (the owner: “A big thing is also source accuracy”). Mos Eisley is about 1.2 km across with about 24 bays: the film’s view before the old maps. **Would change it:** a better reading of the film itself.

### One owner for each shared thing

- **Evidence:** where two sessions each made their own, they did not match: a grey cap and a red-brown one; a dark camera and a bright one.
- **Taken:** 09:10. The camera’s response is the weather lane’s; where the cameras stand, the stage’s; the list of rock beds, the land’s; the colour of each bed, the surfaces lane’s; true sizes, the planet lane’s; steep rock over about 45°, the land’s. By size: the land over 0.5 m; placement every loose stone of 15 mm and up within 40 m of a camera, 20 cm and up beyond; surfaces everything smaller. The ground before a camera is made once, in order: the land’s height, the surfaces’ 5 mm patch, placement settles its stones on that patch, then surfaces banks sand where placement’s contact map asks. Before this, stones were set on the bare land and the material then moved the ground by centimetres under them, which is why they floated. **Would change it:** nothing in sight; it is the cheapest rule there is.

### Scans before generated things

- **Choices:** stones grown from noise and wear in Houdini; generated by a text-to-3D service; scanned from real ones.
- **Evidence:** grown rocks read as made at one metre, and four took 50 minutes (the models page: “a field of noise is not a history of weather”). Poly Haven’s scans are free (CC0), 8K, with their measured size in millimetres.
- **Taken:** 09:43. Scans first for rock, stones, plaster and plants, recoloured to our beds (only the colour moves); grow or generate only what nobody has scanned. **Would change it:** a world whose rock nobody has scanned (an ice cliff, a city’s alloy); then the grown route, kept for that, comes back.

### The game’s own things where they hold

- **Evidence:** the 2017 game’s full bodies are on the desktop with skeletons and clips (its bantha 71,778 triangles, 41 joints, 17 clips; its Jawa 1.00 m, 45 joints, 30 clips), but at most 2,048 maps. Generated bodies are 300,000 triangles with 8K colour but no rig. Judged side by side on the sheet of 10:11: the game’s bantha loses at 100% on its coat (flat cards of fur, black horns) and wins on its saddle, skeleton and clips.
- **Taken:** 10:06 (the owner wants what is on the bucket used and made photoreal). The game’s parts are the start, brought to our bar: true size, 4K maps or more, real relief, our wear. New is made only for what the game lacks or what loses at 100%. For the bantha: the generated body on the game’s 41 joints, with the game’s saddle and clips (10:17). **Would change it:** a game part that cannot reach the bar however it is worked.

### Which service generates, when something must be new

- **Evidence:** the same Tusken and bantha from Meshy and from Tripo, each about 300,000 triangles, 8K colour and 4K normal and roughness maps, about 2.5 minutes a model. Tripo’s files were 17 to 20 MB against 85; its bantha coat hung in strands and grey-brown where Meshy’s was orange and smeared; its hem was torn like cloth.
- **Taken:** 10:17, Tripo first and Meshy where Tripo fails; no more paid pairs. **Would change it:** a new judged pair.

### Scanned cliffs over a height map

- **Evidence:** a height map holds one height for each place, so a cliff of 85° on a 0.5 m grid is a stack of risers (organ pipes), erosion rounds it into curtains and wax cones, and it can hold no overhang. The land’s own measure: relief over 8 m of 4.9 m where lidar of real cliffs gives 1.06 m, and 87 needles where real ground has none.
- **Taken:** 09:43. The land gives the shape (level beds, ledges, slopes of fallen rock) as height map far off and a 0.2 m volume near the cameras; real scanned rock is laid over the faces at its scanned size. **In test.** **Would change it:** the scans showing as repeats from `over`, where a face 92 m long is 1,000 pixels.

### Real materials only, no stand-in above them

- **Evidence:** a plain colour, one flat albedo for each mask, sat above the real materials in the stage’s layer order, so no frame showed them until 17 December. Every frame read as wax.
- **Taken:** 09:43; the stage was rebuilt the same morning. Nothing plain sits above a real material; a missing part is skipped, never stood in for over another. **Proven** in the stage’s layer list (`stage/layers.json`); its frames are being made.

### One wear tool for all

- **Evidence:** each lane had begun its own dust and streaks, and they would not have matched.
- **Taken:** 10:00 (the owner asked for erosion and weathering as a lane of its own). The land keeps the ground’s form down to 1 m, surfaces keeps clean materials and ripples, placement keeps the sand round each stone; every other kind of wear, dust, streak and drift comes from one tool, whose layers sit above every real material in the stage. **Planned.**

### Less judging

- **Evidence:** the owner, 09:18 to 09:32: “don’t waste a lot of tokens with verify and judge”. Judging had grown its own tools and checks while the ground was still wax.
- **Taken:** 09:43. One sheet a round, looked at once; no more work on tools that judge; no more checks of the plan. What stays: the two measures that catch wax (the flat share and the smoothness gate) and a photograph beside every frame. **Would change it:** two rounds in a row that pass the sheet and fail by eye.

### Push and merge at once

- **Taken:** 10:15, the owner’s word: push as soon as there is something, nobody waits for GitHub’s checks, the merge train merges in order, and a broken `main` is fixed forward. Never a force-push, never a skipped hook.

## 6. What fooled us

| what we saw | what we thought | the real cause | how it was found | now |
| --- | --- | --- | --- | --- |
| every frame of ground and cliff looked like wax | the materials were weak | a plain stand-in colour sat above the real materials in the stage | reading the stage’s layer order, 17 December | gone, with the script that made it |
| `ground` 99% flat, against 0 to 2% in photographs | the light was too flat | no relief under a metre at all: a 1 m mesh, a tiled photograph, a 6 cm displacement and a denoiser | the judge’s flat share | relief at every size, true displacement, no denoiser |
| cliffs as curtains and organ pipes | more noise would break them up | a height map with one sample a metre cannot hold an 85° face; erosion rounds what it has | the land’s lidar measures | volumes near cameras, scanned rock over the faces |
| joints running the full 48 m of the cap, no bedding | the joint law was wrong | every joint cut every layer; beds all of one thickness | beside the Tamerza photographs, where the beds lead | laminae lognormal 0.12 to 2.5 m, joints kept inside their bed |
| stones all of one size | the count was too low | `rockfall.py` capped each block at the bed’s joint spacing; the first pavement’s d50 was 3 cm, giving five times the photograph’s stones over 5 cm | a count on a photograph, and the Weibull law | Weibull about 1.4 times the spacing; lognormal from the count |
| a thin line of stones at a wall’s foot | too few blocks | blocks wandered along the benches (momentum too low, wander too high) | a clay frame from above | momentum 0.85, wander 0.1 |
| pillars and slots in every frame | an erosion fault | an apron given the cliff’s height on scattered 4 m blocks: spikes one cell wide | counting needles | aprons only joined to their wall, at most 55% of its height |
| a violet or lavender noon sky, a near-white sunset | the air model was wrong | not found yet: the sky’s chromaticity at 30° up, xy (0.285, 0.293), is near measured clear skies; photographs’ skies (xy 0.22 to 0.24) are a camera’s picture style. The suspects are the camera’s hue and the dust’s blue absorption with the red ground | beside photographs | open: to be measured against a sky photographed with a chart |
| sunset flat, suns nearly gone | the sunset light was wrong | dust 0.22 called a clear day; clean North African days are 0.08 to 0.15 | the weather states | `clear` 0.12, `typical` 0.25, `hazy` 0.45 |
| a grey band along the horizon | haze | blurring a coarse grid of the higher orders across the horizon mixed ground into sky | the air’s test boards | each hemisphere smoothed on its own |
| blown sand as glitter | too many grains | far grains merged from 1 m into opaque 4 mm specks | by eye | merged from 4 m, sixteen times the points |
| three of five shots black | the sky was broken | the old region stand-in lay 35 to 90 m above three cameras | rendering with it hidden | the region has a hole under the tile |
| a wall frame judged that was never the wall | the wall was bad | the camera looked past the meshed box at the height map’s faces | tracing the camera’s rays | the box holds everything in the frame |
| relief gone from every frame of the wall | the wall was smooth | the sun behind the camera, the flattest light there is | by eye | the wall lit across its face |
| bands of flat ground where tiles met | the scans were soft | hexagon blending with `falloffcontrast` 0.5 averaged relief flat across a wide band | the MaterialX manual | 4 |
| a scanned stone too pale | the scan was wrong | its median, not its mean, set its level; bright grains pulled the mean to 0.51 against the bed’s 0.40 | measuring | the mean set to the bed |
| the planet tuned toward Earth | the colours were Earth’s | it was judged beside the Blue Marble, not beside the films | the owner: “Look at pictures of tatooine not earth” | judged against the films’ shot from orbit |
| salt pans over a quarter of the planet | too much water | every closed basin’s whole floor became a pan | the map’s shares | a pan is the lowest few metres of a basin over 60 m deep |
| a render that took 22 GB of the card | too many grains | motion blur over 575,000 points at a 1/30 s shutter | the card’s memory | 1/250 s, a stills shutter |
| enlarged photographs passed soft frames | — | a photograph enlarged to our width is soft itself | the check of 17 December | never enlarge; bring our frame down instead |

## 7. Working the numbers out again for another world

Copy the method, not the numbers. In order:

1. **Fix the cameras first** (shots, heights, lenses). Then for each shot work out q = d · p / f at its nearest ground and its far edge. That gives the texels a metre for every material, the rungs of the ground’s ladder, and the triangles for every model at every distance. p is 9.375 µm for as long as the frames are 3,840 wide on a 36 mm sensor.
2. **From the planet’s research,** take the radius, gravity, the stars’ sizes and temperatures, the latitude of the first place, and the date. Work out the horizon from each camera height, the ground’s drop across the region, and the sun’s height at each setting. Check that the setting and the date agree.
3. **From the ground’s kind,** find the laws for its own materials, each with a source: how it rests, how its pieces are shared out by size, how its layers and fractures are spaced, its small repeating forms, its reflectance. The desert’s laws on this page do not carry over; the method does.
4. **From the air,** the dust or water in it, its visual range, and the light on level ground at each setting. These set the exposure and the haze.
5. **Write every number into the world’s recipe** (`recipes/<world>/<part>.json`), with its source or `ours`.

### A worked example: a snowfield world

The values below are an example, to show the arithmetic; every one must be replaced by the world’s own research before it is used. A world of radius 3,000 km, one sun 0.5° across, a first place of snow over an ice cliff 50 m high, and air in blowing snow with a visual range of 10 km.

| number | worked | what it changes from Tatooine |
| --- | --- | --- |
| horizon from 1.7 m / 2,000 m | √(2 x 3,000,000 x 1.7) = 3.2 km; √(2 x 3,000,000 x 2,000) = 110 km | the region behind `walk` can be nearer; the backdrop shorter |
| drop at 12 km | 12,288² / (2 x 3,000,000) = 25 m | the region must be bent sooner |
| the ground’s pixel and texels a metre | the same cameras give the same q: 0.235 mm and 4,250 a metre at `ground`’s nearest | nothing: snow needs the same density as sand |
| shadow edge | tan 0.5° = 8.7 mm a metre, one shadow | single shadows; on bright snow the sky fills them blue |
| haze | σ = 3.912 / 10 km = 0.39 a kilometre; the land’s light through 1 km is exp(−0.39) = 68%, through 5 km 14% | the far land goes in a few kilometres, not 50; the first place can be smaller than 2 km for its far shots |
| exposure | incident metering puts snow of reflectance 0.85 at 0.85 / 0.18 = 2.2 stops over grey | the response keeps values under 0.75 (2.06 stops over grey) and rolls above it, so snow sits in the shoulder and its texture is squeezed. Test the shoulder on snow before anything else, beside a photograph of snow with a grey card |
| texture of snow at 2 m and 200 m | the same 1,870 and 19 texels a metre at 35 mm | free scans exist: Poly Haven’s `snow_01` to `snow_03` and `snow_floor` (2 m tiles), `snow_04` (4 m) and `snow_05` (3 m), all 8K (8K over 2 m is 4,100 a metre, enough for `ground` at 1.3 m), and `snow_field_aerial` (80 m at 8K, 100 a metre, for distance); all CC0 ([licence](https://polyhaven.com/license)). ambientCG is CC0 too ([licence](https://docs.ambientcg.com/license/)) |
| an ice cliff’s layers and fractures | the sandstone joint law does not hold for ice; find a measured spacing of crevasses or annual layers for the ice, with its source | the whole cliff recipe |
| triangles | the same 7.3 r / q; ice is smoother, so its large form needs fewer triangles, but its sharp broken edges need their own | — |

For a city world the same steps hold, and two change most: sizes come from the research’s buildings rather than from geology, and the texture for a wall seen from 2 m and from 200 m is the same pair of numbers (1,870 and 19 texels a metre at 35 mm) over far more wall, so a broad layer that carries each building’s own colour matters even more than here. Poly Haven alone holds 108 concrete and asphalt textures, most at 8K or 16K, each with its measured size (`notes/ph-tex.json` lists all 876 of its textures).
