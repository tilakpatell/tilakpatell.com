# Sky, suns, dust, haze and storms

Part of [Houdini, step by step](README.md). How the light is made: a sky solved from its air, two suns of their true size in true units, aerial perspective from the same air, blown sand as grains, and what is planned for storms. The weather lane’s own page is [weather and light](../weather-and-light.md) (fuller on `claude/tatooine-weather-75edea`); references are to `scripts/houdini/world/sky/` on that branch, with every number in `recipes/tatooine/sky.json`.

**Where it stands, 17 December.** The light is the part that is right: the calibration frames with a grey ball, a chrome ball and a colour chart measure as a photographer would expect in all three settings, and the stage renders with it. Sky, suns, aerial perspective and the camera’s response are **proven**; blown sand **in test**; storms, heat shimmer and night **planned**.

## The order

| step | file | runs in | time | mark |
| --- | --- | --- | --- | --- |
| solve the sky for each setting | `make_sky.py`, `atmosphere.py` | venv | 100 s single scattering and 23 s higher orders, a setting (`suns.json`, `seconds`) | proven |
| the sky as USD lights | `sky_usd.py` | `hython` | 10 s | proven |
| aerial perspective tables | `aerial.py` | venv | 25 s a table | proven |
| calibrate with balls and a chart | `calibrate.py` | `hython`, Karma XPU | about 1 min a setting | proven |
| the camera’s response | `camera.py`, `develop.py` | venv | under a second a frame | proven |
| blown sand | `streamers.py`, then `shots.py --grains` | venv, then `hython` | 20 to 60 s a frame | in test |

## The sky from its air (proven)

`make_sky.py` solves, for each setting, the sky in every direction from the planet and its air, at 19 wavelengths from 380 to 740 nm, then turns the spectrum into linear Rec.709 in cd/m²:

```
python make_sky.py --recipe recipes/tatooine/sky.json --out M/sky/build --settings morning noon sunset
```

