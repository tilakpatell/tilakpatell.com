# Every real body the Universe draws, and the best measured map of each

## The question

The owner, 2026-12-14: “Make the universe use NASA maps and stuff to make it look amazing and incredibly high res”, “photorealistic with amazing 4k-8k quality it should aim to work for apple m chip macs but also 5090 rtx”. Which real bodies and skies does the Universe draw, from which file, at what size and from whose data; and what is the best public-domain, measured product for each?

How it was found: every path under `public/astra/`, `public/textures/universe/` and `public/textures/earth/` that `src/` names (`grep -rnoE` over `src/`), each file’s pixels read with sharp 0.35.5, and each source’s host asked from this container on 2026-12-14. “Reached” below means the download URL answered 200 that day.

## What is drawn today

The Universe’s home worlds are invented, and stay so. The real bodies are few:

| Body | Where it is drawn | File before this change | Pixels | Whose | After this change |
| --- | --- | --- | ---: | --- | --- |
| Earth, day | the Travel globe (`planets.js`, `planetMaps.js`) | `astra/explorer/assets/earth.jpg` near; `textures/universe/earth{-sm,,-hq}.webp` far | 8192 × 4096; 1024 to 4096 | INOVE, Solar System Scope, CC BY 4.0 | NASA Blue Marble Next Generation, 1024 to 8192, and 16,384 where baked |
| Earth, night | the same | `astra/explorer/assets/earth_nightmap.webp`; `earth-night{-sm,,-hq}.webp` | 8192 × 4096; 1024 to 4096 | INOVE, CC BY 4.0 | NASA Black Marble 2016, 1024 to 8192 |
| Earth, relief | the same | `astra/explorer/assets/topo.jpg`, a bump map | 4096 × 2048 | Natural Earth III by way of Bjørn Sandvik, public domain | normals from NOAA ETOPO 2022, 4096 and 8192 |
| Earth, seas | the same | `earth-rough.webp`, guessed from the day map’s blue | 1024 × 512 | made here from INOVE’s day map | from ETOPO 2022’s surface under 0 m, 1024 and 4096 |
| Earth, clouds | the same | `earth-clouds-4k.webp` and smaller | 4096 × 2048 | INOVE, CC BY 4.0 | unchanged |
| The Sun | the home sun (`sun.js`) | `astra/explorer/assets/sun.webp` | 4096 × 2048 | INOVE, CC BY 4.0, an artist’s photosphere | unchanged |
| The Moon | the Wanderer’s scan (`deepScans.js`): brightness only, on an invented body | `astra/explorer/assets/moon.webp` | 4096 × 2048 | INOVE, CC BY 4.0, from LRO data | NASA SVS CGI Moon Kit, LROC WAC mosaic, 4096 |
| Mars | Ember’s first world’s scan | `mars.webp` | 8192 × 4096 | INOVE, CC BY 4.0 | unchanged |
| Mercury | Halcyon’s first world’s scan, and Mars’s fallback | `mercury.webp` | 4096 × 2048 | INOVE, CC BY 4.0 | unchanged |
| Venus’s clouds | Ember’s second world’s scan | `venus_atmosphere.webp` | 4096 × 2048 | INOVE, CC BY 4.0 | unchanged |
| Jupiter | Aurelia’s scan | `jupiter.webp` | 4096 × 2048 | INOVE, CC BY 4.0 | unchanged |
| Saturn | Halcyon’s second world’s scan | `saturn.webp` | 4096 × 2048 | INOVE, CC BY 4.0 | unchanged |
| Uranus, Neptune | Glacia’s scan and haze | `uranus.webp`, `neptune.webp` | 4096 × 2048 | Astra’s composites from 2K imagery: enlarged | unchanged |
| Saturn’s rings | generated rings (`ringLook.js`) | `astra/sky/ring-bands.webp` | 8192 × 4 | INOVE, CC BY 4.0 | unchanged |
| The Milky Way | the survey and the flight sky (`sky/survey.js`, `catalogSky.js`, `astraNight.js`) | `astra/sky/milky-way-{4k,8k}.webp`, `astra/galactic16.webp` | 4096 × 2048, 8192 × 4096, 8192 × 5504 | NASA SVS Deep Star Maps 2020 (Ernie Wright), Gaia data | another lane’s: not touched |
| The stars | the catalogue sky | `astra/sky/hyg-*.bin`, `ngc-*.bin` | tables | HYG v4.1 and OpenNGC, CC BY-SA 4.0 | not touched |
| Earth, its own page | `/earth` and the Doomsday incursion (`lib/three/earthMaps.js`) | `textures/earth/*.webp` | 8192 × 4096 day and night, 4096 clouds, relief and water | NASA Blue Marble, Black Marble, cloud and GEBCO images | already measured: not touched |

