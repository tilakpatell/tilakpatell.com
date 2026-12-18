# Astra 1.5 · Data, artwork and software credits

## Earth relief and glacier outlines

- **Global relief** · NOAA National Centers for Environmental Information (2022), [ETOPO 2022 15 Arc-Second Global Relief Model](https://doi.org/10.25921/fd45-gt74). Astra uses the [60 arc-second surface elevation product](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/). `test/bake-earth.py` filters the 21,600 × 10,800 grid to 16,384 × 8,192, quantizes heights in 8 m steps on land and coarser steps in deep water, then stores row differences in `earthdem.gz`.
- **Everest massif** · [Copernicus DEM GLO-30](https://doi.org/10.5270/ESA-c5d3d65) via the [AWS Open Data Registry](https://registry.opendata.aws/copernicus-dem/). `test/bake-everest.py` crops four source tiles to a 4,096 × 4,096 grid at one arc second and stores rounded elevations in `everest.webp`. See [the GLO-30 licence](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf). The required credit and liability notice in `assets/Copernicus-Licence.txt` accompany these credits in the viewer.
- **Global glacier mask** · RGI Consortium (2017), [Randolph Glacier Inventory – A Dataset of Global Glacier Outlines, NSIDC-0770, Version 6](https://doi.org/10.7265/4m1f-gd79). NASA National Snow and Ice Data Center Distributed Active Archive Center, Boulder, Colorado, USA. Accessed 14 December 2026 via the [OGGM 6.2 archive](https://cluster.klima.uni-bremen.de/~oggm/rgi/rgi62.zip). `glaciers.png` uses numbered regional archives excluding `00_` entries and shapes spanning over 175° longitude. Coverage excludes Greenland and Antarctic ice sheet interiors.
- **Khumbu glacier mask** · RGI Consortium (2023), [Randolph Glacier Inventory – A Dataset of Global Glacier Outlines, NSIDC-0770, Version 7](https://doi.org/10.5067/F6JMOVY5NAVZ). NASA National Snow and Ice Data Center Distributed Active Archive Center, Boulder, Colorado, USA. Accessed 14 December 2026 via [GLIMS](https://www.glims.org/). The South Asia East glacier product returned 1,321 features intersecting 86.34–87.51° E and 27.41–28.56° N. `test/bake-glacier.py` rasterizes both inventories and filters the regional mask into `khumbu.png` on the Everest grid. Flow, crevasses and surface materials are simulated.

- Iceberg shape and coloring draw on the [Canadian Ice Service MANICE classification](https://ice-glaces.ec.gc.ca/content_contenu/ice_codes/manicebackup/CHAPTER2.pdf) and [NSIDC glacier facts](https://nsidc.org/learn/parts-cryosphere/glaciers/glacier-quick-facts).

## Landform stamps

The landform presets (`src/astra/stamps/`) are cut from real elevation, cleaned into normalised stamps by `scripts/stamps/fetch.py` and `scripts/stamps/build.mjs` (`scripts/stamps/recipes.json` lists each place and its window). Each stamp is scaled, turned and eroded again by the bake, so no world shows the place itself.

- **Earth** (the Grand Canyon, Crater Lake, Aso, Mount Fuji, the Virunga volcanoes, Sognefjord, Yosemite Valley, the Matterhorn, the Bernese Alps, the Main Ethiopian Rift, Monument Valley, the Guilin karst, the Badain Jaran and Namib sand seas, Death Valley's fans and Badwater Basin) · [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65) via the [AWS Open Data Registry](https://registry.opendata.aws/copernicus-dem/). © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Used under the Copernicus DEM licence, on the same terms as the Everest massif above.
- **Tatooine's filming places** (Chott el Djerid and the Lars homestead's edge of it, Sidi Bouhlel's ridge by Tozeur, Matmata, Death Valley's Twenty Mule Team badlands, Dantes View and Mesquite Flat dunes, and the Algodones dunes at Buttercup Valley) · [Copernicus DEM GLO-30](https://doi.org/10.5270/ESA-c5d3d65) via the [AWS Open Data Registry](https://registry.opendata.aws/copernicus-dem/), at one arc second, with the same credit and licence as GLO-90 above.
- **Mars** (Olympus Mons, Valles Marineris, Gale) · Smith, D. E., et al., Mars Global Surveyor Laser Altimeter Mission Experiment Gridded Data Record, MGS-M-MOLA-5-MEGDR-L3-V1.0, NASA Planetary Data System, 2003, 128 pixels a degree, via [PDS Geosciences](https://pds-geosciences.wustl.edu/missions/mgs/megdr.html). Public domain (NASA).
- **The Moon** (Tycho, Copernicus) · Smith, D. E., et al., LRO Lunar Orbiter Laser Altimeter Gridded Data Record, LRO-L-LOLA-4-GDR-V1.0, NASA Planetary Data System, 64 pixels a degree, via [PDS Geosciences](https://pds-geosciences.wustl.edu/missions/lro/lola.htm). Public domain (NASA).

## Sky and black hole models

- Astra matches HYG entries to archive hosts and models fictional planetary systems for unmatched stars. Magnitudes, colors and positions inform the near-Sun sky. The remote star fields, dust distributions and galactic structure are generated. Planet brightness draws on [JPL planetary physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html) and the [Lambert phase function](https://academic.oup.com/mnras/article/436/2/1215/1125472).
- The finite-distance Schwarzschild lens and disk images draw on [Gralla, Holz and Wald (2019)](https://arxiv.org/abs/1906.00873), [NASA’s black hole anatomy guide](https://science.nasa.gov/universe/black-holes/anatomy/) and [NASA’s accretion disk visualization](https://science.nasa.gov/svs/black-hole-accretion-disk-visualization/). Astra renders the source images procedurally. The plasma colors, time compression and simulated sources are artistic choices.

## Volcanic landscapes, circulation and forests

- The lava banks, chilled ledges and incandescent cracks draw on [NPS lava flow surface features](https://www.nps.gov/articles/000/lava-flow-surface-features.htm) and [USGS observations of the Kīlauea lava lake margin](https://www.usgs.gov/media/images/march-2-2022-kilauea-active-lava-lake-distal-margin).

- The lava surface blends [Lava 001](https://ambientcg.com/view?id=Lava001) and [Lava 005](https://ambientcg.com/view?id=Lava005) by ambientCG, [CC0](https://docs.ambientcg.com/license/). The game packs displacement, two emissive fields, normal and roughness into two 4096 × 4096 materials. To reproduce the packing, extract both 4K-JPG archives into test and run `node test/bake-melt.cjs`. The flow, cooling and lighting models are original.
- Leaf motion draws on [aerodynamics of falling deciduous leaves](https://pubmed.ncbi.nlm.nih.gov/40328297/) and [wind-induced foliage motion](https://pubmed.ncbi.nlm.nih.gov/29743271/).

- Vent shape and eruption behaviour draw on the National Park Service guides to [cinder cones](https://www.nps.gov/articles/000/cinder-cones.htm), [shields](https://www.nps.gov/articles/000/shield-volcanoes.htm), [calderas](https://www.nps.gov/articles/000/calderas.htm) and [lava surface features](https://www.nps.gov/articles/000/lava-flow-surface-features.htm), the [USGS fissure glossary](https://volcanoes.usgs.gov/vsc/glossary/fissure.html) and [USGS observations of Kīlauea fountains](https://www.usgs.gov/observatories/hvo/news/volcano-watch-when-have-lava-fountains-formed-kilauea-and-what-are-their). Rock joints follow [NPS basalt cooling examples](https://www.nps.gov/subjects/volcanoes/columnar-jointing.htm). The geometry, incandescent shader and particles are original models.
- The range generator takes design cues from Cordonnier et al., [Large Scale Terrain Generation from Tectonic Uplift and Fluvial Erosion](https://doi.org/10.1111/cgf.12820) and [NPS glacial landforms](https://www.nps.gov/subjects/geology/glacial-landforms.htm). It uses an analytic approximation for real-time evaluation. Ground lighting follows the rough-surface treatment in [Filament](https://google.github.io/filament/Filament.html).
- The new wind and wave models draw on [Holland's radial wind profile](https://journals.ametsoc.org/abstract/journals/mwre/108/8/1520-0493_1980_108_1212_aamotw_2_0_co_2.xml), [NOAA cyclone structure](https://www.noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-structure), [storm motion](https://www.aoml.noaa.gov/hrd/tcfaq/D6.html) and [wind fetch](https://oceanservice.noaa.gov/education/tutorial_currents/03coastal1.html).
- Giant-planet patterns and wind scales reference NASA observations of [Jupiter](https://science.nasa.gov/asset/hubble/winds-in-jupiters-great-red-spot/), [Saturn](https://science.nasa.gov/science-research/planetary-science/29apr_saturnhurricane/), [Uranus and Neptune](https://science.nasa.gov/missions/hubble/hubble-reveals-dynamic-atmospheres-of-uranus-neptune/). The tracks and centres are tied to the illustrated planets in the game.
- Plant silhouettes reference [Kew's strangler fig](https://www.kew.org/plants/strangler-fig), [UF/IFAS heliconias](https://ask.ifas.ufl.edu/publication/FP249), [Penn State coneflowers](https://extension.psu.edu/rain-garden-plants-purple-coneflower), [Rocky Mountain alpine plants](https://www.nps.gov/romo/learn/nature/alpine_tundra_ecosystem.htm) and [Death Valley wildflowers](https://www.nps.gov/deva/learn/nature/wildflowers.htm). Plant geometry is generated in the renderer.

- The wetland field sites draw on [USGS low-gradient floodplain research](https://www.usgs.gov/publications/hydroecological-factors-governing-surface-water-flow-low-gradient-floodplain), the National Park Service's [freshwater slough](https://www.nps.gov/ever/learn/nature/freshwaterslough.htm) and [cypress habitats](https://www.nps.gov/ever/learn/nature/cypress.htm) and the University of Florida's guides to [water lilies](https://plant-directory.ifas.ufl.edu/plant-directory/nymphaea-odorata/) and [pickerelweed](https://plant-directory.ifas.ufl.edu/plant-directory/pontederia-cordata/). These original procedural habitats resemble South Florida in character. They are fictional parts of Pelara.

## Surface, ocean and sky updates

- [Rocks Ground 06](https://polyhaven.com/a/rocks_ground_06) by Rob Tuytel, Poly Haven, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The 4096 × 4096 diffuse map is stored in strata.webp. The tilt-corrected tangent normal XY and roughness channels share stratanormal.webp.
- [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) by Ernie Wright, NASA/Goddard Space Flight Center Scientific Visualization Studio, using ESA/Gaia/DPAC data. The Galactic midplane atlas in galactic16.webp is a tone-mapped pair of overlapping longitude tiles cropped from the 16K Galactic EXR. The remaining field uses the 8K survey.
- The two new synthetic datasets are a toroidal hydraulic erosion field and a 4096 × 4096 capillary slope and foam texture. Rebuild scripts live under test/ in the source archive. Rebuilding uses Sharp and, for sea detail, NumPy and SciPy.
- The scan blending draws on [Deliot and Heitz](https://eheitzresearch.wordpress.com/738-2/) and [practical stochastic tiling](https://jcgt.org/published/0008/04/02/). Astra uses randomized triangle patches with approximate contrast compensation. The shader uses neither histogram transforms nor precomputed lookup tables.
- Other technical references include [triplanar terrain texturing](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-1-generating-complex-procedural-terrains-using-gpu), [Filament’s material model](https://google.github.io/filament/main/filament.html), [directional wave synthesis](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models) and [whitecaps from wave compression](https://liris.cnrs.fr/Documents/Liris-5812.pdf).

## Astronomical catalogs

- **Stars** · `hyg.gz` adapts [HYG v4.1](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT) by David Nash, The Astronomy Nexus. Astra selects stars with usable distances, retains selected fields, transforms the Cartesian coordinates and sorts by apparent magnitude. The original and the adapted table are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Galaxies** · `galaxies.gz` adapts [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga. Astra selects galaxy records and fields, simplifies names and converts sky coordinates to degrees. The original and the adapted table are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Exoplanets** · `exoplanets.gz` contains selected fields for systems with reported distances in the [NASA Exoplanet Archive, Planetary Systems Composite Parameters](https://doi.org/10.26133/NEA13). The California Institute of Technology operates the [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html) under contract with NASA through the Exoplanet Exploration Program. See [Christiansen et al. (2025)](https://doi.org/10.3847/PSJ/ade3c2).
- **Quasars** · `quasars.gz` contains a sample of names, positions and redshifts from Eric Flesch’s [Million Quasars catalog v8](https://quasars.org/milliquas.htm), [The Open Journal of Astrophysics 6, 49 (2023)](https://doi.org/10.21105/astro.2308.01505). Selection favors high-redshift and named objects among type Q records. B2 1225+31 appears as TON 618 and J031343.84-180636.4 as J0313−1806.

## Solar System and sky maps

- **Milky Way** · Ernie Wright, [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/), NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2 credit goes to ESA/Gaia/DPAC. Astra tone-maps the Galactic-coordinate background `milkyway_2020_8k_gal.exr` and encodes it as `stars_milky_way.webp`. This version omits the bright Hipparcos and Tycho foreground. Astra draws HYG stars separately and adds simulated sky detail. See [NASA’s media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
- **Sun, planets and Moon** · [Solar System Scope](https://www.solarsystemscope.com/textures/) by INOVE supplies the solar and planetary maps, lunar surface, Earth day and night imagery, Venusian atmosphere and Saturn ring opacity under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Astra resizes or converts several maps to WebP. The Uranus and Neptune composites add simulated atmospheric detail and adjust color on 2K source imagery, informed by [Irwin and colleagues’ ice giant color research](https://www.ox.ac.uk/news/2024-01-05-new-images-reveal-what-neptune-and-uranus-really-look-0).
- **Earth relief** · `topo.jpg` is [elev_bump_4k.jpg](https://github.com/turban/webgl-earth/blob/master/images/elev_bump_4k.jpg) from Bjørn Sandvik’s WebGL Earth. His [mapping notes](https://blog.mastermaps.com/2013/09/creating-webgl-earth-with-threejs.html) credit Tom Patterson’s [Natural Earth III](https://www.shadedrelief.com/natural3/), whose source maps are [public domain](https://www.shadedrelief.com/natural3/pages/use.html).

## Forest materials

- **Bark and ground** · Rob Tuytel created [Bark Brown 01](https://polyhaven.com/a/bark_brown_01) and [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) for Poly Haven. Astra converts the 4K diffuse and OpenGL normal maps to `bark.webp`, `barknormal.webp`, `forestfloor.webp` and `forestnormal.webp`. [Poly Haven](https://polyhaven.com/license) publishes these assets under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- **Foliage** · `ash.webp`, `oak.webp` and `pine.webp` adapt the [leaf textures](https://github.com/dgreenheck/ez-tree/tree/dcf309bd86bd521083d9c70f01f2de45fdc7c457/src/app/public/textures/leaves) from Daniel Greenheck’s [EZ Tree](https://github.com/dgreenheck/ez-tree). The project’s [MIT license](https://github.com/dgreenheck/ez-tree/blob/dcf309bd86bd521083d9c70f01f2de45fdc7c457/LICENSE) appears below.

## Scientific and rendering references

- **Orbits and physical properties** · Planetary positions use Table 1 of NASA/JPL Solar System Dynamics’ [Approximate Positions of the Planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html), covering 1800–2050. Physical references include JPL’s [planetary parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html) and [satellite parameters](https://ssd.jpl.nasa.gov/sats/phys_par/). Astronomy Engine supplies the Moon’s geocentric position and rotation axis. Other moons use simplified orbits.
- **Cosmology** · The quasar distance model uses a flat universe with H₀ = 67.4 km/s/Mpc and Ωₘ = 0.315 from [Planck 2018 results VI](https://doi.org/10.1051/0004-6361/201833910). The integration neglects radiation and peculiar velocities.
- **Black holes** · The lensing and accretion visuals draw on [Eric Bruneton’s Schwarzschild model](https://ebruneton.github.io/black_hole_shader/black_hole/model.glsl.html) and the Event Horizon Telescope Collaboration’s [M87* and Sagittarius A* comparison](https://www.eso.org/public/images/eso2208-eht-mwe/). Astra simulates the disks, jets and light paths. The telescope images serve as visual references.
- **Water and terrain** · References include [Barnes et al. on basin filling and spillways](https://esurf.copernicus.org/articles/9/105/2021/), the [USGS Ground Water Atlas](https://pubs.usgs.gov/ha/ha730/ch_f/F-text2.html) and Mark Finch’s [GPU Gems chapter on water simulation](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models).
- **Volcanism** · Generated volcanic terrain draws on USGS descriptions of [stratovolcanoes](https://volcanoes.usgs.gov/vsc/glossary/stratovolcano.html) and [lava cooling](https://www.usgs.gov/observatories/hvo/news/volcano-watch-how-do-lava-flows-cool-and-how-long-does-it-take), and [NASA Juno observations of lava lakes on Io](https://www.nasa.gov/missions/juno/nasas-juno-gets-a-close-up-look-at-lava-lakes-on-jupiters-moon-io/).

## Software and typography

- [Three.js](https://threejs.org/) © 2010–2026 three.js authors. See `node_modules/three/LICENSE` for the MIT license.
- [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) © 2018 The Manrope Project Authors. See `OFL.txt` for the SIL Open Font License 1.1.
- [Astronomy Engine](https://github.com/cosinekitty/astronomy) by Don Cross. The MIT notice from `src/astronomy.js` follows the EZ Tree license.

### EZ Tree

```text
MIT License

Copyright (c) 2024 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Astronomy Engine

```text
MIT License

Copyright (c) 2019-2023 Don Cross <cosinekitty@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Precomputed Atmospheric Scattering

The air elevation's scattering tables (`src/airtables.js`) adapt the table mapping, the layered absorber profile and the sun-disc terminator from Eric Bruneton's [Precomputed Atmospheric Scattering](https://github.com/ebruneton/precomputed_atmospheric_scattering). The multiple-scattering table is written from Sébastien Hillaire's paper [A Scalable and Production Ready Sky and Atmosphere Rendering Technique](https://sebh.github.io/publications/egsr2020.pdf) (EGSR 2020); no code is taken from it.

```text
Copyright (c) 2017 Eric Bruneton
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
this list of conditions and the following disclaimer in the documentation
and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors
may be used to endorse or promote products derived from this software without
specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Ground cover

Used when the `cover` elevation is on.

- **Layer scans** · [Rock Face 03](https://polyhaven.com/a/rock_face_03) by Dario Barresi and Rico Cilliers, [Rocks Ground 06](https://polyhaven.com/a/rocks_ground_06), [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) and [Snow 02](https://polyhaven.com/a/snow_02) by Rob Tuytel, [Sparse Grass](https://polyhaven.com/a/sparse_grass) by Amal Kumar and [Coast Sand 04](https://polyhaven.com/a/coast_sand_04) by Rob Tuytel and Dario Barresi, all from Poly Haven under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). `test/bake-cover.mjs` packs the 2K diffuse, OpenGL normal, roughness and displacement maps of each into `cover_<layer>.webp` (colour, height in alpha) and `cover_<layer>_n.webp` (normal XY, roughness), 2048 × 2048 each.
- **A kind's own ground** · The layers of an ice, a dry and an airless world (`cover.js`'s `COVER_KINDS`, 2026-12-16), each packed from its 2K colour, OpenGL normal, roughness and displacement maps by `scripts/astra-cover-pack.mjs` into `public/astra/cover/<name>.webp` (colour, height in alpha) and `<name>_n.webp` (normal XY, roughness), 2048 × 2048 each, all [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): `ice_bare` from [Ice 003](https://ambientcg.com/view?id=Ice003) by ambientCG (Lennart Demes); `ice_firn` from [Snow Floor](https://polyhaven.com/a/snow_floor) by eye-candy.xyz and `ice_rubble` from [Snow 03](https://polyhaven.com/a/snow_03) by Rob Tuytel, Poly Haven; `dry_mud` from [Mud Cracked Dry 03](https://polyhaven.com/a/mud_cracked_dry_03) by Dario Barresi and Dimitrios Savva, `dry_pavement` from [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) and `bare_regolith` from [Rock Ground](https://polyhaven.com/a/rock_ground) by Rob Tuytel, Poly Haven. Each scan is published to 8K; the array they are read into is 2,048 px a layer (the left entry on compressed tiers).
- **Rule table** · The per-pixel choice of layer in `src/cover.js` adapts the biome splat rules (altitude rules, gradient rules and an edge softened over several jittered samples) of [SuperTerrain+](https://github.com/stephen-hqxu/superterrainplus) by Stephen Haoqian Xu, under the MIT license below. The fields, thresholds, noise and height join are Astra's own.

```text
MIT License

Copyright (c) 2019-2023 Stephen Haoqian Xu

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Atmospheres, water and dynamic terrain

These references informed the approximations in this release. No figures or simulation data from these papers are bundled in the viewer.

- Planetary atmospheres use a pressure column, a radiative transport estimate and a temperature-dependent cloud palette. See [Koll on heat redistribution](https://arxiv.org/abs/1907.13145), [Yang, Cowan and Abbot on synchronous convection](https://arxiv.org/abs/1307.0515), [Sudarsky et al. on giant-planet spectra](https://arxiv.org/abs/astro-ph/9910504), [NASA on haze at Uranus and Neptune](https://science.nasa.gov/solar-system/why-uranus-and-neptune-are-different-colors/) and [NASA on Martian twilight](https://science.nasa.gov/solar-system/planets/mars/what-does-a-sunrise-sunset-look-like-on-mars/).
- The sky integrates light through spherical exponential columns. The wet-surface model and shadow sampling follow ideas in [Hillaire on atmospheric scattering](https://onlinelibrary.wiley.com/doi/10.1111/cgf.14050), [Jensen et al. on wet materials](https://graphics.ucsd.edu/~henrik/papers/egwr99/rendering_wet_materials_egwr99.pdf), [Lagarde on wet surfaces](https://seblagarde.wordpress.com/2013/03/19/water-drop-3a-physically-based-wet-surfaces/) and [Filament’s lighting reference](https://google.github.io/filament/main/filament.html).
- The renderer uses [parallel compilation](https://developer.mozilla.org/en-US/docs/Web/API/KHR_parallel_shader_compile), directional filtering informed by [NVIDIA’s FXAA white paper](https://developer.download.nvidia.com/assets/gamedev/files/sdk/11/FXAA_WhitePaper.pdf) and terrain blending informed by [geometry clipmaps](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry). The two-stage render paths and edge filter are custom implementations.
- Wave motion, foam and droplets draw on [GPU Gems water simulation](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models), [whitecap rendering research](https://liris.cnrs.fr/Documents/Liris-5812.pdf) and [NVIDIA’s rain simulation notes](https://developer.download.nvidia.com/SDK/10/direct3d/Source/rain/doc/RainSDKWhitePaper.pdf).
- Weather profiles use [NOAA on tropical cyclones](https://www.noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-structure), [NOAA on hurricane formation](https://oceanservice.noaa.gov/facts/how-hurricanes-form.html), the [Met Office on weather fronts](https://weather.metoffice.gov.uk/learn-about/weather/atmosphere/weather-fronts) and National Weather Service references on [dust](https://www.weather.gov/safety/wind-dust-storm) and [snow squalls](https://www.weather.gov/safety/winter-snow-squall).
- Ice flow and sediment use [NPS on glacier motion](https://www.nps.gov/articles/howglaciersmove.htm), [NPS on glacier features](https://www.nps.gov/mora/learn/nature/glacier-features.htm), [glacial flour](https://www.nps.gov/articles/glacialtillandglacialflour.htm), [USGS on meanders](https://www.usgs.gov/educational-resources/find-feature-meander) and [NASA on Stonebreen](https://science.nasa.gov/earth/earth-observatory/stonebreens-beating-heart/).
- Eruption geometry and hillslope movement draw on USGS examples of [lava channels](https://www.usgs.gov/media/images/december-1-2022-branching-lava-channels-mauna-loa), [pyroclastic flows](https://pubs.usgs.gov/gip/msh/pyroclastic.html), [rainfall-induced landslides](https://www.usgs.gov/programs/landslide-hazards/science/overview-rainfall-induced-landslides) and [debris segregation](https://www.usgs.gov/publications/grain-size-segregation-and-levee-formation-geophysical-mass-flows).


## Elevations

Optional lifts above the baseline picture, off unless asked for with `?elevate=`. Each is Astra's own code unless a source is named here.

- Plates: mountain belts, island arcs and rifts are placed by an additively weighted Voronoi diagram on the sphere, whose cell edges are small circles. The curved-arc geometry follows [Frank on the curvature of island arcs](https://doi.org/10.1038/220363a0); belt widths follow the textbook sizes of the Andes, Tibet and the East African Rift. No code or constants were taken from another project.
- The comparison picture `docs/elevate/plates-3up.jpg` includes NASA photograph [ISS072-E-572361](https://images.nasa.gov/details/iss072e572361) of the Andes, taken from the International Space Station on 28 January 2025. NASA imagery is in the public domain.

### Temporal reprojection (Playdead)

The clouds elevation's history clip (`src/cloudpass.js`, `clipRange`) adapts the fast form of `clip_aabb` from Playdead's [temporal](https://github.com/playdeadgames/temporal) (`Assets/Shaders/TemporalReprojection.shader`, by Lasse Jon Fuglsang Pedersen), the ancestor that OpenSpace's `modules/molecule/shaders/temporal_aa_fs.glsl` names. The four-octave cloud scattering and the cloud profiles are written from published descriptions; no other code is taken.

```text
Copyright (c) 2015 Playdead

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
