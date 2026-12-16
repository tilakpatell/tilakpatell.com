# Houdini for space: what it bakes, and where each bake plugs in

2026-12-16. Lane: Houdini space (the owner's Mac, desktop app). Claim and state: #3001, comment 7785055623 and the lane's `STATE` comment.

The owner, 16 Dec, asked for space made "better and more realistic and in depth as houdini is good at vfx", and handed over a brief for a Houdini-to-three.js pipeline: a shared Houdini skybox and IBL, procedural asteroid streams, flipbook and VAT effects, and atmospheres with floating-point stability. This page holds that brief against the universe as it is now built. It keeps the parts where Houdini adds something the browser cannot make alone, and says where each part plugs in and who owns the files it touches.

## What changes from the brief, and why

- **No baked skybox.** The brief bakes a Houdini equirect sky (a nebula, a dust band and a blackbody starfield) and uses it as the background and the PMREM source. That sky would be one picture from nowhere. Today the sky is drawn from where the ship is: the Gaia survey, HYG's 109,400 stars with their parallax, OpenNGC's galaxies and the deep field (`docs/architecture/universe-space.md`, `sky/`). The rules also forbid a procedural band in place of the real Milky Way (`docs/health/RULES.md`, "Low and Mid are the same picture"). The ships' reflections already come from a live probe (`skyReflect.js`), which marches the nebulae into its own cube. Anything Houdini adds to a nebula therefore reaches the hulls without an IBL bake of its own.
- **WebP, not KTX2.** Since 16 Dec every map ships as WebP at native size, with data maps lossless. KTX2 is only a lighter extra copy for Low and Mid ("Textures are WebP"). The bakes here write lossless WebP.
- **Shape, not noise.** The nebula march already has fine turbulence: one tiled 64³ RGBA noise (`nebula/nurseryNoise.js`, read as `uNurseryNoise`). What it lacks is form: dust columns standing dark against the glow, ionisation fronts lit on the side facing the star, pillars, shells, globules. Houdini is good at making form, so it bakes form. The tiled noise stays for the fine detail.
- **Owners first.** The nebula, the belt, destruction, rifts and atmospheres each belong to a live lane. This lane bakes, measures and posts pictures. It changes another lane's files only on a hook agreed on #3001.

## Architecture

```
Houdini 22 (hython, Education)          browser (three 0.186)
on the Mac or the houdini runners
                                         nebula march (deep-space lane)
scripts/houdini/space/nebula_bake.py        ^ uNebulaShape (sampler3D), per cloud
  SOPs: volume x4 -> shape wrangle          |
        -> light wrangle -> OUT          src/lib/three/sliceAtlas.js
  nebula_lib.py: seed -> layout,            Data3DTexture (RGBA8, n^3)
        cube -> slice atlas (PNG)           ^ unpacked in the worker
        cwebp -lossless -> .webp         src/lib/three/sliceAtlas.worker.js
  scripts/assets-publish.mjs -> R2  ---->   fetch, createImageBitmap
  (by hash; never git)                       (no premultiply, no colour conversion)
```

A family is a generator plus a seed. A cloud's own seed (`src/lib/space/gas.js`, `expanse/gen/seed.js`) picks a member, so the infinite universe draws many members, never one copy. Each member is baked at three sizes, and a tier picks one size: a smaller cube, never a stand-in (`src/lib/shed.js`'s order).

### Budget, measured on the first family (pillars, seeds 1 to 3)

| | Low | Mid | High | Ultra |
| --- | --- | --- | --- | --- |
| brick per near cloud | 64³ | 128³ | 128³ | 256³ |
| download (lossless WebP) | 0.18 MB | 0.93–0.98 MB | 0.93–0.98 MB | 4.9–5.1 MB |
| GPU (RGBA8) | 1 MB | 8 MB | 8 MB | 64 MB |
| bricks resident | 1 | 2 | 2 | 2 |
| bake time on the M3 Pro (256³ master) | | | | 4.3–5.8 s cook |
| first-frame cost | 0: a brick loads only when its cloud is near, and the march draws its tiled noise until it lands (the `uNurseryReady` pattern) | | | |

The brief's limit of under 5 MB for the default tier's first payload holds with room to spare: Houdini adds nothing to the first frame. Ultra's 64 MB of GPU memory for each brick is the cost of native detail (RULES: High and Ultra have no ceiling). Two can be resident at once, the cloud the ship is in and the next.

## Part 1, in full: nebula families as baked volumes

### The Houdini network (`scripts/houdini/space/nebula_bake.py`; open the saved `.hip` to see it)

