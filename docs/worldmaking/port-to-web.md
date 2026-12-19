# Port to web

Part of [making a world](README.md). Held by `web-port`, who writes it as the exporters are written; the page that draws what they write is [the Tatooine architecture page](../architecture/tatooine.md).

How the Houdini world, the master, reaches the browser. One rule runs through it: the Houdini parts are published once, each with a `current.json` pointer, and an exporter always resolves through the pointer, so a new Houdini version is ported by running the exporter again. Nothing is copied by hand.

## The pipeline

```
<shared>/<part>/current.json  -->  scripts/tatooine/port/<part>.py  -->  <shared>/web/<part>/<version>/  +  web/manifest.json
                                                                           |  served at http://localhost:5178 (dev), R2 (later)
                                                                           v
                                                         src/tatooine/port/source.js: manifest(), part(), url(), json(), bytes()
```

`<shared>` is `C:\Users\tilak\tatooine-master`. A version folder is never changed once written; the manifest row of a part (`{ version, path, made, ... }`) and `web/<part>/current.json` are replaced atomically by `scripts/tatooine/port/web.py`. The page reads the base from `VITE_TATOOINE_PORT` (default `http://localhost:5178`). A part that is not exported is a `PortError('missing-part')` that names it.

## The frame

World frame = the Houdini stage frame: x east, y up, z = -north, metres, origin at the region's anchor (33.6 N, 8.0 E) on the 5,232.5 km sphere. The land files are in the land's own chart (x east, z true north, heights radial over the datum, rows north first), and the converter is the only place the sign of north flips: the cameras and everything the page places use y up, z = -north. Curvature is not baked: the tiles are flat charts, and the page bends them (`curved()` of the terrain lane).

## Status

| part | Houdini state today | exporter | web state |
| --- | --- | --- | --- |
| cameras | stage/full v003: 15 shot cameras, Mos Eisley's street cameras | `cameras.py` (done) | `web/cameras/v003/cameras.json`: 21 cameras plus `orbit_to_ground` |
| camera (film look) | sky/camera.py on claude/tatooine-weather-2 | `camera_pack.py` (done) | `web/camera/v003/develop.json`; JavaScript twin `src/tatooine/port/develop.js`, tested against Python |
| sky | sky v003: suns, dome, 5 air tables a setting | `sky_pack.py` (done) | `web/sky/v003/<setting>/`: suns, SH9, dome, air tables as half floats |
| land | land/region v002 (the heartland, 56 x 80 km at 4 m, 13 film places at 1 m), mouth-v3 v003 (1 m, 0.25 m near) | `land_tiles.py` (done) | `web/land/v002-v003/`: a quadtree of 16-bit tiles, L0 512 m to L11 0.25 m, normals, masks (v001-v003 before it) |
| surfaces | 21 texture sets in the bucket, binding v005 | `surfaces/` (site-materials) | `web/surfaces/v001/`: the sets as KTX2, the binding's rock column and recipe, the wear masks |
| land light | land/region, mouth-v3 | `land/` (site-terrain) | `web/land-light/v001-v003/` |
| planet | planet/map v002 | `planet/` (site-terrain) | `web/planet/v002/` |
| walls, town, models, placement | published parts, USD | `models/` (site-models: placements.py, meshes.py, build.mjs) | building `web/models/v001/` (glTF with meshopt, KTX2, instances in 512 m cells) |
| people | person_farmer v001 (static) | site-models | not yet |
| physics | stamps, presets, collision | later | none |

## Cameras (`cameras.py`)

