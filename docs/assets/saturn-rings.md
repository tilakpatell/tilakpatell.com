# Saturn’s rings from measured profiles

Saturn’s rings by radius, for whoever draws them on the universe map: two strips a size under `public/textures/solar/`, made by [`scripts/ring-maps.mjs`](../../scripts/ring-maps.mjs) from four measurements and named by [`solarMaps.js`](../../src/components/universe/solarMaps.js)’s `solarRing` (tested). A strip runs from 74,000 to 141,000 km from Saturn’s middle, left to right (`SOLAR_RINGS.saturn`; Saturn’s equatorial radius is 60,268 km), so the D ring’s outer edge, the C, B and A rings, the Cassini Division, the Encke and Keeler gaps and the F ring are all on it. Nothing is made up between samples: a texel is the mean of the samples that fall in it, and at 8,192 a texel is 8.2 km of radius.

## Sources

| What | Source | Samples | Its terms |
| --- | --- | --- | --- |
| How much light the rings stop | [Cassini UVIS stellar occultation, β Centauri, rev 81 ingress](https://pds-rings.seti.org/holdings/volumes/COUVIS_8xxx/COUVIS_8001/data/), `UVIS_HSP_2008_231_BETCEN_I_TAU01KM.TAB`: normal optical depth | 78,862, a kilometre each, 72,828 to 151,689 km | NASA Planetary Data System, Ring-Moon Systems Node (volume COUVIS_8001, Colwell et al.). PDS data are public; the node asks for the volume’s citation |
| Brightness, lit side | [Voyager 2 imaging scan](https://pds-rings.seti.org/holdings/volumes/VG_28xx/VG_2810/DATA/), `IS2_P0001_V01_KM002.TAB`: I/F in the clear filter | 32,351, two kilometres each, 74,000 to 138,700 km | PDS volume VG_2810 (Showalter et al.) |
| Brightness, unlit side | Voyager 1, `IS1_P0001_V01_KM002.TAB` | 33,301, to 140,600 km | the same |
| Hue | [Cassini’s natural-colour ring mosaic, PIA06175](https://science.nasa.gov/photojournal/panoramic-rings/) | 5,890 × 1,000, 74,565 to 136,780 km | credit NASA/JPL/Space Science Institute |

The sizes and SHA-256 of the four files are in `scripts/data/ring-sources.json`; `node scripts/ring-maps.mjs fetch <folder>` holds each to them.

## The two strips

- `saturn-rings-{8k,4k,2k,1k}.webp`, 8 rows of one line, lossless (13 kB at 8,192). Colour: the hue from Cassini’s strip times Voyager 2’s lit brightness. Alpha: how much of a ray straight through the ring plane is stopped, 1 − e^−τ, averaged over the texel (so a gap narrower than a texel thins it rather than vanishing).
- `saturn-rings-light-{8k,4k,2k,1k}.webp`, data. Red: the lit side’s brightness over its greatest. Green: the unlit side’s, which is the light that comes through and is brightest where the rings are thin. Blue: the optical depth itself over 5 (clipped there), for a renderer that slants its rays: a ray at elevation B meets e^−τ/sin B.

The hue is taken broadly (about 600 km of radius), since the photograph’s three colours are not registered to a texel at a sharp edge; where the photograph is too dark or burnt out to white, the nearest good column’s hue is used; and it is never bluer than grey, as the rings’ ice is at every radius measured. Past 138,700 km, where Voyager’s lit scan stops, the brightness follows what is stopped. Every level is the 8,192 strip brought down.

## What is not here

How the rings are lit, their shadow on the planet and the planet’s on them, and the sparkle of single particles close up are the drawing’s, not the strip’s. `scripts/preview/solar.html?rings=22` shows a strip on a flat ring with no shading at all, only to look at it. [The pictures](../superpowers/evidence/solar-bodies/README.md#saturns-rings).