`/obj/nebula_pillars`:

1. **`sdf`, `dust`, `gas`, `ion`.** Four Volume SOPs over the cloud's box (−1..1), max-axis sampling at the master size.
2. **`fields`.** A Merge, so the wrangles bind all four by name.
3. **`shape`.** A Volume Wrangle:
   - **The flow.** The lookup is carried back three steps along a curl-noise flow (`curlnoise`, 1.15 cycles per box, 0.022 a step), so edges stream the way a photoevaporating flow does.
   - **The pillars.** Each pillar is a chain of 14 tapered capsules along a bent spine: wide where it rises out of the floor, a waist, and a head at its tip. The pillars are joined to a broken cloud floor and to the evaporating globules at their tips with a polynomial smooth-min.
   - **The surface.** It takes 4-octave fBm plus Worley F1 as billows (`wnoise`, √F1), which gives the cauliflower edge rather than ridged shards.
   - **The outputs.** `sdf`, and the dust `dust = (1 − smoothstep(−0.06, 0.05, d))·clump + 0.05·(1 − smoothstep(0, 0.3, d))`.
4. **`light`.** A Volume Wrangle:
   - **Shadow.** Each voxel takes its optical depth toward the ionising star through the dust (56 steps, κ = 11), so a pillar shades itself and its neighbours.
   - **The rim.** The normal comes from a stencil 0.045 wide, wider than the surface noise, so a rim reads as a rim. The ionised skin is `exp(−d/0.03)` outside the surface and `exp(d/0.012)` inside, brightest where it faces the star (`facing²`).
   - **Plumes and haze.** Plumes stream star-ward off the lit faces, and thin lit gas fills the open cavity.
   - **Ionisation.** `ion` is 0 at a front ([S II], Hα) and 1 in the open cavity ([O III]).
5. **`OUT`.** A Null.

A seed's layout (`nebula_lib.pillar_layout`) is drawn on the Python side and written into the VEX as arrays: two to four pillars, their heights, leans, bends and radii, the globules, and the star's bearing. A family member is therefore one seed, the same on any machine.

### Export

```
hython scripts/houdini/space/nebula_bake.py --seed 1 --res 256 --out out/
cwebp -lossless -z 9 -exact -metadata none out/pillars-1/atlas-128.png -o out/pillars-1/atlas-128.webp
node scripts/assets-publish.mjs ...   # to R2 by hash, as every large asset goes
```

The atlas is the contract between the two halves. Slice z is the tile at column `z % cols`, row `⌊z / cols⌋`; columns are a power of two at least √n (64 → 8×8, 128 → 16×8, 256 → 16×16). The channels:

- R is gas, stored as `√(v / gasMax)`.
- G is dust, stored as `√(v / dustMax)`.
- B is the ionisation, 0..1.
- A is always 255.

`meta.json` carries `gasMax`, `dustMax`, the layout and the Houdini version. The square root keeps thin gas from collapsing into a few 8-bit steps. A constant alpha means a browser's premultiply can never change a channel. The Python writer and the JS reader each test the same layout (`sliceAtlas.test.js`).

### In three.js

`src/lib/three/sliceAtlas.js` (tested) is the loader. `loadSliceAtlas(url, n)` sends a worker (`sliceAtlas.worker.js`) to fetch and decode the WebP with `premultiplyAlpha: 'none'` and `colorSpaceConversion: 'none'`, and to unpack the tiles into cube order. The worker transfers the bytes back, and the main thread makes only the `Data3DTexture` (RGBA8, linear, clamped). It returns `{ promise, cancel }`, and the caller owns the texture and disposes it on leave. With no worker it rejects at once, and the march keeps drawing what it drew before.

The hook proposed to the deep-space lane (theirs to take or change) is a second sampler beside `uNurseryNoise`:

```glsl
uniform highp sampler3D uNebulaShape;   // the cloud's brick, or a 1-voxel empty one
uniform float uShapeReady;              // 0 until the brick lands
uniform vec2 uShapeTop;                 // gasMax, dustMax from meta.json
// p is the march's point in the cloud's box, -1..1
vec4 s = textureLod(uNebulaShape, p * .5 + .5, 0.);
float gas = sliceValue(s.r, uShapeTop.x), dust = sliceValue(s.g, uShapeTop.y), ion = s.b;
// the brick gives the form; the tiled noise still modulates both at fine scale
```

The cloud's seed picks the member's URL, and `nebula/rules.js` already decides when a cloud is near enough to load it.

### The first pictures