- **The planet**: radius 5,232 km, air 100 km deep, latitude 24° N, tilt 12° (the site’s own numbers in `src/tatooine/sky/`). The latitude is wrong for the canyon mouth: the planet lane’s `planet.json`, which owns the planet’s facts, puts the region at 33.6° N, and the wear tool uses 33.6° too. At 33.6° N a declination of −6° puts the noon sun 50.4° up, not 60°; keeping 60° needs a declination of +3.6° ([numbers and decisions](../numbers-and-decisions.md#radius-gravity-and-day)). Until the weather lane reads the latitude from `planet.json`, the sky is solved for a place about 880 km south of the land (9.6° of a 5,232 km radius) it lights.
- **Rayleigh scattering** by an Earth-like dry air at 1 bar: 1.3558 × 10⁻⁵ per metre at 550 nm at the ground, scale height 8 km, falling as wavelength^−4.08 (Bucholtz, 1995).
- **Dust**: aerosol optical depth at 550 nm 0.12 on a clear day (0.25 typical, 0.45 hazy), Ångström exponent 0.35, scale height 2 km, single-scattering albedo 0.92 to 0.98 and asymmetry 0.71 to 0.75 by wavelength, from AERONET’s North African and Arabian sites (Dubovik and others, 2002; Holben and others, 2001).
- **Single scattering** is marched with both suns through the planet’s shadow; **higher orders** by Monte Carlo (256 paths on a 256 × 128 grid), a third of the sky’s light at noon (`higherOrdersShare` 0.34).
- Out: `dome.npy`, 2,048 × 1,024 lat-long, row 0 the zenith, column 0 north, clockwise; below the horizon the far ground seen through the air. And `suns.json`: each sun’s direction, size, colour and illuminance at the ground.

**The suns are never in the dome.** A sun painted into a dome is a few pixels that Karma samples badly; as a light of its own true size it gives sharp, correct shadows.

| sun | temperature | angular radius | illuminance above the air | at noon, through the air |
| --- | --- | --- | --- | --- |
| Tatoo I | 5,900 K | 0.33° | 118,000 lx | 88,087 lx facing it, 76,285 on level ground |
| Tatoo II | 4,600 K | 0.24° | 36,000 lx | 27,032 lx facing it, 23,672 on level ground |

Tatoo II leads Tatoo I by 2.6° (`binary`), so it sets first. At noon the sky adds 25,207 lx on level ground: sun to shade 5.0 to 1, which is what a photographer meters on a clear desert day. These numbers are ours, worked out from the site’s; no film or book gives the suns’ brightness.

**What failed**: a dust depth of 0.22 is not a clear day; 0.12 is. A grey band at the horizon came from smoothing each half of the dome on its own; the dome is now smoothed whole.

## The sky as lights (proven)

`sky_usd.py` (`hython`) writes `M/sky/sky.usd`:

- A **DomeLight** with the lat-long EXR, `normalize` off.
- Each sun a **DistantLight**, `angle` twice the angular radius, `normalize` off, and its **intensity is its illuminance divided by its disc’s solid angle**, so it is a radiance (`sky_usd.py:21`, `disc_solid_angle`). For Tatoo I at noon: Ω = 2π(1 − cos 0.33°) = 1.042 × 10⁻⁴ sr, so 88,087 / 1.042 × 10⁻⁴ = 8.45 × 10⁸ cd/m². Its colour is its Rec.709 illuminance divided by its luminance.
- `karma:light:renderlightgeo` on, so a sun seen in a chrome ball is a disc.
- **Every light carries an exposure of −13** (`sky_usd.py:3`): a render holds cd/m² × 2^−13, noon sand about 1.8. In absolute units, sunlit sand is about 15,000 cd/m², over Karma’s colour limit (10 by default), and the frames came out 200 times too dark. The stage’s render settings also raise the colour limit to 1,000 ([rendering](rendering.md)). `develop` divides by 2^−13 again before the camera’s response.

**What failed elsewhere**: the land lane’s clay frames turned `normalize` on instead, after a sun 30 times too dim left the sky to light everything. Either works if it is done with the arithmetic; mixing the two does not.

## Calibration (proven)

`calibrate.py` stands an 18% grey ball (25 cm), a chrome ball (reflectance 0.62) and a 24-patch colour chart on the land near the canyon’s mouth, on one plain sand albedo so that what is measured is the light, renders each setting, and reads off: the ball’s lit side against its shade, sunlit ground against the ball’s shadow, the shadow’s colour, a sunlit white’s colour. A sky change that moves these numbers is wrong until shown otherwise.

## The camera’s response (proven)

`camera.py` develops every frame of every lane the same way (`recipes/tatooine/sky.json`, `camera`):

1. **White balance**: Bradford adaptation from the daylight locus at 5,500 K to D65, a camera’s Daylight preset. So shade is blue and low suns are orange, as in a photograph.
2. **Exposure**: an incident meter, EV100 = log2(E × 100 / 250), E the illuminance on a level card (ISO 2720’s C = 250). At noon E = 125,164 lx, so EV100 = log2(50,066) = 15.6, the sunny-16 rule. A level 18% grey card lands on sRGB 118.
3. **Tone**: identity up to 0.75, then a shoulder to white 3.5 stops over middle grey, on the largest channel so hues hold; then sRGB.

**Why not ACES**: on the chart, ACES’s film curve pulled greys 4.5 L* toward the middle and gave a mean colour error (ΔE) of 8.5 against 3.6 for this response. Auto exposure was tried in the scene lane with ACES and gave frames that changed brightness with what was in them.

## Aerial perspective (proven)

`aerial.py` (venv) writes, for a camera height, a table of what the air between the camera and a point adds and takes away, by direction and distance (0, then 10 m to 400 km, log-spaced): `aerial-<setting>-<height>m.npz`, made at 0.3, 1.7, 30, 120 and 2,000 m. `apply_aerial.py` looks up every pixel of a frame by its direction and depth: L = L_land × T + L_air. Higher orders enter as an even glow from the mean light round each height, scaled so that looking out to space the table gives the dome itself, so the far land meets the horizon without a step. **Not held**: the shade of the land on the air; a canyon’s shadowed air is lit as open air.

Done after the render, not in it, because Karma’s volumes over 400 km would cost minutes a frame for the same answer. It needs a depth pass: `Pz` with Karma’s default settings ([rendering](rendering.md)). The website does not read these tables: its own aerial perspective (`src/tatooine/air/aerial.js` on `main`) uses the closed form of the same single-scattering sum, L = L₀T + (S/σ)(1 − T), over the air numbers in `src/tatooine/sky/air.js`, which the recipe also starts from. So the game and the frames share their air, not their code ([faster](faster.md)).

## Blown sand (in test)

`streamers.py` (venv) makes the grains a camera sees in the air at one instant:

- **The wind near the ground**: direction and relative speed from the land’s wind map, scaled so its median is a 10 m/s gust at 1 m; a logarithmic profile U(z) = (u*/κ) ln((z + z0)/z0) with κ 0.4 and z0 0.1 mm over sand, 1 mm over a pavement of 1 to 3 cm pebbles (Greeley and Iversen, 1985). Sand moves only above a friction speed of 0.22 m/s for 0.25 mm quartz (Bagnold).
- **Streamers**: transport runs in ribbons a few tenths of a metre across and metres long, a frozen random field stretched along the wind.
- **Grains**: 0.25 mm median, each launched with a rebound speed, flown with gravity and drag through the profile; those in the air now are those launched in the last second that have not landed.
- **Far grains are merged**: beyond 4 m, k = (r / 4 m)² grains become one point of width d √k, so the area the camera sees is kept and each point stays far under a pixel at 4K. Merging from 1 m made every far point an opaque speck: glitter, not a veil.

`shots.py --grains` writes them as USD points with `primvars:karma:object:geovelblur` on (`shots.py:68`) and the camera’s shutter at 1/250 s. **What failed**: a 1/30 s shutter over 575,000 grains took 22 GB of the card. Measured: a 3840 × 2160 crop at 64 samples with grains in 19.8 s of render.

## Storms, shimmer and night (planned)

Not started on 17 December. The ideas, for whoever takes them:

- **A sandstorm wall (haboob)**: a Copernicus Pyro simulation (`pyrosolver_sparse`; the only use of it in the repository so far is the space scenes’ `nebula_pyro.py:159`) driven by a gust front, its density at a distance replaced by the aerial tables with a dust depth of 2 to 5. Inside the storm, the hazy setting’s air and a dense `streamers.py`.
- **Heat shimmer**: a refraction pass after the render, from a temperature field near the ground, not in Karma.
- **Night**: a moonless desert sky of stars and the Milky Way at their true brightness, which the same camera response must hold without a second curve.

## For another world

The tools are the same for any planet with air; only the recipe changes. Hoth: one sun, thin cold air, ice crystals in place of dust (high single-scattering albedo, a strong forward peak, halos), and blowing snow from `streamers.py` with snow’s grain, density and threshold. Kamino: thick wet air, cloud over all (a dome from a cloud layer, the sun’s direct light near zero), rain as streaks in place of grains, spray near the sea. Coruscant: a city’s haze (smog aerosol, lower single-scattering albedo, warmer), traffic and lit windows as lights, and night as the main setting. What every world keeps: suns as distant lights of true size and illuminance, a dome from a solve, exposure −13 on every light, the balls and the chart, the one camera response, aerial perspective from the same air.
