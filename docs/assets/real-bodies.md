# The real bodies’ measured maps

The owner’s rule, 2026-12-14: “Make the universe use NASA maps and stuff to make it look amazing and incredibly high res”. Earth on the universe map and three of the deep worlds’ scans now come from measured, public-domain data. [`scripts/real-maps.mjs`](../../scripts/real-maps.mjs) fetches the sources, checks each against its size and SHA-256, and bakes the files below into `public/textures/universe/`. Nothing is enlarged: every file is at or below its source’s own size. [The inventory](../research/2026-12-14-real-bodies-inventory.md) lists every real body and sky the Universe draws, and the best public source for each.

## Sources

| Source | Pixels | Bytes | Who made it, and its terms |
| --- | ---: | ---: | --- |
| [Blue Marble Next Generation, July 2004, with topography and bathymetry](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/) | 21,600 × 10,800 | 27,201,049 | Reto Stöckli, NASA Earth Observatory. NASA imagery, public domain |
| [Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/night-lights-2016-map-144898/) at 3 km | 13,500 × 6,750 | 8,106,233 | NASA Earth Observatory, Joshua Stevens, from Suomi NPP VIIRS data by Miguel Román, NASA GSFC. Public domain |
| [ETOPO 2022](https://www.ncei.noaa.gov/products/etopo-global-relief-model), 60 arc-second surface elevation | 21,600 × 10,800, 32-bit metres | 465,969,062 | NOAA National Centers for Environmental Information, doi:10.25921/fd45-gt74. A United States government work, public domain |
| [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), LROC WAC colour mosaic | 16,384 × 8,192 | 187,004,094 | Ernie Wright, NASA’s Scientific Visualization Studio, from Lunar Reconnaissance Orbiter data. The studio’s page: “All of our content is in the public domain (unless otherwise noted)” |
| [Mars Viking MDIM 2.1 colourised global mosaic](https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m), the 1 km copy | 21,339 × 10,670 | 36,708,552 | USGS Astrogeology Science Center. Its page: access constraints “Public domain”, use constraints “None” |
| [Mercury MESSENGER MDIS MD3 colour global mosaic, 665 m](https://astrogeology.usgs.gov/search/map/mercury_messenger_mdis_basemap_md3_color_global_mosaic_665m) | 23,040 × 11,520 | 796,539,539 | USGS Astrogeology, NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington. Its page: access constraints “None”, use constraints “Please cite authors” |

The Earth Observatory’s old host, `eoimages.gsfc.nasa.gov`, reset every connection on 2026-12-14; the same files are served from `assets.science.nasa.gov`, which the script uses.

```text
d225f1f35a6448a4d1d8f6de6e48f3433e470085b70a35800e64f384f269a7b0  world.topo.bathy.200407.3x21600x10800.jpg
230aac448ae68c358be433dd518888cccb3a85ccf66f7b44326441c324ad6725  BlackMarble_2016_3km.jpg
9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e  ETOPO_2022_v1_60s_N90W180_surface.tif
  lroc_color_poles_16k.tif
fdfcd335559c3dc67052b7e8a9565d850e336ac0d1f3ea7f5eb7826ffb44ecb2  mars_viking_mdim21_clrmosaic_1km.jpg
1f7af8fe53a02e46d9dca74b68b4eead8a451bf2578845a5a303a695bfd1c666  Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif
```

## What is baked

Sharp 0.35.5, Lanczos3, WebP at effort 6. Colour maps are read as sRGB, the normals, the roughness and the scan as linear data; the loader makes the mipmaps.

| File under `public/textures/universe/` | Pixels | Bytes | What it is |
| --- | ---: | ---: | --- |
| `earth-8k.webp` | 8,192 × 4,096 | 3,602,868 | the day side, quality 90 |
| `earth-hq.webp` | 4,096 × 2,048 | 685,866 | the day side, quality 84 |
| `earth.webp` | 2,048 × 1,024 | 182,562 | the day side |
| `earth-sm.webp` | 1,024 × 512 | 59,830 | the day side |
| `earth-night-8k.webp` | 8,192 × 4,096 | 1,311,766 | the cities’ lights |
| `earth-night-hq.webp` | 4,096 × 2,048 | 258,338 | the cities’ lights |
| `earth-night.webp` | 2,048 × 1,024 | 65,380 | the cities’ lights |
| `earth-night-sm.webp` | 1,024 × 512 | 18,524 | the cities’ lights |
| `earth-normal-8k.webp` | 8,192 × 4,096 | 3,058,994 | the land’s slopes, quality 92 |
| `earth-normal-4k.webp` | 4,096 × 2,048 | 655,838 | the land’s slopes |
| `earth-normal.webp` | 2,048 × 1,024 | 143,314 | the land’s slopes |
| `earth-normal-sm.webp` | 1,024 × 512 | 29,588 | the land’s slopes |
| `earth-rough-4k.webp` | 4,096 × 2,048 | 182,742 | smooth sea, rough land |
| `earth-rough.webp` | 1,024 × 512 | 28,116 | smooth sea, rough land |
| `scan-moon.webp` | 4,096 × 2,048 | 1,086,686 | the Moon’s brightness, for the Wanderer’s scan |
| `scan-mars.webp` | 8,192 × 4,096 | 6,681,048 | Mars’s brightness, for Ember’s first world |
| `scan-mercury.webp` | 4,096 × 2,048 | 2,675,262 | Mercury’s brightness, for Halcyon’s first world, and Ember’s where 8,192 does not fit |

- **The night side** is the Black Marble with its own dark ground taken off (5, 5, 15 of 255 over open sea, about 20, 21, 42 over dark land), so only the lights glow: each channel × 1.35, less 27, 30 and 60.
- **The normals** are worked from ETOPO’s heights brought down to the file’s size: the slope across the true ground distance of a texel at its latitude, the sea level with its surface, and made 14 times steeper than life (at 5 km a texel the Himalaya’s real slope is a few degrees). Red is east, green north, three’s convention. They replace the 4,096 bump map from Natural Earth III.
- **The roughness** is 0.37 where ETOPO’s surface is under 0 m and 0.92 elsewhere, made at 21,600 and brought down. Known wrong: land under sea level reads as sea (the shore north of the Caspian, the Dead Sea’s valley), and lakes above it read as land.
- **The scans** (`deepScans.js`’s `scanFile`) are one channel: a deep world’s own paint is modulated by a real body’s brightness, so only whose data it is changes. Mercury’s is the MD3 mosaic’s brightness, which is the ground’s reflectance with little relief shading; the 166 m monochrome basemap (4.2 GB) has the relief.
- **The clouds** are still INOVE’s (CC BY 4.0, [Astra imagery in the Universe](astra-resolution.md)). NASA’s 2002 cloud layer answered on 2026-12-14 only at 2,048 × 1,024, under the 4,096 the globe wears, so it was not taken.

`--16k` also bakes `earth-16k.ktx2` (16,384 × 8,192, past what a WebP holds, UASTC through `scripts/ktx2.mjs`) and lists it in `real16.json`. Baked here on 2026-12-14 it was 82,616,412 bytes in 12 minutes 31 seconds on four cores, SHA-256 `4805eee9049c224cb65ada878b8272a01cd4c00aec190167993bb11b99b1f9bd`. `planetMaps.js` wears it near at Ultra only where it is listed and the chip’s textures go that wide. The list is empty on `main`: the file is not committed, and that path has never been drawn on a graphics chip.

## Which file each level wears

Far is what the globe wears from the start; near is what [`planetMaps.js`](../../src/components/universe/planetMaps.js)’s `nearSet` puts on within twelve radii, and takes off past fifteen. Its limits are those of [the resolution table](astra-resolution.md#detail-and-residency).

| Device and setting | Day, far → near | Night, far → near | Relief, far → near | Seas, far → near |
| --- | --- | --- | --- | --- |
| Ultra, textures to 8,192, 8 GB | 4,096 → 8,192 | 4,096 → 8,192 | 2,048 → 8,192 | 1,024 → 4,096 |
| High, textures to 8,192, 8 GB | 2,048 → 8,192 | 2,048 → 8,192 | 2,048 → 8,192 | 1,024 → 4,096 |
| High or Ultra desktop stopped at 4,096 (Ultra holds the 4,096 pair from the start) | 2,048 → 4,096 | 2,048 → 4,096 | 2,048 → 4,096 | 1,024 → 4,096 |
| Mid | 1,024 → 2,048 | 1,024 → 2,048 | 1,024 → 2,048 | 1,024 |
| Low, phones | 1,024 | 1,024 | 1,024 | 1,024 |

Every level wears all four measured layers (the owner, 2026-12-14: “Give low everything too just make it work”); a weaker device gets smaller files, never a missing layer. The deep worlds’ scans are every level’s too: a capable High or Ultra desktop reads the scan’s own size (4,096, Mars 8,192), any other device a smaller level of the same scan, 2,048 at Mid and 1,024 at Low or where textures stop under 2,048. Only a visitor who asked to save data reads none.

## The scans’ smaller levels

`node scripts/real-maps.mjs bake <folder> scans` cuts them into `public/textures/universe/scans/`, one channel, WebP quality 84, 1,932,906 bytes in all. The Moon, Mars and Mercury are cut from their sources above; Jupiter, Saturn, Neptune, Uranus and Venus’s clouds from Astra’s files (INOVE’s, CC BY 4.0, [Astra imagery in the Universe](astra-resolution.md)), brought down, never up.

| File under `public/textures/universe/` | Pixels | Bytes |
| --- | ---: | ---: |
| `scans/jupiter-md.webp` | 2,048 × 1,024 | 103,210 |
| `scans/jupiter-sm.webp` | 1,024 × 512 | 35,672 |
| `scans/mars-md.webp` | 2,048 × 1,024 | 392,784 |
| `scans/mars-sm.webp` | 1,024 × 512 | 101,140 |
| `scans/mercury-md.webp` | 2,048 × 1,024 | 630,108 |
| `scans/mercury-sm.webp` | 1,024 × 512 | 160,058 |
| `scans/moon-md.webp` | 2,048 × 1,024 | 262,948 |
| `scans/moon-sm.webp` | 1,024 × 512 | 69,626 |
| `scans/neptune-md.webp` | 2,048 × 1,024 | 51,052 |
| `scans/neptune-sm.webp` | 1,024 × 512 | 15,224 |
| `scans/saturn-md.webp` | 2,048 × 1,024 | 27,670 |
| `scans/saturn-sm.webp` | 1,024 × 512 | 8,400 |
| `scans/uranus-md.webp` | 2,048 × 1,024 | 22,038 |
| `scans/uranus-sm.webp` | 1,024 × 512 | 6,124 |
| `scans/venus_atmosphere-md.webp` | 2,048 × 1,024 | 34,186 |
| `scans/venus_atmosphere-sm.webp` | 1,024 × 512 | 12,666 |


## In a browser

Headless Chromium 1243 on software WebGL (textures to 8,192, 16 GB), 1280 × 720, the `travel-day` pose (`poses.js`), 2026-12-14. Each level fetched only its own files, and no page raised an error. High and Low were taken again once the relief’s 2,048 and 1,024 copies were added: each also loads `earth-normal` (143,314) or `earth-normal-sm` (29,588) from the start; Ultra and Mid were not retaken. [The pictures, before and after](../superpowers/evidence/real-bodies/README.md). Bytes are what the response carried.

| Level | From the start | Put on near | Largest textures the chip was sent for Earth |
| --- | --- | --- | --- |
| Ultra | `earth-hq` 685,866, `earth-night-hq` 258,338, `earth-clouds-hq` 544,924, `earth-rough` 28,116 | `earth-8k` 3,602,868, `earth-night-8k` 1,311,766, `earth-normal-8k` 3,058,994, `earth-clouds-4k` 3,134,130, `earth-rough-4k` 182,742 | three at 8,192 × 4,096, two at 4,096 × 2,048 |
| High | `earth` 182,562, `earth-night` 65,380, `earth-clouds` 140,598, `earth-rough` 28,116 | the same five, 11,290,500 bytes | the same |
| Mid | `earth-sm` 59,830, `earth-night-sm` 18,524, `earth-clouds-sm` 37,772, `earth-rough` 28,116 | `earth` 182,562, `earth-night` 65,380, `earth-clouds` 140,598 | none over 2,048 |
| Low | the same four as Mid, 144,242 bytes | nothing | none over 1,024 |

Before, on `main` at High: `earth.jpg` 4,565,076, `earth_nightmap.webp` 885,302, `topo.jpg` 413,118 and `earth-clouds-4k` 3,134,130 near, 8,997,626 bytes, two textures at 8,192 × 4,096. Seen side by side at the same pose, the Blue Marble’s seas and forests are darker than Solar System Scope’s painted blue and green: it is the ground’s measured colour with the air taken out, and nothing here brightens it. The 16,384 file was not drawn: software WebGL stops at 8,192.

## What is left

Most wanted first:

1. `earth-16k.ktx2` is wired (`real16.json`) but not committed and never drawn on a graphics chip: bake it with `--16k` on the owner’s machine, look at Earth from orbit at `?quality=ultra`, then publish it with the site or on the bucket.
2. The day side is darker than the painted map it replaced. Lift it with the air over the day side, not by repainting the map.
3. The clouds are still INOVE’s: NASA’s layer answered only at 2,048 × 1,024.
4. The seas’ mask reads land under sea level as sea and misses lakes: a measured water mask (MODIS MOD44W) would mend it.
5. Jupiter’s, Saturn’s, Venus’s, Uranus’s and Neptune’s scans have no public-domain measured map at 4,096 ([the inventory](../research/2026-12-14-real-bodies-inventory.md)).
6. The sky wears 8K of NASA’s 64K Deep Star Maps.

## Verification

```sh
node scripts/real-maps.mjs fetch <folder>
node scripts/real-maps.mjs bake <folder>
grep -E '^[0-9a-f]{64}  public/' docs/assets/real-bodies.md | sha256sum --check
npx vitest run src/components/universe/planetMaps.test.js src/components/universe/nearMaps.test.js src/components/universe/planets.test.js src/components/universe/deepScans.test.js
```

```text
eda22e59d0013586fdf970376a13b62a200dc6829486841f0687968f456abe22  public/textures/universe/earth-8k.webp
d8f5d4311fd7536fe13bfe644de20979b00f179eb3977b473183695985fd5c3f  public/textures/universe/earth-hq.webp
db1fa03a054410e67423146de9d901c2465fe8abe4faca9f158c6d348a9c6eb2  public/textures/universe/earth.webp
268cff3d96ce9518e4c9f4361ac54311edfba1e74f70eaf4ded98934b0e5a1ef  public/textures/universe/earth-sm.webp
5f3752cda1dcf0ebf8c3a8166d1be6c570875bf98fb5aa8befd1122fff3bf755  public/textures/universe/earth-night-8k.webp
01747c56542159420f29152ea70151ec66457f6787b8f5bd50016aee29aaffca  public/textures/universe/earth-night-hq.webp
eb7fd42d92b2b9a8c3808871eaf9b0cc4385d7cd67906681f8e67eb5bc59c981  public/textures/universe/earth-night.webp
d59314e1d8bae4aa832d6332825c3c024cf08dd54a82ce03c0cf8bbdb6e3b73e  public/textures/universe/earth-night-sm.webp
2161bec3a6e1cf101d9bc772942d65bc4c2f374d3847b60e2c7d777a0c20ce58  public/textures/universe/earth-normal-8k.webp
2d3e265e6410f41df3aa4a114970a9bf3b4e55840dc5c3649b7b02f846f9d58c  public/textures/universe/earth-normal-4k.webp
0695e9c60ddb163768ef19ee62b9a0c8d549bb9bbf5f950804a5b10d6a6a4bd5  public/textures/universe/earth-rough-4k.webp
1ea599b056fc19adc688eefdd069250737c558b2f777b66a32bf59ed2297c616  public/textures/universe/earth-rough.webp
52477e098072525272b06bd55ead388d113d23b1b052b5e271144b3795244726  public/textures/universe/scan-moon.webp
6828c671c0b29d01bc592a6cd826d1ffbfa238df519cbdc545bc01be79ecc142  public/textures/universe/scan-mars.webp
2c536af5b6a4ca85bc324742c334ed9c97550dc7096a90697bc56f8f788de25b  public/textures/universe/scan-mercury.webp
32b5c225e1cf080168bda928a28398c040ec9a07fbce842479ca8754fc6397e9  public/textures/universe/earth-normal.webp
e89bbcb600dfbdca55ddfcf755fa6e546dc57bf7bf20f74fa61ea7bb030cba7f  public/textures/universe/earth-normal-sm.webp
b5285d74c2d119f8c77da1dcdd3fbc857346a436bcb2e9c0acdc9fc4dea2f151  public/textures/universe/scans/jupiter-md.webp
5c03b05956e16147624db680abafde039896b26e326f6303fa3dc98c63966d13  public/textures/universe/scans/jupiter-sm.webp
54290e44c9d061f5158d673244ef7bcabf9280b1fcef35600189cba1a32ad34b  public/textures/universe/scans/mars-md.webp
b655c9f91463f34799718ca9f1bf6133683e4c1e67cf0a3ad18abac754da41a8  public/textures/universe/scans/mars-sm.webp
cad59cdd138edb74506e1fc0b7be442803949a3d84abbe7d98ebc48b3f46a31c  public/textures/universe/scans/mercury-md.webp
183cbca966fd354503f01c97ca2a4a4f656b123b1ef16e69d79368658fee7d73  public/textures/universe/scans/mercury-sm.webp
5a3ed54744494cacb452837aa3965966290c078ebf715c88143b9aa0cf735ac9  public/textures/universe/scans/moon-md.webp
f1cb2e42567e6ba0900e6de8f16c443f85847d2159541099c2a35d88bab056dc  public/textures/universe/scans/moon-sm.webp
06bb77aa260ea157bc59a411b224d5c903b96977d01a89c1c42f451203470bf7  public/textures/universe/scans/neptune-md.webp
6329cd2accb6e93ff179b477c37e47e884f2b18358edb89cf2080b67e649a006  public/textures/universe/scans/neptune-sm.webp
38149e359ebf93e26a2dfaaf2a6decebe4f0b5f7be7622a06924983847fe361c  public/textures/universe/scans/saturn-md.webp
7e20e60e89f0c2ab44caaa7b898bd165c05678fab67e847df99ec87fd274da27  public/textures/universe/scans/saturn-sm.webp
2759c10f0f215e0cee243b87cf74745991064f88306af35cf462fa850e5c1315  public/textures/universe/scans/uranus-md.webp
643f974ac77da4f5cc81f4c21e8ac2d1e13e96bf243c88959963ba366b815f3b  public/textures/universe/scans/uranus-sm.webp
9d032df333b759f1311d0463755e4b4c874732ff5264e4d3d285961b8b0663d2  public/textures/universe/scans/venus_atmosphere-md.webp
17ac9b2118e96e790b921257e938453c88ecb898173618e7a013dfb7ee43fd4b  public/textures/universe/scans/venus_atmosphere-sm.webp
```
