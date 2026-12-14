# The real bodies’ measured maps

The owner’s rule, 2026-12-14: “Make the universe use NASA maps and stuff to make it look amazing and incredibly high res”. Earth on the universe map and the Wanderer’s scan now come from measured, public-domain data. [`scripts/real-maps.mjs`](../../scripts/real-maps.mjs) fetches the sources, checks each against its size and SHA-256, and bakes the files below into `public/textures/universe/`. Nothing is enlarged: every file is at or below its source’s own size. [The inventory](../research/2026-12-14-real-bodies-inventory.md) lists every real body and sky the Universe draws, and the best public source for each.

## Sources

| Source | Pixels | Bytes | Who made it, and its terms |
| --- | ---: | ---: | --- |
| [Blue Marble Next Generation, July 2004, with topography and bathymetry](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/) | 21,600 × 10,800 | 27,201,049 | Reto Stöckli, NASA Earth Observatory. NASA imagery, public domain |
| [Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/night-lights-2016-map-144898/) at 3 km | 13,500 × 6,750 | 8,106,233 | NASA Earth Observatory, Joshua Stevens, from Suomi NPP VIIRS data by Miguel Román, NASA GSFC. Public domain |
| [ETOPO 2022](https://www.ncei.noaa.gov/products/etopo-global-relief-model), 60 arc-second surface elevation | 21,600 × 10,800, 32-bit metres | 465,969,062 | NOAA National Centers for Environmental Information, doi:10.25921/fd45-gt74. A United States government work, public domain |
| [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), LROC WAC colour mosaic | 16,384 × 8,192 | 187,004,094 | Ernie Wright, NASA’s Scientific Visualization Studio, from Lunar Reconnaissance Orbiter data. Public domain |

The Earth Observatory’s old host, `eoimages.gsfc.nasa.gov`, reset every connection on 2026-12-14; the same files are served from `assets.science.nasa.gov`, which the script uses.

```text
d225f1f35a6448a4d1d8f6de6e48f3433e470085b70a35800e64f384f269a7b0  world.topo.bathy.200407.3x21600x10800.jpg
230aac448ae68c358be433dd518888cccb3a85ccf66f7b44326441c324ad6725  BlackMarble_2016_3km.jpg
9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e  ETOPO_2022_v1_60s_N90W180_surface.tif
  lroc_color_poles_16k.tif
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
| `earth-rough-4k.webp` | 4,096 × 2,048 | 182,742 | smooth sea, rough land |
| `earth-rough.webp` | 1,024 × 512 | 28,116 | smooth sea, rough land |
| `scan-moon.webp` | 4,096 × 2,048 | 1,086,686 | the Moon’s brightness, for the Wanderer’s scan |

- **The night side** is the Black Marble with its own dark ground taken off (5, 5, 15 of 255 over open sea, about 20, 21, 42 over dark land), so only the lights glow: each channel × 1.35, less 27, 30 and 60.
- **The normals** are worked from ETOPO’s heights brought down to the file’s size: the slope across the true ground distance of a texel at its latitude, the sea level with its surface, and made 14 times steeper than life (at 5 km a texel the Himalaya’s real slope is a few degrees). Red is east, green north, three’s convention. They replace the 4,096 bump map from Natural Earth III.
- **The roughness** is 0.37 where ETOPO’s surface is under 0 m and 0.92 elsewhere, made at 21,600 and brought down. Known wrong: land under sea level reads as sea (the shore north of the Caspian, the Dead Sea’s valley), and lakes above it read as land.
- **The clouds** are still INOVE’s (CC BY 4.0, [Astra imagery in the Universe](astra-resolution.md)). NASA’s 2002 cloud layer is the measured one to take next.

`--16k` also bakes `earth-16k.ktx2` (16,384 × 8,192, past what a WebP holds, UASTC through `scripts/ktx2.mjs`) and lists it in `real16.json`. `planetMaps.js` wears it near at Ultra only where it is listed and the chip’s textures go that wide. The list is empty on `main`: the file is not committed, and that path has never been drawn on a graphics chip.

## Which file each level wears

Far is what the globe wears from the start; near is what [`planetMaps.js`](../../src/components/universe/planetMaps.js)’s `nearSet` puts on within twelve radii, and takes off past fifteen. Its limits are those of [the resolution table](astra-resolution.md#detail-and-residency).

| Device and setting | Day, far → near | Night, far → near | Relief, near | Seas, far → near |
| --- | --- | --- | --- | --- |
| Ultra, textures to 8,192, 8 GB | 4,096 → 8,192 | 4,096 → 8,192 | 8,192 normals | 1,024 → 4,096 |
| High, textures to 8,192, 8 GB | 2,048 → 8,192 | 2,048 → 8,192 | 8,192 normals | 1,024 → 4,096 |
| High or Ultra desktop stopped at 4,096 (Ultra holds the 4,096 pair from the start) | 2,048 → 4,096 | 2,048 → 4,096 | 4,096 normals | 1,024 → 4,096 |
| Mid | 1,024 → 2,048 | 1,024 → 2,048 | flat | 1,024 |
| Low, phones | 1,024 | 1,024 | flat | 1,024 |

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
```
