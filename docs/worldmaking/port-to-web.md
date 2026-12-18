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
| land | land/region v001 (4 m, 24.6 km), mouth-v3 v003 (1 m, 0.25 m near) | `land_tiles.py` (done) | `web/land/v001-v003/`: a quadtree of 16-bit tiles, L0 128 m to L7 1 m, normals, masks |
| surfaces | 21 texture sets in the bucket, binding v004 | next | the lane's material reads sets from the bucket (KTX2) |
| walls, town, models, placement, people | published parts, USD | next (glTF, KTX2, instance buffers) | the old `public/models/tatooine` set |
| physics | stamps, presets, collision | later | none |

## Cameras (`cameras.py`)

Reads `stage/full/<newest>/cameras.usda` and `town/street.usda` (placed by `town.usda`'s translate). A USD camera matrix is row-vector: rows 0 to 2 are right, up and back (a camera looks down -Z), row 3 the position. Each camera is written as position, forward, up, right, `focalMm`, `sensorMm` [36, 20.25], `vfovDeg`, `hfovDeg`, near, far and its doc. The four the site must reach have these names: `aerial_heartland`, `canyon_walk`, `mos_eisley_street`, and the path `orbit_to_ground` (seven keyframes from 800 km over the anchor to the walk camera). `#/tatooine?shot=<name>` puts the page's camera on one.

## Land (`land_tiles.py`)

- **Quadtree.** Root 32,768 m square centred on the chart origin; level L has 2^L tiles a side, each 256 cells (257 x 257 samples, the last row and column shared with the neighbour, so two tiles agree on a seam to the bit; the script asserts it). Step 128 m at L0, 4 m at L5 (the region's own), 2 m at L6 and 1 m at L7 (the canyon mouth). Coarser levels are the source low-passed by a tent of their own step, so a level never holds detail finer than its step.
- **Height** is uint16 per tile: metres = lo + v (hi - lo) / 65535 with the tile's own lo and hi in `manifest.json`, so a tile's resolution is its range over 65,535 (a 120 m tile is 2 mm).
- **Normals** are 256 x 256 RGB PNG per tile, x east, y up, z north, packed (n + 1) / 2, from the unquantised height.
- **The mouth** (land/mouth-v3 v003, 1 m) is laid into the region's 1 m grid with a 48 m feather to the region's cubic-resampled 4 m land, so the two never leave a step; the measured disagreement at the window's edge goes in the manifest (`seams`).
- **Masks** are RGBA PNG mosaics: `s0` rock, pavement, gravel, sand; `s1` silt, talus, ledge, varnish; `d` deposit, fresh, shelter, bed / 16. The mouth at 1 m (2,048 square), the region at 8 m (3,072 square).
- **Not yet in the tiles**: the 0.25 m near land, the wear layers (dust, drift, streak: `--wear`), baked AO and horizon.

## Sky (`sky_pack.py`)

For each setting (morning, noon, sunset): `sky.json` (the suns' direction, angular radius and rgbLux; the meter levels; the dome's nine SH coefficients), `dome.f16` (512 x 256 RGBA half floats, row 0 the zenith, column 0 north, clockwise) and `air-<h>m.f16` for the five camera heights: inscatter AZ x EL x 72 and transmit EL x 72, with the distances (0, then 10 m to 400 km, log). The suns' discs, which overflow the half-float EXR, are removed from the dome (the suns are lamps in the page), and their number is in `sky.json`. The browser's twin of `apply_aerial.apply` is `L = L_land * T + L_air`, from the camera's height by interpolating the two nearest tables in log height. The transmit is averaged over azimuth; its spread was 0 on v003 and is recorded.

## Camera (`camera_pack.py`, `src/tatooine/port/develop.js`)

The film look of `camera.py` is ported so that a real-time frame is developed by the same curve as a Karma frame: white balance (5,500 K Daylight, Bradford), incident-meter exposure (a level 18% card at scene 0.18; the meter is the geometric mean of the level light and the light where the camera stands, less the setting's compensation), the film view (a power round middle grey, the photographic shoulder, chroma raised in Oklab on the earth hues), sRGB. `develop.test.js` holds it to camera.py's own pixel values within 0.003.

## The parity check

`scripts/tatooine/port/parity.mjs` takes a shot camera, shoots the page at `#/tatooine?shot=<name>&proof` at 1920 x 1080 in headless Chrome on WebGPU, puts the Houdini frame of the same camera beside it (`renders/<date>-parity-<shot>/{houdini,site,diff}.jpg`) and writes `notes/parity.md`: SSIM, mean R/G and R/B, saturation, the luminance histogram, the texel density and the GPU frame time at 1440p, the biggest gaps first.

