# Lane D, weight and memory: the numbers (2026-12-13)

The measurements behind lane D of [the 3D side’s design](../../specs/2026-12-13-universe-render-performance.md): Earth’s late maps, the lighter cuts, installs by level, the page-life caches and the clip files. Pull request #2028.

**The machine.** The cloud container: four cores, headless Chromium 1243 on SwiftShader (software GL), so frame times are this machine’s and only counts, bytes and megabytes on the chip are everyone’s. Before is `main` at `85047d9b`; after is the branch, both built with `npm run build`.

## Bytes fetched on entering a world

`node scripts/world-census.mjs --quality <low|mid|high> /albuquerque /music /c-137 /galaxy/tatooine /earth /universe`, desktop 1280 × 800, megabytes fetched between the Classic page and the world up (`in 1`), and the heap after the first and second leaving.

| route | level | GLB MB fetched in, before → after | all MB fetched in | heap MB after 1st / 2nd leaving, before | after |
| --- | --- | --- | --- | --- | --- |
| `/albuquerque` | low | 15.95 → 12.06 | 18.02 → 14.14 | 22 / 25 | 22 / 25 |
| `/music` | low | 3.36 → 3.36 | 5.37 → 5.37 | 18 / 20 | 18 / 20 |
| `/c-137` | low | 10.08 → 9.77 | 12.73 → 12.43 | 26 / 26 | 26 / 27 |
| `/galaxy/tatooine` | low | 4.07 → 6.94 | 7.05 → 9.92 | 34 / 36 | 35 / 37 |
| `/earth` | low | 0.25 → 0.25 | 2.86 → 2.86 | 17 / 18 | 17 / 18 |
| `/universe` | low | 1.42 → 1.42 | 6.38 → 6.38 | 34 / 36 | 34 / 36 |
| `/albuquerque` | mid | 17.19 → 13.3 | 19.49 → 15.61 | 22 / 26 | 22 / 26 |
| `/music` | mid | 3.36 → 3.36 | 5.37 → 5.37 | 19 / 21 | 18 / 21 |
| `/c-137` | mid | 10.08 → 9.77 | 12.73 → 12.43 | 26 / 27 | 26 / 27 |
| `/galaxy/tatooine` | mid | 6.94 → 4.07 | 9.92 → 7.06 | 36 / 37 | 34 / 37 |
| `/earth` | mid | 0.25 → 0.25 | 2.86 → 2.86 | 17 / 18 | 17 / 18 |
| `/universe` | mid | 6.21 → 5.96 | 11.18 → 10.93 | 36 / 38 | 35 / 37 |
| `/albuquerque` | high | 17.19 → 17.18 | 22.83 → 22.83 | 23 / 27 | 23 / 27 |
| `/music` | high | 5.96 → 5.96 | 7.96 → 7.97 | 18 / 21 | 18 / 21 |
| `/c-137` | high | 10.08 → 10.08 | 12.73 → 12.74 | 26 / 27 | 26 / 27 |
| `/galaxy/tatooine` | high | 2.01 → 2.01 | 6.79 → 6.79 | 35 / 36 | 35 / 35 |
| `/earth` | high | 0.25 → 0.25 | 6.22 → 5.74 | 17 / 17 | 17 / 17 |
| `/universe` | high | 6.77 → 6.77 | 12.96 → 12.96 | 37 / 39 | 36 / 39 |

Albuquerque is the change: 3.9 MB less GLB at low and at mid. Music and C-137 load few of the cut models on entering (the music room’s cut instruments and C-137’s dimension buildings come later). The galaxy’s rows swap between runs because the galaxy picks its fleet’s ships at random (a Y-wing and a Mon Calamari cruiser in one run and not the next): noise, not the change. At high every route fetches the same GLB bytes (17.19 → 17.18 at Albuquerque is a clip file compressed); Earth at high fetches 0.48 MB less, its night map the small one. The heap after leaving is level, before and after: the census’s worlds leave by the Classic page, and lane A’s leaks hold more than the caches did.

## The lighter cuts

`node scripts/lighter-cuts.mjs`: 219 cuts, 194.6 MB of plain files and 147.9 MB of cuts (0.76 of the bytes: the mesh is kept to the byte, so a mesh-heavy file keeps most of its weight; the 38 older pairs the design cites, 0.29, were also simplified). The design’s 225 less six: the hidden place’s two (its name stays out of `src/`, `src/components/universe/phone.test.js`) and the four guests’ bodies (`public/models/guests` holds nothing else, `scripts/guest-rig.test.mjs`).

