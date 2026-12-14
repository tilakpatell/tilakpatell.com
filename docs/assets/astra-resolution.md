# Astra imagery in the Universe

The Universe shares the solar and planetary files in [Astra Explorer’s manifest](../../public/astra/explorer/manifest.json), pinned to Astra commit `a9405eea79a0c5eb35ab15815c33041b133496f2`. Pixel counts below describe the encoded files. The renderer chooses a texture for the current view independently of the display’s resolution.

## Sun and Earth

| File under `public/` | Pixels | Where it appears |
| --- | ---: | --- |
| `astra/explorer/assets/sun.webp` | 4096 × 2048 | The home sun. Its red channel modulates the moving photosphere. |
| `astra/explorer/assets/earth.jpg`, `earth_nightmap.webp`, `topo.jpg` | 8192 × 4096, 8192 × 4096, 4096 × 2048 | Astra Explorer’s own Earth. The Travel globe no longer reads them: its day, night, relief and seas are [measured maps](real-bodies.md) |
| `textures/universe/earth-clouds-4k.webp` | 4096 × 2048 | The drifting cloud layer and the shadows it casts |

[INOVE’s Solar System Scope](https://www.solarsystemscope.com/textures/) supplies the Sun, Earth day and night images, clouds, other planets, Moon and Saturn’s ring strip under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Astra converted several of these images to WebP and resized some maps. The site reuses the encoded Explorer files. Its shaders add granulation, faculae, sunspots, limb darkening and streamers. The named and generated stars use their own colours with those same effects.

The new cloud mask comes from the [8192 × 4096 Earth clouds JPEG](https://www.solarsystemscope.com/textures/download/8k_earth_clouds.jpg) by INOVE. The original SHA-256 is `c792eca228989d36ebb45d3ea6ff1198be5e21a25d70d2fbcb2124ffd14ba7f5`. Sharp 0.35.5 converted it to greyscale, reduced the width to 4096 using Lanczos3 and encoded WebP at quality 93, effort 6. Repeating the conversion with the settings below produced the same SHA-256 as the shipped file.

```js
const mask = await sharp('8k_earth_clouds.jpg')
  .greyscale()
  .resize({ width: 4096, kernel: 'lanczos3', withoutEnlargement: true })
  .webp({ quality: 93, effort: 6 })
  .toBuffer()
```

The relief is [Bjørn Sandvik’s WebGL Earth elevation map](https://github.com/turban/webgl-earth/blob/master/images/elev_bump_4k.jpg). His [mapping notes](https://blog.mastermaps.com/2013/09/creating-webgl-earth-with-threejs.html) credit Tom Patterson’s [Natural Earth III](https://www.shadedrelief.com/natural3/). The [source maps are public domain](https://www.shadedrelief.com/natural3/pages/use.html).

## Detail and residency

[planetMaps.js](../../src/components/universe/planetMaps.js) selects the day, night, cloud and relief maps. [nearMaps.js](../../src/components/universe/nearMaps.js) installs and releases them.

| Device and setting | Sun | Earth in orbit | Authored worlds in orbit |
| --- | --- | --- | --- |
| High or Ultra desktop with room for 8K | 4096 | 8192 day, night and normals, 4096 clouds and seas | 4096 KTX2 colours |
| High or Ultra desktop limited to 4K | 4096 | 4096 day, night, clouds and relief | 4096 KTX2 colours |
| Mid chosen manually on an otherwise High or Ultra desktop | 4096 | 4096 day, night, clouds and relief | 4096 KTX2 colours, one nearby world at a time |
| Automatic Mid, Low, phones, data saving or limited memory | Site sizes | Site sizes and flat relief | Site sizes |

- Widths are in pixels. The large maps require a texture limit of at least 4096, a desktop without data saving and more than 4 GB of memory when reported. The 8192 Earth pair also requires a texture limit of at least 8192 and either 8 GB of reported memory or an automatic Ultra rating when memory is unknown.
- The Sun loads at startup. A planet enters the near set within 12 radii and stays until 15 radii, subject to a two-world limit on High and Ultra. A jump can prefetch its destination into the second slot. Earth’s far normal map keeps its relief shader ready between visits. Failed requests fall back to local sizes or keep the current texture. Eviction restores the originals and releases the close-up maps.
- A 4096 × 2048 RGBA8 texture with a full mip chain costs about 43 MiB on the GPU. Two 8192 × 4096 images cost about 341 MiB before temporary decode buffers. Downloads are compressed and much smaller. GPU storage for the KTX2 colour maps depends on the device’s transcode target.
- All ten authored colour files below have 4096 × 2048 KTX2 headers. The site generates them with the [planet bakers](../../scripts/build-fandom-planets.mjs), [Invincible baker](../../scripts/build-invincible-planet.mjs) and [Cybertron baker](../../scripts/build-cybertron-planet.mjs). Their own coastlines, normals, roughness and painted clouds stay in use. The bakers trace some coastlines from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) and use Solar System Scope’s night lights on the two Earth variants.

## Other Astra sources

- [Deep-space scans](../../src/components/universe/deepScans.js) supply brightness detail to one nearby body at a time on eligible High and Ultra desktops. Under `public/astra/explorer/assets/`, Aurelia samples `jupiter.webp`, Glacia samples `neptune.webp` and `uranus.webp`, Ember’s worlds sample `mars.webp` and `venus_atmosphere.webp`, Halcyon’s sample `mercury.webp` and `saturn.webp`, and the Wanderer samples `moon.webp`. Mars is 8192 × 4096 with Mercury as its smaller fallback. The other files are 4096 × 2048. Astra created the Uranus and Neptune composites from 2K imagery with simulated atmosphere and colour adjustments. Their encoded dimensions exceed the source imagery’s resolution.
- The [sky credits](../../public/astra/sky/CREDITS.md) cover [Ernie Wright’s Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) for NASA/Goddard SVS, using ESA/Gaia/DPAC data. The survey uses `sky/milky-way-4k.webp` or `sky/milky-way-8k.webp` under `public/astra/` and a cropped 16K Galactic midplane in `galactic16.webp` at 8192 × 5504. The 8192 × 4 `sky/ring-bands.webp` strip uses four rows of INOVE’s 8192 × 500 `rings.png`.
- Generated planets use the 4096 × 2048 `weather.webp` field and the 4096 × 4096 `relief.webp` erosion field under `public/astra/`. These are procedural data. For close terrain, the 4096 × 4096 `strata.webp` and `stratanormal.webp` use Rob Tuytel’s [Rocks Ground 06](https://polyhaven.com/a/rocks_ground_06). His [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) supplies `forestfloor.webp` and `forestnormal.webp`. [Poly Haven](https://polyhaven.com/license) releases both under CC0. The `melt.webp` and `meltgrain.webp` pair packs channels from [Lava 001](https://ambientcg.com/view?id=Lava001) and [Lava 005](https://ambientcg.com/view?id=Lava005) by [ambientCG, CC0](https://docs.ambientcg.com/license/). Mid and tablets draw each of those six maps at 1024 × 1024 (`-md`) and Low at 512 × 512 (`-sm`): the master’s own mip, each texel the mean of the block above it, made by `node scripts/astra-ground-copies.mjs` and never enlarged. In flight the erosion field is the orbit view’s map for the level (`relief.webp`, `relief-sm.webp`, `relief-xs.webp`), shared with it. The two ground scans’ measured heights, `strataheight.webp` and `forestheight.webp` (4096 × 4096, with `-md` and `-sm` copies; lossless, one channel’s worth), are the displacement maps Poly Haven publishes for the same two assets, fetched at 4K and packed by `node scripts/astra-scan-heights.mjs`: the relief the flight’s ground draws per pixel. Their slopes agree 0.63 with the normal maps shipped here, so they are the same tiles, unmoved. See the [woodland credits](astra-woodland.md) and [Explorer notices](../../public/astra/explorer/credits.txt) for the other assets.

## Verification

Run from the repository root with Node 22 and the locked dependencies. The first check verifies the 75 Explorer files, including the deep-space sources. The second checks the Astra master images and woodland assets. The checksum list below covers the solar file, Astra’s Earth files, the clouds and all ten authored 4096 colour maps; the Travel globe’s own Earth files are checked on [their page](real-bodies.md).

```sh
node scripts/astra-explorer.mjs --verify
node scripts/astra-assets.mjs
grep -E '^[0-9a-f]{64}  public/' docs/assets/astra-resolution.md | sha256sum --check
npm test -- --maxWorkers=1 src/components/universe/planetMaps.test.js src/components/universe/planets.test.js src/components/universe/nearMaps.test.js src/components/universe/nearMaps.match.test.js src/components/universe/planetShading.test.js src/components/universe/sun.test.js src/components/universe/sunNodes.test.js
```

The seven focused suites passed 96 tests, including texture limits, map fallback, longitude wrapping, cloud shadows, relief restoration, colour transitions and eviction. The solar shader also rendered in Chromium with the native map. Those checks establish asset integrity and shader compatibility. Frame time and usable GPU memory still depend on the device.

```text
0302eced4e3200fe5fed916b26de85d70dd34b8890b3c9710afe162bb67f682b  public/astra/explorer/assets/sun.webp
88ab060b6e7d241cfc590c69f528fab2b3247b738d40124cb590999a6fe44abc  public/astra/explorer/assets/earth.jpg
83e667390db98daa52cdb23b4fe2438c61a8868344e625e20002aa8acb4ea54f  public/astra/explorer/assets/earth_nightmap.webp
078ce6b67ad45594bda48e5c98a60b68375174a8142f613ca4fd6041c8439341  public/astra/explorer/assets/topo.jpg
2674baa5c37992f728a6683495711e37f81f4d2215080cedb8289da813627b31  public/textures/universe/earth-clouds-4k.webp
f2a8993d7a7ffa50c86954e96f120c77a78bf484d5b6dffa34de298def5a064c  public/textures/universe/breakingbad-xl.ktx2
ead66fe90b674c7bd74dd58e999ae86b1e8df5f3d6ff3a592060fa49663627e1  public/textures/universe/caribbean-xl.ktx2
dafa22f70a638ecdff3c813a6c98fef11838e4fae3e8846b804f7d4c8776f2e8  public/textures/universe/invincible-xl.ktx2
a1e3a235c9206d31537b979a599a8b6b92ca468f5c0b59a7703d5c321e9f7b7c  public/textures/universe/marvel-xl.ktx2
b0880670c4c425b27364376cc6b0f472d366ef526ef7f28160b94888b9f98992  public/textures/universe/middleearth-xl.ktx2
d392ec65e0013df1f4e00be2dd1997c73e3d44d42d6b4265e4d36ffe36fd0885  public/textures/universe/music-xl.ktx2
8620548afd386bed46e9681ddce3bb4fec08c494cfc8e05543b4fd250f67f540  public/textures/universe/office-xl.ktx2
06bfac7883843b87dd1c6e92a011d73f4b7382157d1f4bafca57d863405631fc  public/textures/universe/potter-xl.ktx2
4ffdfeec8eb3b91cd5add8b44134423ce59887b16e9e69ba110f59068f436f63  public/textures/universe/rickmorty-xl.ktx2
ee2f72be4df89e8bc25eb442c41f8fbd11d68d48d458eb4f16e51ce7bdec2a6c  public/textures/universe/transformers-xl.ktx2
```