The scans lend an invented world a real body’s brightness; none of them is that body, so a measured file changes only whose data it is. Earth is the one real body flown up to.

## The best public source for each

| Body | Product | Native pixels | Terms | Host, 2026-12-14 |
| --- | --- | ---: | --- | --- |
| Earth, day | NASA Blue Marble Next Generation, twelve months, with and without topography and bathymetry | 21,600 × 10,800 (and 86,400 × 43,200 in eight tiles) | NASA Earth Observatory imagery, public domain | `assets.science.nasa.gov` reached; `eoimages.gsfc.nasa.gov` reset every connection |
| Earth, night | NASA Black Marble 2016 | 13,500 × 6,750 at 3 km (and 86,400 × 43,200 at 500 m in tiles) | the same | reached |
| Earth, relief | NOAA NCEI ETOPO 2022, 60 arc-second (15 arc-second in tiles) | 21,600 × 10,800 | a United States government work, public domain | `www.ngdc.noaa.gov` reached |
| Earth, clouds | NASA Blue Marble 2002 cloud layer, `cloud_combined_8192.tif` | 8192 × 4096 | NASA, public domain | not found on the new host under its old path |
| Earth, water | MODIS MOD44W land and water mask | 250 m | NASA, public domain | not tried |
| The Moon | NASA SVS CGI Moon Kit: LROC WAC colour, LOLA elevation | 27,360 × 13,680 colour; 23,040 × 11,520 elevation | NASA SVS, public domain | `svs.gsfc.nasa.gov` reached |
| Mars | USGS Viking MDIM 2.1 colour mosaic; MGS MOLA elevation, 463 m | 92,160 × 46,080; 46,080 × 23,040 | USGS Astrogeology, public domain | `planetarymaps.usgs.gov` answered 302 for every guessed name; `astropedia.astrogeology.usgs.gov` did not connect |
| Mercury | MESSENGER MDIS global mosaics, 166 m and 665 m; USGS elevation | to 92,160 × 46,080 | USGS and NASA, public domain | the same |
| Venus | Magellan C3-MDIR radar mosaic, 4641 m colourised; the cloud tops have no global measured map at 4096 | 8192 × 4096 | USGS and NASA, public domain | the same |
| Jupiter | Cassini’s PIA07782 | 3601 × 1801 | NASA/JPL/Space Science Institute | under 4096: cannot fill the scan’s slot without enlarging |
| Saturn, Uranus, Neptune | Cassini and Voyager global maps are under 4096; the sharp ones are community works (Björn Jónsson’s) with their own terms | under 4096 | not public domain: ask before use | not fetched |
| Outer moons, Pluto, Charon | USGS Voyager, Galileo and New Horizons mosaics | Europa 19,630 across; Pluto 300 m | USGS and NASA, public domain | nothing in the Universe draws them |
| The Sun | SDO/HMI Carrington synoptic maps are magnetograms and intensity, not a photograph of a surface | 3600 × 1440 | NASA, public domain | the shader makes the photosphere; a measured map would change little |
| The sky | NASA SVS Deep Star Maps 2020, to 64K, EXR without constellation figures | 65,536 × 32,768 | NASA SVS, public domain | reached; another lane’s |

## What the site should take from it

- Earth is done from measured data in this change ([the files](../assets/real-bodies.md)); its clouds and a true water mask are next.
- A 16,384 day side is within reach of the Blue Marble (21,600 native) and wired, but needs a graphics chip to be looked at before it is published.
- The scans are worth moving to USGS mosaics for Mars and Mercury (both have far more than 8192 of real data) once the product files’ names are read from USGS’s listing; Jupiter, Saturn, Uranus and Neptune have no public-domain measured map at 4096, so they stay, or their slot drops to the measured size.
- A source that is INOVE’s or a community map is credited as such and never called NASA’s.
