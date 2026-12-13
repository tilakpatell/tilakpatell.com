# From the Curve to the ground

December 11, 2026. The baseline is main at `157fa3ac`. The matched on-foot Pluto images use High detail. Both draw at 1,200 × 797 into a 960 × 638 CSS canvas. The desktop flight captures and low-detail measurements use the same 960 × 640 viewport. The pilot flew into Pluto's landing range in the Curve and pressed E. A second flight held thrust into Pluto until the flight physics reported a crash.

## Before and after

| Scene | Before | After |
| --- | --- | --- |
| Pluto from the landing site | ![Original Pluto settlement](old-pluto.webp) | ![Rebuilt Pluto settlement](pluto.webp) |
| Arrival from the Curve | ![Old loading bar](old-loading.webp) | ![Cruiser descending on Pluto](land.webp) |

| Crash landing on Pluto | On foot in Gazorpazorp’s reception quarter |
| --- | --- |
| ![Genuine crash landing on Pluto](crash.webp) | ![Inside the reception quarter on Gazorpazorp](gazorp.webp) |

[HTML comparison](index.html) · [Controlled landing video](landing.mp4) · [Crash landing video](impact.mp4) · [Royal survey station on Pluto](survey.webp)

## Where the designs come from

Pluto's royal survey and abandoned bore extend the plutonium-mining dispute in *Something Ricked This Way Comes*. Planet Squanch’s wedding grounds and Federation landing field draw on *The Wedding Squanchers*. Gazorpazorp's reception quarter and carrier yards extend the contrast between the women's city and the surface in *Raising Gazorpazorp*. The paths, district names and survey quest were written for the game. [Adult Swim episode guide](https://www.adultswim.com/videos/rick-and-morty) · [The Wedding Squanchers](https://www.adultswim.com/videos/rick-and-morty/the-wedding-squanchers) · [Project setting and art research](../../../research/2026-12-09-space-docks-and-far-space.md)

## Worlds

The nine smaller planets each have three additional districts. Each site connects to the original settlement by a walkable route. Gazorpazorp's five free-roam locations include a divided escarpment, a city entrance and a crashed carrier yard. The rock sled can reach all five. The dust-wall mission still uses its own course.

## Browser checks

The Curve → Pluto flight was tested in Chromium with real W, Shift and E input. At the surface the usable camera rendered behind the fade. On a touch tablet with reduced motion, Throttle and Land led to a still image and then the ready surface. Returning home from a moon showed a portal and opened the playable Smith garage. The 3D-off visit used the existing Pluto cards and requested no arrival art.

The Gazorpazorp reception image uses a development camera placed in the running world at (143, 486). The Pluto station interaction was checked by moving to the district, walking the final five metres with the keyboard and pressing E to read the surveyors’ line. These two inspection views are distinct from the normal flight and on-foot entry captures.

## Performance

The matched Chromium runs used SwiftShader, low detail, a 960 × 640 viewport, service workers blocked and calibration disabled. Cold entry used a new browser context. A reload in the same context supplied the warm run. Time to playable ends after the arrival has finished and the surface is ready. Frame intervals are browser animation-frame samples during an on-foot window. Download size is transferred response bytes through that readiness point, in decimal MB.

| Pluto | Main | Updated |
| --- | ---: | ---: |
| Cold entry | 10.22 s | 8.75 s |
| Warm entry | 7.49 s | 4.94 s |
| Cold model requests | 70 | 23 |
| Cold model transfer | 11.47 MB | 5.61 MB |
| Total cold transfer | 14.73 MB | 8.35 MB |
| Cold on-foot frame interval, median / 95th percentile | 150 / 583 ms | 83 / 167 ms |
| Warm on-foot frame interval, median / 95th percentile | 150 / 283 ms | 100 / 183 ms |

Low detail on this software renderer traded ground sharpness for shorter frames. The original Pluto canvas drew at 960 × 638. The updated adaptive canvas drew at 336 × 223 cold and 403 × 267 warm. HTML controls retained the viewport resolution. [Original low-detail frame](low-before.webp) · [Updated low-detail frame](low-after.webp)

| Gazorpazorp | Main | Updated |
| --- | ---: | ---: |
| Cold entry through the descent | 166.48 s | 18.93 s |
| Warm entry through the descent | 149.99 s | 16.03 s |
| Cold model requests | 46 | 33 |
| Total cold transfer | 25.79 MB | 21.10 MB |
| Cold on-foot frame interval, median / 95th percentile | 817 / 950 ms | 333 / 517 ms |
| Warm on-foot frame interval, median / 95th percentile | 733 / 967 ms | 350 / 650 ms |

Gazorpazorp's software raster buffer went from 960 × 640 to 619 × 413. The old descent advanced with the simulation, which made it particularly long on this renderer. The new arrival plays while the ground prepares. Walking still stuttered in software. At the same 619 × 413 buffer, turning off bloom on low software reduced the median cold interval from 400 to 333 ms and the cold 95th percentile from 883 to 517 ms. During initialization the cold 95th percentile rose from 633 to 1,633 ms in that pair. Both local builds returned 404 for two optional compressed impact-texture variants during the Gazorpazorp test. Each cell represents one run. Hardware-GPU pacing was not measured. [Measured frame and transfer data](measurements.csv)
