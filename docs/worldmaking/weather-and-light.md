# Weather and light

Part of [making a world](README.md). Held by `tat-weather`, who writes it as the work is done. Its tools are `scripts/houdini/world/sky/`, and the world's numbers are `scripts/houdini/world/recipes/<world>/sky.json`. It covers the suns, the sky, the air between the camera and the land, and later blown sand, storms, heat and night.

## What goes in

- **The suns.** For each sun: its temperature, its angular radius, and its illuminance above the air. For a binary, how far apart the two stand and at what position angle. Tatooine's come from the research of 17 December (`sources/light-and-colour.json`): two near-equal G stars, Tatoo I G1V at 5,860 K and Tatoo II G2V at 5,770 K (Legends classes, temperatures from Pecaut and Mamajek 2013), each 0.53° across and 63,750 lux above the air (together one Earth Sun; ours), 2.1° apart (the mean of A New Hope's 1.5° and Return of the Jedi's 2.7°), Tatoo II leading and setting first. The line between them is the ecliptic, 12° (the axial tilt) from the daily path, so at sunset it stands 53.5° below the horizontal, as in the film (53°). Until 17 December the sky used the site's `suns.js`: a 5,900 K sun with a 4,600 K K star, which no source has. The films' red lower sun at sunset is the same kind of star seen through more dusty air.
- **The ground's albedo** under the sky (for the light it throws back into the air, and the blown sand's colour): Sentinel-2 reflectance of the sand-covered ground at the filming places, 0.05 at 400 nm to 0.46 at 750 nm. The earlier table was 1.5 to 3 times too bright.
- **The planet.** Its radius (5,232 km), the latitude, the axial tilt, and the declination of the day the frames are taken.
- **The air**, each number with its source in the recipe:
  - molecules: Rayleigh scattering of a 1-bar dry air (Bucholtz 1995), with a scale height of 8 km;
  - mineral dust: its optical depth at 550 nm, an Ångström exponent of 0.35, a single scattering albedo of 0.92 at 440 nm rising to 0.98 at 870 nm, and an asymmetry of 0.71 to 0.75 (AERONET's desert dust, Dubovik et al. 2002), with a scale height of 2 km (CALIPSO over the Sahara);
  - ozone: a 300 DU column with its Chappuis band;
  - the ground's albedo spectrum: iron-stained sand, low in the blue and about 0.5 in the red.
- **The weather states.** Each is a dust load: `clear` 0.12, `typical` 0.25, `hazy` 0.45. Each setting names one.
- **The settings.** `morning` (Tatoo I 18° up, in the east), `noon` (60°, south) and `sunset` (4°, west).
- **The camera.** One response for every frame: a white balance, an incident meter, and a tone.

## The tools, in order

Python is the terrain venv's (numpy, numba, scipy); hython is Houdini 22's. On the shared desktop, every heavy step (a solve, the air tables, the grains, a render) runs through the queue's own tool, `C:\houdini-space\tools\take_place.py`, which waits for a place and holds it to four threads (`C:\houdini-space\QUEUE.md`). The times below are with the whole machine.

| step | command | what it does | time on the RTX 5090 PC |
| --- | --- | --- | --- |
| 1 | `python sky/test_atmosphere.py` | holds the model to measured Earth skies first | 30 s |
| 2 | `python sky/make_sky.py --recipe … --out sky/build` | solves each setting's sky: a lat-long dome, 2048 x 1024, in cd/m², and the suns' colour and illuminance at the ground (`suns.json`) | 100 s a setting (16 cores) |
| 3 | `hython sky/sky_usd.py --build sky/build --out sky` | publishes `sky/sky.usd` and the domes as EXR | 10 s |
| 4 | `python sky/aerial.py --setting … --height …` | the air between camera and land, for a camera height | 25 s a table |
| 5 | `hython sky/calibrate.py …` | grey ball, chrome ball and chart in each light, measured | 1 min a light at 960 x 540 |
| 6 | `hython sky/airboards.py --master … --settings …` | the air's test card: grey and white boards at 1, 5, 20 and 60 km, the same size in the frame, measured against the sky beside them | 15 s a light |
| 7 | `python sky/streamers.py --camera <a shot's settings.json> --seed … --out sky/sand/<shot>.npz` | blown sand for a shot: the grains in the air at one moment (below) | 10 to 60 s |
| 8 | `hython sky/shots.py --master … --shots … --settings …` | the scene's five shots, rendered, with air added and developed. `--hide <prim>` switches off a prim in that render only. `--stage` and `--tile` take another land version | 20 to 60 s a frame at 960 x 540 |
| 9 | `python sky/shade.py --tile mouth-v2 --fine 2 --out <staging>`, `streamers.py --shot … --tile … --wind planet/wind.json`, `hython sky/sand_usd.py <npz> <usdc>` | the land's shade in the air, and each shot's sand as a USD layer, for a land version | 2 min, 1 to 2 min a shot |
| 10 | `python sky/publish.py --master … --version v00N --from-sky … --staging … --tile …` | publishes `sky/v00N/` whole, then the pointers (below) | 10 s |
| 11 | `hython sky/redevelop.py <renders/folder>`; `python sky/sand_frame.py --from <scene folder> --out <folder>` | a scene frame with the published air and shade; the same shot rendered with the published sand | 10 s; 1 to 3 min at 960 x 540 |

How the sky is solved (`atmosphere.py`):

- It works in 19 wavelengths, 380 to 740 nm, over a spherical planet with an atmosphere 100 km deep. The colour comes at the end, through the CIE 1931 observer to linear Rec.709.
- Single scattering is marched along each view ray. Each step is integrated exactly for its own extinction, and the light toward each sun is read from a table of the air's columns.
- Every higher order, by the air and off the ground, is traced by Monte Carlo at a quarter of the dome's resolution, then lightly blurred: it is smooth. In clear desert air it is a third of the sky's light, and 40% at sunset. It is solved rather than guessed because in measured haze it is most of the low sky ([Astra's haze](../superpowers/landed/orbit-planets/2026-12-16-astras-haze-is-the-measured-aerosol-the-horizon-without-a-line.md)).

The air in front of the land (`aerial.py`, `apply_aerial.py`):

- For each direction and distance (0 to 400 km), a table holds the land's light that gets through and the light the air adds. Single scattering is marched; the higher orders enter as the mean radiance round a point at each height, scaled row by row so that, looking out to space, the table gives the dome itself.
- **The land's shade in the air** (`shade.py`). Air in a canyon's shadow is lit by the sky alone. For each setting, a map holds the height below which the air over each ground point is in Tatoo I's shadow: the most that any ground toward the sun rises above the sun's ray. The grid is 4 m over the mouth tile and 24 m over the region, marching up to 8 km at a low sun. The tables keep the suns' single scattering apart (`single`). Along each pixel's ray, every distance step loses its share of it where the map says the air is shaded. It takes 9 to 34 s a setting. The morning map puts the walk floor in the east wall's shadow, as the render does.
- A frame's beauty and camera depth then give L = L_land·T + L_air per pixel, so far land meets the sky's horizon without a band. It is the same closed form the website uses (`src/tatooine/air/aerial.js`), so the port can carry the tables.

## Blown sand (`streamers.py`)

Sand moves in streamers: ribbons a few tenths of a metre across and many metres long, 1 to 2 m apart, in families under the gusts, with calm bed between. The grains hop, and almost all stay below 30 cm. It is drawn as grains, not as a fog:

1. **The wind** comes from the land lane's map (`land/<tile>/wind.npy`, near-ground, east and north). The map gives the direction and the relative speed, scaled so its median is the recipe's gust: 10 m/s at 1 m. Over the bed the profile is logarithmic, with z0 1 mm over a pebble pavement and 0.1 mm over sand. That gives u* = 0.58 m/s over the reg, above the 0.22 m/s at which 0.25 mm quartz starts to move.
2. **Where sand moves.** Thin ribbons (0.2 m wide, 1.5 m apart, 8 m long, meandering) inside gust patches (6 m by 40 m, over 60% of the ground). The pattern moves downwind at half the wind. The seed picks the moment; a shot takes the moment a family crosses in front of its camera.
3. **Each grain** leaves the bed at a rebound speed (lognormal, median 1.5 m/s up off pebbles, 0.9 m/s off sand, about 35° up). It flies with gravity and Dallavalle's drag through the wind profile. The grains drawn are those launched in the last 1.5 s that have not landed. In the walk shot, hops are 6 cm at the median, 16 cm at the 90th percentile and 34 cm at the 99th; grains move at 4.5 m/s.
4. **How many**: 5×10⁵ grains in the air per m² inside a streamer, about 0.01 kg/m² (Kok et al. 2012). Beyond 4 m from the camera, k = (r / 4 m)² grains are drawn as one point of width d√k. That keeps the area they cover, and so what the camera sees, while each point stays far below a pixel at 4K.
5. **The bed.** Grains bounce off what the camera sees. Over a pavement that is the pebble crests: in the walk shot the rendered ground stands 6 cm (median) to 8 cm (90th percentile) above the height raster. That was measured from a render's depth, and is passed as `--bed-offset 0.083`.
6. **Render**: `shots.py --grains <npz> --shutter 0.004` makes them USD points in a binary layer, with their velocities and Karma's velocity blur, under a 1/250 s stills shutter.

What the walk shot shows: the walk camera stands on a desert pavement (gravel 0.96, no sand within 80 m). The nearest sand sheet is 1.1 km upwind, so sand crosses the reg in sparse streamers. That is the supply-limited look, and real.

## What comes out

`C:\Users\tilak\tatooine-master\sky\`:

- `sky.usd` (text USD, Y-up, metres): `/World/Sky`, with a variant set `setting` (morning, noon, sunset). In each variant:
  - `Dome`: a DomeLight with the solved sky as a lat-long EXR in cd/m². Row 0 is the zenith and column 0 north, going clockwise, which is Karma's own mapping (measured).
  - `TatooI` and `TatooII`: DistantLights at their true angular size (`angle` = 2 × radius), colour and illuminance.
  - All of them carry `karma:light:renderlightgeo`, so the camera sees the sky and the suns' discs.
- `<setting>/dome.exr`, `<setting>/suns.json`, `<setting>/aerial-<setting>-<height>m.npz`.
- **Units.** A DistantLight's intensity is its disc's radiance, measured in Karma XPU: a white card square to a light of intensity 1 and 0.53° returns 2.13e-5, its solid angle over π. So intensity is the illuminance over the disc's solid angle. Every light carries an exposure of −13, so a render holds cd/m² × 2⁻¹³. Karma clamps indirect samples at a colour limit of 10, and absolute values (a noon sky is thousands of cd/m²) made the first frames 200 times too dark.
- **To use it**: sublayer `sky.usd` and pick a setting, as `stage/tatooine.usda` does. Develop with `camera.develop(rgb / 2**-13, levelLux)`, where `levelLux` is in the setting's `suns.json`.

### Published by version (from 17 December, sky `v002`)

The sky is published the way the plan asks of every shared part: a whole new folder, then the pointers. `publish.py` (plain Python, the USD written as text, so it needs no Houdini) does it.

- `sky/<version>/` is written complete under a temporary name (`sky/_making-<version>/`) and renamed once whole. It is never written again; `publish.py` refuses a version that exists.
- In it, for each setting: `dome.exr`, `suns.json`, the air tables `aerial-<setting>-<h>m.npz` (hard links to the same files, so they cost no disk), and `shade-<tile>.npz`, the land's shade in the air over the land version named. Beside them: `rigs/<setting>.usda`, `sky.usd` (all three settings as the variant set), `sand/<shot>.usdc` and `.json`, and `meta.json`, which lists all of it and how to use each.
- `sky/sky.usd` is now a pointer: a small text USD that only sublayers `./<version>/sky.usd`. Every stage that sublayers `sky/sky.usd` moves over at once. `sky/current.json` names the version for the tools that read the tables. Both are written beside and renamed over (`os.replace`), retried for a minute if a render holds the file.
- The textures sit in a new folder for each version, so Karma's `.rat` copies beside them are new too and never stale.
- **The light rigs** (`rigs/morning.usda`, `noon.usda`, `sunset.usda`): one setting each, `/World/Sky` with `Dome`, `TatooI` and `TatooII` and no variant set, for a render layer that wants one light only. Tatoo II's negative blue at sunset is clipped to 0 before its colour is formed.
- **The air for a frame**: `apply_aerial.for_frame(master, setting, cameraHeightM)` returns the table nearest the camera's height (in log), the shade map and where they came from. Then `apply(rgb, depth, dirs, cos, table, cam_pos=eye, shade=shade)`. Without `cam_pos` and `shade` the air in a canyon's shadow is lit as open air, which is what the scene's frames did until now.
- **A scene frame developed again** without the card: `hython sky/redevelop.py <renders/folder> --tile mouth-v2` reads the scene's `frame.exr`, `depth.npy` and `settings.json`, adds the published air with the land's shade, develops with the one camera and writes `frame-air.png`, `.jpg` (quality 92) and `.json` into `<folder>-air/`, since the render folder is its maker's.

## The camera (`camera.py`)

1. **White balance.** A camera's Daylight preset: Bradford adaptation from the daylight locus at 5,500 K to D65.
2. **Exposure.** An incident meter: a level 18% grey card in the setting's light lands on middle grey (sRGB 118), so EV100 = log2(E × 100 / 250).
3. **Tone.** Scene values below 0.75 are kept. Above, a shoulder rolls to white about 3.5 stops over middle grey, on each pixel's largest channel, so hues hold.
4. **Encoding.** sRGB.

`develop(..., ev_comp=…)` and `shots.py --ev` dial in exposure compensation against the meter, as a photographer does. Those frames are written as `frame-ev<…>.png` beside the metered one. At sunset the incident meter reads mostly the sky (4.2 of 4.7 klux), so the metered frame looks like an overcast day. At −1.5 stops it reads as a sunset: `renders/2026-12-17-five-sunset-ev-1.5.jpg`.

Why not ACES: on the calibration chart at noon, the ACES 2.0 SDR view kept colour (mean ΔE 8.5) but pulled the chart's greys 4.5 L* toward the middle, and frames read flat beside photographs. This response gives ΔE 3.6, with the greys within 0.3 L*.

## W001 orbital air

`scripts/houdini/world/sky/compose_orbit_air.py` develops a pinned direct-only orbital plate against the composed USD camera and both distant suns. It integrates spectral single scattering in the curved atmosphere and applies view extinction before the same Scene grade used for the original. The initial diagnostics stop ground rays at the planet datum and use a tangent estimate at partial coverage. The regional aerial tables still serve ground cameras.

The EXR must be full-frame, linear Rec.709, with associated RGBA and a `depth.Z` part that holds camera-axial depth with zero for misses. With `--layers`, reconstruct linear Rec.709 RGB in cd/m² as raw RGB divided by the receipt's `raw_scale`, multiplied by `transmittance`, then added to `inscatter_cdm2`. Multiply by `surface_gain` before extinction only for the separate matched-direct diagnostic. Keep the original alpha as the terrain coverage mask. Use `--off` for the same grade without air.

The W4 matched mode validates the World draw receipts, the exact globe and six opaque diffuse materials, and the Scene suns and grade. Its sibling `orbit_intersections.py` loads the orbital payload and intersects camera rays against its original polygon faces. It returns the terrain hit and interpolated vertex normal for transferring the two authored lights to their local incident air mass. The same hit stops view extinction. Partial limb pixels retain raw coverage and sample representative covered and uncovered rays. The planet datum provides the sun occlusion test. Sun centres represent the two discs, and the transfer estimates the existing diffuse term from the combined beauty.

Run `test_compose_orbit_air.py` for extinction, eclipse and terrain transfer, and `test_orbit_intersections.py` for ray and coverage checks. The 3840×2160 W4 plate completed in 56.5 seconds on eight CPU threads with 1.55 GiB peak working set. The master handoffs at `renders/2026-12-18-fx-W001/air-v001` and `air-v002` record the original diagnostics and the W4 comparison. W4 also saves a matched direct-only PNG before view extinction and in-scatter. The full-air W4 comparison failed visual review. The passage to lower cameras remains open.

`profile_w5_orbit.py` measures the W5 frame 1 orbital plate in sparse rows. Run it under the approved monitored cap with `--w5 <r003/orbit-r001> --suns <sky/v004/morning/suns.json> --response <Scene judging/camera.py> --out <new.json>`. It checks the exact stage and Scene inputs, reads the ZIP chunks for the requested pixels, and traces their centre rays to a reference sphere with relief bounds from the globe audit. The receipt keeps axial `Pz` and alpha alongside those analytic endpoints. It reports extinction at 550 nm by species, three monochromatic extinction probes, 19-wavelength in-scatter in linear Rec.709 cd/m² by altitude, and the separate display responses. Finite-disc eclipse is certified conservatively while transport uses the sun centres. `test_profile_w5_orbit.py` checks multipart samples and duplicate pixels, eclipse geometry, and the density integrals. The W5 measurements are in the master `renders/2026-12-18-fx-W001/air-v003/w5-radial-v002.json`.

## How it is checked

- **Against measured skies.** `test_atmosphere.py`, our own sun, dust 0.1, sun at 60°:

  | quantity | the model | measured range |
  | --- | --- | --- |
  | direct normal | 98 klux | 90 to 110 |
  | diffuse on level ground | 19 klux | 11 to 22 |
  | zenith | 4.9 kcd/m² | 2 to 8 |
  | the sun's reddening at 4° | Beer–Lambert's | Beer–Lambert's |

  The air's columns are checked against the Chapman function and direct integration, both within 1%.
- **Against photographs, with a grey ball, a chrome ball and a chart** (`calibrate.py`, Tatooine, a clear day):

  | setting | Tatoo I, II normal | suns on level | sky on level | level sun:shade | EV100 |
  | --- | --- | --- | --- | --- | --- |
  | morning | 52.6, 17.8 klux | 22.5 klux | 15.0 klux | 2.5 | 13.9 |
  | noon | 88.1, 27.0 klux | 100 klux | 25 klux | 5.0 | 15.6 |
  | sunset | 5.7, 0.5 klux | 0.4 klux | 4.2 klux | 1.1 | 10.9 |

  The sky's light is bluer than the suns': open shade is B/R 1.16 at noon. That is less blue than Earth's 1.32, because the suns are redder and the sand's bounce is red. At 30° up the sky is xy (0.285, 0.293), near measured clear skies (about 0.27 to 0.28). Photographs' skies (xy 0.22 to 0.24) are a camera's picture style, past anything physical.
- **The air at distance**: noon, looking level from 1.7 m.

  | distance | the land's light through | the air adds |
  | --- | --- | --- |
  | 1 km | 92% | 1.0 kcd/m² |
  | 5 km | 66% | 4.4 kcd/m² |
  | 20 km | 21% | 10 kcd/m² |
  | 60 km | 2% | 12.5 kcd/m² |

  That is a visual range of about 53 km, Koschmieder's 3.912/σ for a clear desert.
- **The air's test card** (`airboards.py`, a camera 30 m up, looking level 150° from Tatoo I). Each cell gives a board's contrast against the sky just above it, grey (0.18) then white (0.8). Contrast of 2% is the edge of seeing.

  | distance | morning | noon | sunset |
  | --- | --- | --- | --- |
  | 1 km | −34%, +168% | −59%, +57% | −59%, +61% |
  | 5 km | −21%, +145% | −41%, +54% | −46%, +54% |
  | 20 km | −6%, +56% | −10%, +25% | −28%, +9% |
  | 60 km | 0%, +6% | +5%, +8% | −17%, −14% |

  At 60 km the boards are gone at morning and at the edge of seeing at noon. At sunset they still stand dark against the bright low sky, as far ridges do. Frames: `renders/2026-12-17-airboards-<setting>/`.

## What failed, and why

- **Dust 0.22 as a clear day.** With 0.22, the suns at 4° were nearly gone (Tatoo I 1.5 klux against 4.2 klux of sky), and sunset went flat. Clean North African days measure 0.08 to 0.15, and the site's own clear day is 0.12. The fix is the weather states, with step 1 judged under `clear`.
- **Frames 200 times too dark.** This was Karma's colour limit on absolute units. Fixed with the lights' exposure of −13.
- **A black beauty with a depth AOV.** Karma's beauty must be the light path expression `C.*[LO]`, as Houdini's Karma Render Settings writes it (`render.py`). The depth keeps husk's defaults.
- **Flat frames under ACES 2.0**: see the camera, above.
- **A grey band along the horizon.** The test card showed the sky darkest in the last 2° above the horizon, where a clear sky is brightest. The solve had no such dip (single and higher orders together are flat to 0.05°). It came from blurring and enlarging the coarse grid of higher orders across the horizon: below it, a ray from the ground meets the ground at once and has next to no air, and that mixed into the rows above. Each hemisphere is now smoothed on its own (`make_sky.py`).
- **Blown sand as glitter.** Merging far grains from 1 m made each point at 15 m an opaque 4 mm speck standing for 225 grains. The coverage was right but the variance far too high, and the frame read as glitter on the ground. Merging from 4 m, with sixteen times the points, gives a veil.
- **Grains that did not render.** The predicted coverage (each point's area over its pixel's footprint) showed streamers hiding 5 to 25% of each pixel, but the render showed nothing. The world sits 5.4 km from the origin, where float32 positions step in 0.49 mm, and a 0.25 mm grain is smaller than that step. The points now sit in a frame of their own at the camera (`/World/Weather`, a translate), in small numbers, so Karma intersects them at full precision. Anything smaller than a millimetre in this world needs the same.
- **A 560 MB render file.** Millions of points written as text into `render.usda`. They now go in a binary `grains.usdc`, sublayered.
- **A render that took 22 GB.** Velocity blur over 575k points at a 1/30 s shutter swelled Karma's acceleration structure to 22 GB of the card. The stills shutter, 1/250 s, is the one to use; a long shutter needs the lock.
- **Three of the five shots black.** In the assembled stage the coarse land stand-in, `/World/Land/region`, still covers the mouth tile, 35 to 90 m above the walk, ground and wall cameras, so no light reached them. That is for the stage to fix; until then `shots.py --hide /World/Land/region` renders without it.
- **A walk render that never finished.** husk sat 25 minutes on one thread at 27 GB with the card idle, and tat-scene's render did the same. The cause was the walk ground patch: 4M quads at 2 cm, displaced from a 224 MB EXR at dicing quality 1. With its two displacement outputs cut in the render layer only (`shots.py --set /World/Looks/ground_walk outputs:displacement none`), the frame took 127 s, though still 36.6 GB. `render.py` now stops a stalled husk after `HUSK_TIMEOUT_S` seconds, so a stall gives its place in the queue back.
- **Grains under the drawn ground.** The ground as it renders stands 6 to 37 cm above the land's raster (`height.npy`). Grains now bounce off the surfaces lane's patch where it reaches (`streamers.py --ground-patch surfaces/ground/<shot>`) and off the raster beyond it.
- **Before and after**, the calibration beside photographs: `renders/2026-12-17-calib-clear-960b/beside-photos.jpg` (ACES 2.0) and `beside-photos-v2.jpg` (the photographic response).

## The film look (17 December, the owner: "the colors need work")

The owner saw the canyon frames as one pale beige-grey, like clay. Measured on the ground of the five `-land2-colour` frames (CIE L*, chroma C*, median over land pixels) against the reference photographs of the filming places (`refs/<shot>/`, 20 photographs, the graded Tamerza one left out):

| | shadows (L* 5th pct) | median L* | highlights (L* 95th) | median C* | a*, b* |
| --- | --- | --- | --- | --- | --- |
| reference photographs | 18 | 55 | 75 | 19 | 6, 18 |
| our frames, plain response | 33 | 56 | 81 | 7 | 3, 6 |
| our frames, film look | 24 | 54 | 77 | 18 | 9, 15 |

The shadows were lifted by 15 L*, and the colour was at a third of the photographs'. A camera's own picture style and a film print both do more than the plain response: an S-shaped tone round middle grey and more colour. So `camera.develop` now goes through `film_view` by default (the plain `photo_view` stays, as `view_fn=camera.photo_view`):

1. On each pixel's largest channel, a power in exposure round middle grey: 1.8 below it (deeper shadows), 0.85 above (pale rock stays off white). Middle grey stays at sRGB 118 and greys stay grey (`test_camera.py`).
2. The photographic shoulder, as before.
3. Chroma ×2.6 in Oklab, full on the earth colours (about 70° of Oklab hue) and a third of it on the blue of open shade, falling off in the deepest shadows and near white, and rolled off softly at 0.10 Oklab chroma, about the most the photographs hold.

**The meter where the camera stands** (`camera.meter_lux(suns, lit)`, `apply_aerial.lit_at(shade, eye)`). In the sun it reads the setting's level light as before. A camera in the land's shade (the walk shot in the morning, 50 m deep in the east wall's shade) reads the geometric mean of the sunlit level and the sky alone, as a photographer in a canyon's shade exposes between the two: +0.66 stop at walk, so the floor keeps its detail and the lit walls do not burn.

What it cannot fix: the grade raises the colour that is there. Where the material is one colour (the stand-in region, the floor), the frame is one colour, only warmer. Variation between sand, gravel, beds and varnish is the surfaces lane's.

Frames (960 x 540, morning, the scene's renders developed again): `renders/2026-12-17-<shot>-morning-land2-colour-film/frame-film.{png,jpg}` for walk, ground, wall, over and far; before: the scene's `renders/2026-12-17-<shot>-morning-land2-colour/frame.jpg`.

**Changed the same evening.** The research (`sources/light-and-colour.json`) measured the real ground at the filming places as more saturated (0.5 to 0.9) than the films show (0.04 to 0.29): the films' grades take colour out. So the colour belongs in the materials, and the film look's chroma came down to ×1.8; the toe and shoulder stay.

**And again.** The noon frames showed the canyon floor mint-green. The render itself is olive there, linear (1, 0.96, 0.48) under suns of (1, 0.85, 0.68): the material is greener than red, in every light, so it is the surfaces lane's (real Tunisian sand is R > G > B). The colour gain had made it worse, so it now works only on the earth hues, 30 to 90° of Oklab hue (red-brown to ochre), with no gain on greens or on the blue of shade.

**Measured against the photographs, 17 Dec.** tat-surfaces found the 2 km aerial grey-beige (`notes/colour-check.md`: lit terrain R/B 1.70, saturation 0.39 in the frame against R/B 1.9 to 2.65, saturation 0.49 to 0.65 in the Tunisian photographs). That frame was developed by the camera on `main` (the plain photographic view, no film look). Split by stage on the same `frame.exr`: the render's lit terrain is R/G 1.51, R/B 2.65; the air at 2 to 4 km takes it to R/B 2.44 (dry air, a few per cent of path light, so no grey veil); the plain view takes it to 1.81; the film look at ×1.8 overshoots to R/G 1.69, R/B 3.05. With the surfaces' measured albedos the gain is now ×1.35: R/G 1.50, R/B 2.28, saturation 0.54, in the middle of the photographs. Only 1.5 % of the lit terrain reaches the shoulder, so the shoulder takes no colour off the earth. Before and after: `renders/2026-12-17-far-morning-surfaces-v012-regrade/{before,after}.{png,jpg}`.

**Bounce light** is Karma's own: four diffuse bounces in every render (`karma:global:diffuselimit 4`), off materials with their measured albedo, and the dome holds the light the ground throws back into the air (solved over the measured ground albedo since `v003`). Nothing is added by hand: a fill light would light the shade twice.

## Sky `v003`: the sourced suns and a sunset that reads as one (17 December)

- The two suns as sourced (see "What goes in"), the measured ground albedo, and AERONET's dust. Solved with `make_sky.py` (2.5 min a setting on four threads), the air tables again (15 tables, 7 min), the sand again (its colour follows the ground's albedo). The shade maps are v002's: Tatoo I's path did not change.
- Level light: morning 31.3 klux (suns 19.3), noon 101 klux (82.6), sunset 3.3 klux (the suns 0.25). At sunset the suns' beams are red (Tatoo I G/R 0.49, B/R 0.07 at 4°; Tatoo II 0.36 and 0.005 at 2.3°), the sky toward them warm and away from them blue.
- **The sunset exposure.** The incident meter at sunset reads almost only the sky, so a metered frame looks like an overcast day: the owner's "walk_sunset doesn't read as sunset". `sky.json`'s `camera.meterEvComp` gives each setting a compensation (sunset −1.5 stops, ours), which `publish.py` copies into each `suns.json` and `camera.meter_lux` applies. `camera.develop_frame(rgb, suns, lit)` is the one call for a frame.
- The test's sky colour bound changed with the dust: Earth's sky light is B/R 1.24 under the measured, blue-absorbing dust (the research's own model gives 1.1 at AOD 0.12).
- Frames, 960 x 540: `renders/2026-12-17-{walk,over}-{sunset,morning}-sky3/frame.{png,jpg}`. Before: the scene's `renders/2026-12-17-full-walk_sunset/` and `renders/2026-12-17-walk-sunset-film/` (the old K star; the floor read green-cyan because a sky solved over the old pale ground lit it).

## Land version 2 (sky `v002`, 17 December)

What went in: `land/mouth-v2` (the floor lifted so it drains out of the mouth), the scene's v2 cameras (`stage/v2/cameras.usda`, the same eye and look as `recipes/tatooine/stage.json`, stood on the new heights), `planet/wind.json` version 2, and the surfaces lane's v2 ground patches (`surfaces/ground-v2/<shot>`).

**The air.** The tables themselves depend only on the camera's height, not on the land, so they did not change. What depends on the land is the shade in the air, made again over v2 on a 2 m grid (it was 4 m): `python sky/shade.py --master … --tile mouth-v2 --fine 2 --out <staging>`, 2 minutes for the three settings on four threads. Where it puts the shade's top, against the ground:

| shot | morning | noon | sunset |
| --- | --- | --- | --- |
| walk (floor 105.9 m) | 156.5 m: the floor is 50 m deep in the east wall's shade | 102.5 m: lit | 110.5 m: shaded 4.6 m deep |
| wall (camera 165.1 m) | 161.8 m: lit, the face looks south-east | 158.7 m: lit | 181.7 m: shaded, the sun is behind the scarp |

At the five shots' distances (the farthest land in `walk`, `ground` and `wall` is under 1 km, in `over` under 2 km) clear air takes away 2 to 8% of the land's light, so the scene's frames developed again with the shade (`redevelop.py`) are within a few levels of those without. That is right for a clear desert, with a visual range of about 53 km; only `far` and the step-2 `horizon` lean on the air. Before and after: `renders/2026-12-17-<shot>-morning-land2/frame.jpg` (the scene's, no shade) and `renders/2026-12-17-<shot>-morning-land2-air/frame-air.jpg` (sky v002).

**The camera.** Nothing changed: the incident meter on the setting's level light, Daylight 5,500 K, the photographic tone. Measured on the v2 frames, sunlit slopes facing the morning sun receive about twice the level card's light, so pale limestone lands near the shoulder, and the floor in the east wall's shade reads blue-grey. That is how an incident-metered photograph of the place looks. The flat, waxy look of the walls and floor in these frames comes from the stand-in materials and the forms, not from the light.

**Blown sand.** `streamers.py --tile mouth-v2 --shot <shot> --wind planet/wind.json --place canyon_mouth --ground-patch surfaces/ground-v2/<shot>`. The gust at 1 m comes from wind.json's 14 m/s gusts at 10 m, down the log profile over a 1 mm pavement: 10.5 m/s, u* 0.61 m/s. The land's wind map over the walk view blows toward 68°, 2° from wind.json's "from 250". Hops: 5.6 cm at the median, 16 cm at the 90th percentile, 34 cm at the 99th; grains move at 4.75 m/s.

| shot | grains drawn | points kept | nearest | card, with and without the sand |
| --- | --- | --- | --- | --- |
| walk | 1.95 M | 600 k | 4.4 m | 9.87 GiB, 9.84 GiB |
| ground | 1.83 M | 600 k | 1.2 m | 16.97 GiB, 16.88 GiB |
| wall | 0.87 M | 600 k | 27 m | not rendered |

- **Keeping the card free.** At most 600,000 points a shot (`--max-points`). Grains nearer than twice the merge distance (8 m) are kept whole, because merged near grains read as glitter; when a low camera has more than 60% of the budget within that ring, the ring shrinks until it holds 60%. The far grains are thinned at random and each kept one grows by 1/√(share kept), so the area they cover holds. The sand adds about 0.1 GiB to the frame and 2 to 3 s at 960 x 540.
- **Rendered** with `sand_frame.py`: the scene's own stage for the shot, the published sand layer over it, a 1/250 s shutter: `renders/2026-12-17-walk-morning-sand2/frame.jpg` and `renders/2026-12-17-ground-morning-sand2/frame.jpg` (960 x 540, 64 samples), after a 480 x 270 gate. In `walk` the floor is in shade and the sand barely shows (1.2% of pixels change by more than 6 levels, all low on the floor). In `ground` it shows as a low, fine veil along the floor 3 to 10 m away and across the figure's lower legs (5.3% of pixels). At 960 x 540 a grain is a twentieth of a pixel, so the veil is all that can show. It needs judging at 3840 x 2160, at noon and against a photograph of saltation.

## Left

- The noon sky leans lavender where cameras render it cyan-blue; the sunset sky is pale. Both may be the camera's hue (camera profiles turn blue toward cyan), or the physics (dust absorbing blue, the red ground). This is to measure against a sky photographed with a chart.
- Whether sunset frames take −1.5 stops as part of the one camera response. That needs a desert sunset photographed with a meter reading.
- The land's shade on the air is built for Tatoo I only. Tatoo II, about a quarter of the direct light in the morning, needs its own map and its own share of the air's single scattering.
- Tatoo II's sunset colour has a negative blue (−6 lux): a red so deep it is outside Rec.709. `publish.py` clips it to 0 from sky `v002`; `sky_usd.py` still does not.
- The scene's `stage/render.py` adds the air without the land's shade and reads the unversioned `sky/<setting>/`. It should take `apply_aerial.for_frame` and pass `cam_pos` and `shade`.
- Blown sand at noon and at 3840 x 2160; dust lifted off the floor as a thin, ground-hugging haze (a volume) for windy settings; the sand for `people` and `ship` once they have ground patches.
- Thin cloud: `cirrus.py` and the recipe's `cirrus` section draw a layer of ice at 9.5 km into each frame's sky, pixel by pixel. It is written but not yet judged: its first sky views developed black (wrong units, since mended), and none has been looked at since.
- A test card for two suns: a pole, the grey and chrome balls and a wall, rendered with each sun alone and both, to measure the two shadows, their softness and the bands lit by one sun.
- Blown sand, the dust devil and the wall of dust (a Pyro solve), heat shimmer and the mirage, night, and weather as a system.