Reads `stage/full/<newest>/cameras.usda` and `town/street.usda` (placed by `town.usda`'s translate). A USD camera matrix is row-vector: rows 0 to 2 are right, up and back (a camera looks down -Z), row 3 the position. Each camera is written as position, forward, up, right, `matrix` (three.js `Matrix4.fromArray`: columns right, up, back, position), `focalMm`, `sensorMm` [36, 20.25], `vfovDeg`, `hfovDeg`, near, far, its doc and its light. The ones the site must reach have these names: `aerial_heartland`, `canyon_walk`, `mos_eisley_street`, and the orbit view `orbit_canon`. `#/tatooine?shot=<name>` puts the page's camera on one.

**Orbit cameras.** `orbit_<shot>` for each of tat-planet's orbit shots (`scripts/houdini/world/recipes/tatooine/planet.json`, `orbit.shots`: disc, iss, canon, terminator, low_dunesea, low_jundland, low_region), made as `render_orbit.py` makes them: the eye over a latitude and longitude at a height, looking at a point on the ground, north up far off and the sky up in a low orbit. The stage frame is the flat chart round the anchor (`src/tatooine/land/chart.js`) with heights over the datum, and the page bends the world round the eye, so an orbit camera's position is its foot's chart point and its height, and its directions are taken in the chart's axes at that foot. Each carries its suns (`suns` in the planet's frame, `sunsStage` in the camera's axes, `subSolar`) and `light: null`.

**Entry paths.** `paths.orbit_to_ground` and `paths.entry_<place>` (one for each film place of the land/region version): ten keyframe cameras from the canon orbit view down a great circle to the place, each looking at it, the foot trailing it by 0.6 of the height so the last keys come in low and oblique (the canon lens, then 35 mm from 1,000 km, 28 mm under 6 km), ending 1.7 m over the ground: on the walk camera for `orbit_to_ground`, 30 m short of the place's centre looking along the way in for the others.

## Land (`land_tiles.py`)

- **Quadtree.** The root is a square centred on the chart origin, the smallest power of two (1,024 m or more) that holds the region: 32,768 m for region v001 (24.6 km), 131,072 m for v002 (the heartland, 56 x 80 km). Level L has 2^L tiles a side, each 256 cells (257 x 257 samples, the last row and column shared with the neighbour, so two tiles agree on a seam to the bit; the script asserts it); step = root / 256 / 2^L. With the v002 root: 512 m at L0, 4 m at L7 (the region's own), 2 m and 1 m at L8 and L9 (the canyon mouth and the 13 film places), 0.5 m and 0.25 m at L10 and L11 (the mouth's window near the cameras). Each coarser level is the next finer one low-passed by [1 2 1] / 4 each way and decimated, so a level never holds detail finer than its step. The site's runtime (`src/tatooine/land/tiles.js`, `landIndex`) reads any such root.
- **Windows.** The 1 m windows (land/mouth-v3 and land/region/<v>/places/<id>) and the 0.25 m one (mouth-v3/<v>/near) are each laid over the coarser land on a raster grown to whole tiles, feathered over their last 48 m (16 m for the near window); every 1 m window that reaches a raster is laid in, so two rasters that share a tile agree on it. The measured step between a window and the land under it, at its edge, is in the manifest (`seams.windows`).
- **Height** is uint16 per tile: metres = lo + v (hi - lo) / 65535 with the tile's own lo and hi in `manifest.json`, so a tile's resolution is its range over 65,535 (a 120 m tile is 2 mm).
- **Normals** are 256 x 256 RGB PNG per tile, x east, y up, z north, packed (n + 1) / 2, from the unquantised height.
- **The mouth** (land/mouth-v3 v003, 1 m) is laid into the region's 1 m grid with a 48 m feather to the region's cubic-resampled 4 m land, so the two never leave a step; the measured disagreement at the window's edge goes in the manifest (`seams`).
- **Masks** are RGBA PNG mosaics: `s0` rock, pavement, gravel, sand; `s1` silt, talus, ledge, varnish; `d` deposit, fresh, shelter, bed / 16; `s2` salt, flow, block, wind. The region over the square round its window (8 m for v001, 16 m for v002's 80 km, edge values past the window), the mouth and each film place at 1 m (`m/place-<id>_<set>.png`, 2,048 square), the near window at 0.25 m. `manifest.mask_mosaics` gives each one's texels, step, west edge and north edge.
- **files.json** holds every file's size and sha256 (it was inside the manifest; at v002's 7,000 tiles that made the manifest megabytes).
- **Baked light** (sky visibility, occlusion, bent normal) is site-terrain's `land/light_tiles.py`, run on each new land export into `web/land-light/<same version>/`; its tiles are named like the height tiles, so a land export is published only with its own light. It bakes each level in groups of touching tiles, so the film places are baked one by one.
- **Not yet in the tiles**: the wear layers (dust, drift, streak), and baked light for the 0.25 m levels.

## Sky (`sky_pack.py`)

For each setting (morning, noon, sunset): `sky.json` (the suns' direction, angular radius and rgbLux; the meter levels; the dome's nine SH coefficients), `dome.f16` (512 x 256 RGBA half floats, row 0 the zenith, column 0 north, clockwise) and `air-<h>m.f16` for the five camera heights: inscatter AZ x EL x 72 and transmit EL x 72, with the distances (0, then 10 m to 400 km, log). The suns' discs, which overflow the half-float EXR, are removed from the dome (the suns are lamps in the page), and their number is in `sky.json`. They are filled along their own row of elevation from the sky on either side, in log radiance, so the aureole runs on across the patch with no dark hole (morning v003's overflow is about 17 degrees across and reaches the horizon). Every half float is clipped to the largest finite half (65,504): a low morning sun's inscatter near the sun overflows it in a few hundred texels a table (`inscatterClippedToHalf` in `sky.json`). The browser's twin of `apply_aerial.apply` is `L = L_land * T + L_air`, from the camera's height by interpolating the two nearest tables in log height. The transmit is averaged over azimuth; its spread was 0 on v003 and is recorded.