- **The same model.** Every accessor of a cut decodes to the same bytes as its original’s (checked on `hacienda.glb`: 4 of 4 accessors, nodes, meshes, materials and textures alike).
- **Drawn side by side.** 46 models, three a folder, each drawn at 512 px from two sides in a plain three.js page on SwiftShader: the plain file as mid drew it (its maps over 1,024 halved on a canvas, as `fitTexture` does) against the cut as mid draws it now. The mean difference is 0.23/255 at the worst (`music/harmonium.glb`), and at most 0.008 % of a shot’s pixels differ by more than 24/255 (`galaxy/surface/cloudcity.glb`). Indistinguishable at the size drawn.
- **No canvas at mid.** A walk through Albuquerque’s street (in, 25 s, then W, A, W, D, W for 2.5 s each) and the music courtyard at `?quality=mid`, counting the canvas draws of a picture over 1,024 texels: Albuquerque 18 → 0, the music courtyard 0 → 0; `window.__tpCanvasFits` is never set. Albuquerque’s GLB on that walk 17.27 → 13.37 MB.
- **High and ultra untouched.** The GLB URLs fetched on entering Albuquerque and C-137 at `high`: the same 39 and 61, before and after.

## Installs by level

The packs’ sums as the build writes them (`dist/packs/index.json`), megabytes:

| pack | before, any level | after, low and mid | after, high | after, ultra |
| --- | --- | --- | --- | --- |
| `/caribbean` | 22.5 | 21.0 | 22.6 | 22.6 |
| `/invincible` | 1.1 | 1.1 | 1.1 | 1.1 |
| `/hogwarts` | 62.1 | 48.1 | 58.9 | 58.9 |
| `/cybertron` | 81.2 | 78.2 | 78.2 | 78.2 |
| `/avengers` | 53.3 | 49.7 | 50.2 | 50.2 |
| `/c-137` | 188.5 | 160.0 | 183.6 | 183.6 |
| `/curve` | 15.3 | 11.8 | 12.2 | 12.2 |
| `/albuquerque` | 35.6 | 28.8 | 32.5 | 32.5 |
| `/scranton` | 18.7 | 15.6 | 15.6 | 15.6 |
| `/deathstar` | 11.6 | 8.4 | 11.6 | 11.6 |
| `/deathstar/inside` | 37.8 | 23.2 | 34.7 | 34.7 |
| `/middle-earth` | 55.5 | 51.9 | 51.9 | 51.9 |
| `/middle-earth/road` | 50.3 | 46.7 | 46.7 | 46.7 |
| `/music` | 25.1 | 20.2 | 22.1 | 22.1 |
| `/dot-matrix` | 13.6 | 10.4 | 10.4 | 10.4 |
| `/dot-matrix/64` | 25.4 | 22.3 | 22.3 | 22.3 |
| `/earth` | 19.3 | 16.2 | 16.2 | 16.2 |
| `/dot-matrix/minecraft` | 11.6 | 8.5 | 8.5 | 8.5 |
| `/fly` | 133.1 | 100.4 | 102.6 | 130.0 |
| all nineteen | 861.8 | 722.5 | 781.8 | 809.2 |

Fly leaves 27.4 MB of ultra-only files below ultra; every pack with physics leaves one Rapier build (3.5 MB, the scalar one where the browser has SIMD). `node scripts/sw-check.mjs --route /albuquerque` on the branch: the install, its lighter cuts served from the service worker on reload, Remove; its two failures (`/cc0/cloud.webp`, a file outside the pack, fetched from the bucket’s path) are the same on `main`.

## Earth’s late maps

On the chip at the high tier, by the maps’ sizes as RGBA with mips: 469 MB → 341 MB (the night map 171 → 43 MB). `QUALITY=high VIEW=1280x800@1 CAP=on node scripts/perf-probe.mjs earth`: pictures sent to the chip while loading 522 → 298 MB; the worst frame after the canvas is up 2,990 → 1,446 ms, the late maps now uploaded in idle slices (`slice@textures.js`) instead of in a frame. The design’s check, no long task over 50 ms in the ten seconds after the first frame, cannot be read here: in software GL every frame is about 800 ms of `readPixels`, and an upload of a 4,096 map is itself a long task. It is for a real chip.

## The page-life caches

The ledger (`src/lib/cacheLedger.js`) in a development page: 11 entries in Earth, 5 after leaving it (Earth’s six forgotten; the five kept were loaded with no world in front). Albuquerque is not on the runtime, so its loads have no world in front and stay, as the rule says. The design’s journey (map, Tatooine, map, Hoth, map) was not read: going to `/galaxy/tatooine` by the address shows the galaxy at that planet, and the surface (`galaxy-surface`) mounts only after a flown landing, so every entry stayed the galaxy map’s (43, 43, 43, 49, 49, two minutes a stop, none of them a surface’s). It wants the probe’s `landing` journey, which lane C mends. The rule itself is tested (`src/lib/cacheLedger.test.js`).

## The clip files

`node scripts/clip-compress.mjs`: 290 clip-only GLBs, 13.2 MB → 10.7 MB, lossless (no filter; the decoded arrays compared before each file is replaced). 51 more would not shrink and are left; the design’s estimate, 3.6 MB of 13.6, assumed meshopt’s filters, which are lossy.

## Meshy

One remesh ran, as a pilot: C-137’s `squanchy-house.glb` (41,616 triangles) sent to `/v1/remesh` as a data URI of its unpacked GLB, 9,999 triangles back with one base-colour map, 5 credits. Drawn at 512 px against what mid draws today: 2/255 mean difference, 3 % of pixels over 24/255 (the grass fringe and the posts lose their relief). Not kept; the rest is in the runtime hand-off.
