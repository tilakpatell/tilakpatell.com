# Numbers to judge by

Measured or calculated sizes that a made world is held to, each with its source. They were gathered for Tatooine on 17 December 2026 and hold for any dry, rocky place. Where a photograph of the place being made says otherwise, the photograph counts.

## How close the cameras look

| what | number | source |
| --- | --- | --- |
| One pixel of `ground` at the bottom edge of a 3840 frame (ground 1.25 m from the lens) | 0.23 mm, so at least 4,340 texels a metre there | calculated from the stage's cameras |
| Texels a metre each shot needs, one pixel a texel | `ground` 6,500 at its nearest and 2,700 at 2 m; `people` 1,070 at 5 m; `walk` 850 at 3.5 m; `wall` 190; `over` 20 | the lane's plan |
| Horizon on a 5,232.5 km planet, from 1.7 m / 120 m / 2,000 m | 4.2 / 35 / 145 km | calculated; radius from [Jedipedia](https://jedipedia.net/wiki/Tatooine) |

## Land

| what | number | source |
| --- | --- | --- |
| Relief over 8 m with the slope taken out, 1 m lidar at Factory Butte, Utah: cliffs / shale badlands | 1.06 m / 0.15 m | lidar measured for this lane |
| Same lidar, cliffs: land between 32 and 37 degrees; land steeper than 75 degrees (compare only at a 1 m cell) | 7.4%; 1.1% | same |
| Growth of a wash's width with drainage area A | A^0.35 to A^0.4 | [USGS PP 282-A](https://pubs.usgs.gov/pp/0282a/report.pdf) |

## Rock and stones

| what | number | source |
| --- | --- | --- |
| Joint spacing in a sandstone bed of thickness t (metres) | s = 4.51 t / (6.76 + t): 0.31 m at 0.5 m, 1.03 m at 2 m | [Moenkopi, 15 beds](https://doi.org/10.1016/j.jrmge.2022.11.003) |
| Spread of spacing within one bed | lognormal, more regular than random | [Solid Earth 11, 2535](https://se.copernicus.org/articles/11/2535/2020/) |
| Talus blocks against the joint spacing above (long / middle / short axis, medians) | about 2.5 / 1.4 / 0.66 times the spacing, with a large spread | [Earth Surf. Dyn. 9, 1073](https://doi.org/10.5194/esurf-9-1073-2021) |
| Farthest fallen blocks: the line from the top of the talus | 22 degrees at the least | [USGS OF 99-578](https://pubs.usgs.gov/of/1999/0578/report.pdf) |
| Share of ground covered by rocks of size D (metres) or larger, k the total cover | k exp(-(1.79 + 0.152/k) D), k 0.05 to 0.40 | [NASA, Golombek and Rapp](https://ntrs.nasa.gov/citations/20030111177) |
| Desert pavement patches: mean stone and cover | 12 mm at 95%; 22 mm at 87%; 45 mm at 69%; patch edges 10 cm or less | [Wood, Graham and Wells 2005](https://www.resolutionmineeis.us/sites/default/files/references/wood-graham-wells-2005.pdf) |

## Sand, mud and salt

| what | number | source |
| --- | --- | --- |
| Wind ripples in fine sand: height over wavelength | about 0.04 (wavelength about 13.5 cm in 0.18 mm sand) | [arXiv cond-mat/0506758](https://arxiv.org/abs/cond-mat/0506758) |
| Gravel ripples: wavelength; wavelength over height | 0.3 m to several metres; under 15 (sand ripples are over 15) | [arXiv 2208.00888](https://arxiv.org/abs/2208.00888) |
| Mud-crack spacing against the dried layer's thickness | about 3 times | [arXiv 1211.6762](https://arxiv.org/abs/1211.6762) |
| Salt-crust polygons: size; share that is ridge | mostly 1 to 2 m (0.5 to 3 m); 24% (± 8) | [arXiv 1902.03600](https://arxiv.org/abs/1902.03600) |
| Height over which blown sand's flux falls to about a third | 4.9 cm in 0.25 mm sand, up to 10.7 cm in 0.53 mm sand | [arXiv 1609.09458](https://arxiv.org/pdf/1609.09458) |

## Colour

Reflectance in satellite bands, red / green / blue, not screen colours ([USGS spectral library 7](https://doi.org/10.5066/F7RR1WDJ)):

| what | number |
| --- | --- |
| Clean quartz sand | 0.49 / 0.45 / 0.40 |
| Quartz sand with 2% goethite | 0.65 / 0.55 / 0.38 |
| Dry playa mud (Stonewall Playa) | 0.49 / 0.38 / 0.28 |
| Desert varnish | 0.06 to 0.09 / 0.06 / 0.05 |

## Air and weather

| what | number | source |
| --- | --- | --- |
| Dust optical depth at 500 nm at the Sahara's edge, May and June: an ordinary day; the highest of that campaign | 0.28; 0.83 | [ACP 14, 11753](https://acp.copernicus.org/articles/14/11753/2014/acp-14-11753-2014.pdf) |
| Saharan dust asymmetry at 550 nm | 0.75 | [ACP 11, 10733](https://acp.copernicus.org/articles/11/10733/2011/acp-11-10733-2011.html) |
| Dust devils: width; height; time of day | about 7 m; half are 3 to 50 m tall; seldom before 10:00 or after 17:30 | [Balme and Greeley 2006](https://www.eoas.ubc.ca/~mjelline/453website/eosc453/E_prints/newfer06/2005RG000188.pdf) |
| Haboob walls measured in Arizona | 1,500 to 1,800 m (2011) and 2,400 m (1972) | [ACP 14, 3211](https://acp.copernicus.org/articles/14/3211/2014/acp-14-3211-2014.pdf) |
| Speed of two Saharan haboob fronts | 11.6 and 16.2 m/s | [EGU 2013-197](https://meetingorganizer.copernicus.org/EGU2013/EGU2013-197.pdf) |

## For another planet

Keep the table and change the inputs: the planet's radius sets the horizon, its rock sets the joint spacing and the talus, its dust sets the air. A number with no source does not go in.
