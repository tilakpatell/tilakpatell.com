# The Solar System’s bodies from measured maps

The owner, 2026-12-14: “Make the universe use NASA maps and stuff to make it look amazing and incredibly high res”. The Moon, Mercury, Venus, Mars and Jupiter have maps of their own under `public/textures/solar/`, for the lane that places the real Solar System on the universe map. [`scripts/real-maps.mjs`](../../scripts/real-maps.mjs) bakes them (`bake <folder> solar`), and [`solarMaps.js`](../../src/components/universe/solarMaps.js) (tested) says which sizes each body has and the file for a level. Earth’s are on [their own page](real-bodies.md). Every map is 2:1, centred on longitude 0, east to the right, and no level is larger than its source.

## Sources

| Body | Source | Pixels | Who made it, and its terms |
| --- | --- | ---: | --- |
| The Moon, colour | [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), LROC WAC colour mosaic | 16,384 × 8,192 | Ernie Wright, NASA’s Scientific Visualization Studio. “All of our content is in the public domain (unless otherwise noted)” |
| The Moon, heights | the same kit, LOLA elevation `ldem_16.tif`, kilometres as floats | 5,760 × 2,880 | the same |
| Mercury, colour | [MESSENGER MDIS monochrome basemap, 166 m](https://astrogeology.usgs.gov/search/map/mercury_messenger_mdis_global_basemap_bdr_166m) | 92,160 × 46,080 | USGS Astrogeology, NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington. Access constraints “None”, “Please cite authors” |
| Mercury, heights | [MESSENGER global DEM, 665 m, v2](https://astrogeology.usgs.gov/search/map/mercury_messenger_global_dem_665m) | 23,040 × 11,520, 16-bit, half metres | the same terms |
| Venus, colour | [Magellan C3-MDIR synthetic colour mosaic, 4641 m](https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_synthetic_color_mosaic_4641m) | 8,192 × 4,096 | USGS Astrogeology, NASA/JPL. Access constraints “public domain” |
| Venus, heights | [Magellan global topography, 4641 m, v02](https://astrogeology.usgs.gov/search/map/venus_magellan_global_topography_4641m) | 8,192 × 4,096, 16-bit metres | “public domain”, “Please cite authors” |
| Mars, colour | [Viking global colour mosaic, 925 m](https://astrogeology.usgs.gov/search/map/mars_viking_global_color_mosaic_925m) | 23,059 × 11,530 | USGS Astrogeology. Access constraints “public domain” |
| Mars, fine detail | [Viking MDIM 2.1 colourised mosaic](https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m), the 1 km copy | 21,339 × 10,670 | USGS Astrogeology. Access constraints “Public domain” |
| Mars, heights | [MGS MOLA DEM, 463 m](https://astrogeology.usgs.gov/search/map/mars_mgs_mola_dem_463m) | 46,080 × 23,040, 16-bit metres | “CC0 (public domain)” |
| Jupiter, colour | [Cassini’s cylindrical map, PIA07782](https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/) | 3,601 × 1,801 | credit NASA/JPL/Space Science Institute |

Mercury is grey because it is: the monochrome basemap is the ground as MESSENGER’s camera saw it, where the MD3 colour mosaic (three filters from 430 to 1,000 nm, stretched) reads blue. Mars’s colour is the Viking colour mosaic’s own, which is soft, given the fine detail of the sharper MDIM 2.1 mosaic of the same ground, whose own tint is not Mars’s: each texel’s colour times MDIM’s brightness over that brightness smoothed across about 0.9 degrees (`sharpened` in the script), so nothing broader than that comes from MDIM. Venus’s colour is radar brightness tinted, the ground under the clouds, not what an eye would see; no measured global map of its cloud tops is published at these sizes. Its cloud deck is generated ([Venus’s cloud deck](venus-clouds.md)). Jupiter’s map is 3,601 across, so that is its largest level. Saturn, Uranus and Neptune have no public-domain global map ([the inventory](../research/2026-12-14-real-bodies-inventory.md)).

## What is baked

Sharp 0.35.5, Lanczos3, WebP at effort 6: colour at quality 88 (8,192) and 86, normals at 92. The normals are worked as Earth’s are ([the real bodies’ maps](real-bodies.md)), red east and green north, from heights averaged down to the file’s size; USGS’s signed 16-bit files are read by `scripts/lib/int16-tiff.mjs` (tested), since sharp clips what is under zero. A gap in Venus’s survey lies level. The slopes are baked steeper than life: the Moon’s and Mercury’s 5 times, Mars’s 8, Venus’s 10.

The files, their sizes and checksums are listed by `node scripts/real-maps.mjs bake <folder> solar` as it runs, and held by `solarMaps.test.js`, which fails if a file the table names is missing.