`docs/superpowers/evidence/houdini-space/`, with its README. Three seeds of the pillar family are shown in natural colour and in Hubble's SHO palette. Each is marched offline with the same emission and absorption the site's march integrates, read back from the 8-bit atlas, so the picture shows what a browser receives. Beside them is today's nursery on Ultra (`deep-space/nebula-cradle-close-ultra.jpg`). The references are Hubble's Pillars of Creation (heic1501a) and Webb's NIRCam view (weic2216a). Still short of the references: Hubble's pillars carry finer detail at the scale of the globules, and their rims are sharper and brighter against darker bodies. Both are the next pass, with a real advection (Volume Advect with a curl velocity field, or a short Pyro solve) in place of the warped lookup.

### Pass 2, and seeing it in 3D

**The bake:**
- The lookup warp is replaced by real advection: five semi-Lagrangian RK2 steps of the dust and the distance field along a curl-noise flow, as chained Volume Wrangles. Houdini 22 has no density Volume Advect SOP; its VDB advect nodes move level sets and points.
- The dust scatters the cluster's light, reddened by what it crossed.
- The second family, `walls` (Carina), is built.

**The viewer.** `scripts/houdini/space/viewer/` (`serve.py --data <bake dir>`) draws any member at Low, High or Ultra:
- It loads through the site's own loader, and three.js comes from `node_modules`.
- It works out a light volume on the GPU, a draw per layer into a `WebGL3DRenderTarget`.
- It marches with per-channel extinction and single scattering, adds an H II glow round the cloud, and erodes the edges with a tiled Worley detail volume.

That last pairing is the in-site plan in small: the brick gives the form, and the site's own tiled noise gives the detail.

**Ultra cost** on the M3 Pro: 245 to 285 ms for a full 2048×1536 frame at 512 steps. So High and Ultra in the site should keep the march's slots (a share of the frame) rather than full-frame steps.

### Next families

Each family is a new generator in the same bake, with the same atlas:

- **Bok globules.** Dark, round, with a thin rim (Barnard 68).
- **Carina walls:** built in pass 2 (`walls`).
- **Remnant shells.** Filaments on a shell made by a shock (the Veil, the Crab): curves resampled onto a sphere, advected and rasterised.

## Part 2: small bodies (owned by the asteroids lane)

The owner (16 Dec, 09:13) asked for real models, "nothing handmade". So Houdini starts from the real shape models the lane already has (Bennu, Eros, Itokawa, and Dawn's Ceres and Vesta) and makes seeded variants of them rather than inventing shapes:

- **Craters.** Re-cratering with a measured size-frequency law, as VDB stamps of bowl and rim.
- **Boulders and regolith.** Boulder fields scattered by Bennu's cumulative law, and regolith ponds in the lows.
- **LOD cuts.** PolyReduce at 100 %, 25 % and 6 %.
- **Maps.** Labs Maps Baker bakes normal, AO, curvature and height from the dense mesh to each cut, as lossless WebP.
- **Delivery.** glTF with Draco through `gltf-transform`, drawn instanced by the belt as it already is (`mainBeltDraw.js`).

The hook and the go-ahead are the lane's to give on #3001.

## Part 3: effects (destruction is the combat lane's; rifts are the pocket universes lane's)

- **Flares and shockwaves.** A Pyro or Volume VOP solve, rendered to a Labs flipbook atlas (8×8) with motion vectors, so frames blend without stepping. Colour is lossy WebP; the motion vectors are lossless.
- **A rock breaking.** RBD Material Fracture of the rock's own cut, written out as a Labs VAT in rigid mode. Position and rotation go in lossless WebP, as a high byte and a low byte for 16-bit precision, played in the vertex shader, one draw for the whole burst.
- **Rift distortion.** The mesh and a scrolling noise mask for `riftLook.js`'s material.

## Part 4: atmospheres and precision (owned by the Astra air lane and the flight lane)

Planets already have a measured atmosphere and aerial perspective (the Astra air lane). Space is addressed by sector and cell words (`expanse/gen/seed.js`, `space.js`). Houdini's part here is limited to the planets' baked ground. Any precision work on hyperspace travel is the flight lane's to agree, and it must keep the map (`M`) and cockpit (`V`) coordinates.

## Left

- The deep-space lane's answer on the hook, then the march reading `uNebulaShape`, and the in-site PICTURE on Low and Ultra.
- Real advection in the bake, and finer detail at the scale of the globules.
- The next three families.
- Publishing the bricks to R2, then a manifest of families, seeds and sizes.