## Camera (`camera_pack.py`, `src/tatooine/port/develop.js`)

The film look of `camera.py` is ported so that a real-time frame is developed by the same curve as a Karma frame: white balance (5,500 K Daylight, Bradford), incident-meter exposure (a level 18% card at scene 0.18; the meter is the geometric mean of the level light and the light where the camera stands, less the setting's compensation), the film view (a power round middle grey, the photographic shoulder, chroma raised in Oklab on the earth hues), sRGB. `develop.test.js` holds it to camera.py's own pixel values within 0.003.

## The parity check

`scripts/tatooine/port/parity.mjs` takes the shot cameras (by default canyon_walk, mos_eisley_street, aerial_heartland, far and canyon_ground), finds the Houdini frame of each, shoots the page at `#/tatooine?shot=<name>&pin=<light>&proof` at 1920 x 1080 in headless Chrome on WebGPU with the page's buttons and credits hidden, puts the two side by side (`renders/<date>-parity-<shot>/{houdini,site,diff}.jpg`) and writes `notes/parity.md` with the biggest gaps first, each naming the lane that owns it.

- **The Houdini frame** is the newest one of that camera at the asked light (morning by default) in `renders/<date>-[full-]<camera>[-<light>]-*/frame.png`. A frame of the whole world (its `settings.json` lists the land, the sky and the town) wins over a part's test frame; frames judged broken by eye are listed in the script's `BROKEN` with the reason. `--list` prints the choice without opening a browser; `--houdini shot=path` overrides it.
- **The light** is the Houdini frame's: the page is pinned to it (morning is the page's `low`).
- **Measured** (`parity_metrics.py`) at the smaller of the two sizes, so neither frame is enlarged: SSIM on luminance, R/G, R/B, saturation, the luminance median and 5th and 95th percentiles and the histogram's distance, and detail (mean gradient and Laplacian variance, site over Houdini). Where Houdini left its `depth.npy`, the colour is measured on the sky and the land apart, so a sky gap goes to the light lane and a land gap to the materials lane.
- **Frame time**: 4 seconds at 2560 x 1440 on the first shot, from requestAnimationFrame and the median of the page's own `gpuMs`.
- The reading by eye below `<!-- reading -->` in `notes/parity.md` is kept when the script runs again.

Each exported camera carries `light` (the shot's light, morning unless the shot names another), so `?shot=<name>` without a `pin` shows the shot at its own light.

