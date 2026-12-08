# Rust for speed: the numbers (2026-12-07)

The measurements behind [the research note](../../../research/2026-12-07-rust-for-speed.md): where the site’s time goes (in a visitor’s browser, in the workers, in the tooling every session waits on) and what the site’s heaviest JavaScript does as Rust compiled to WebAssembly. The tools are in `tools/`, run from the repository’s root; the Rust is built by `tools/build.sh` into `lab/rust-for-speed/` (ignored by git).

**The machine.** A cloud container: 4 vCPUs, 15 GB, Node 22.23.5, Rust 1.97.0 (`wasm32-unknown-unknown`), headless Chromium on SwiftShader (no graphics chip, so the GL runs on the CPU), nothing else running unless said. The CI numbers are GitHub’s runner. The frame numbers quoted from `../perf/README.md` are the owner’s RTX 5090.

## The tooling

CI’s `CI` job, two runs of 2026-12-07 (`47903761789`, `47884585435`), seconds a step:

| step | run 1 | run 2 |
| --- | --- | --- |
| the whole job | 631 | 934 |
| `npm test` | 373 | 631 |
| `npm run lint` | 63 | 103 |
| `npm run build`, twice | 44 + 39 | 58 + 55 |
| checkout | 62 | 48 |
| `npm ci` | 31 | 12 |
| `health.mjs --check` | 9 | 17 |

The same steps here, on today’s `main`:

| what | time | how |
| --- | --- | --- |
| `npm run lint` (ESLint 9) | 103 s; 121 s with `TIMING=1` | 7,253 files, 54 MB; the rules’ own time sums to 39 s, the rest is parsing and walking |
| the same with ESLint’s cache, warm | 1.8 s | `npx eslint . --cache --cache-strategy content --cache-location <file>`, run twice |
| oxlint 1.97.0 (Rust), the same files | 6.9 s | a hand-written config of the same rule families, read only; **not the same rules**: its `correctness` set adds the React Compiler’s rules (`refs` 528, `set-state-in-effect` 110, `immutability` 102), its `rules-of-hooks` flags 29 places ESLint’s passes, and the config missed `scripts/`’ Node globals (`no-undef` 2,646) |
| `npm test` (vitest 5, forks, a fresh module graph a file) | 448 s | tests 61 %, import 31 %, transform 8 % |
| the same, threads, no isolation | 221 s | 16 of 2,501 files fail: they lean on module state another file left (the set changes with the order) |
| `src/lib` alone (445 files): forks / threads / forks no isolation / threads no isolation | 43.8 / 46.3 / 22.7 / 19.6 s | `npx vitest run src/lib --pool=… [--no-isolate]` |
| `npm run build` | 47 s | Rolldown bundles 4,498 modules in 29.6 s; the slowest callback is the site’s own `world-packs` `closeBundle`, 16.1 s (54 % of the plugins’ time: `scripts/packs.mjs` reads and hashes each pack’s files one after another, and CI builds twice) |

Three tests failed in the first full run, and pass alone: `scripts/flight-island.test.mjs` (this lane’s scratch files were in `scripts/` then), `scripts/assets-upload.test.mjs`’s secret scan (a `git grep` over every tracked file, 1.4 GB of `public/` among them, past its 30 s while the machine was busy) and `scripts/lib/bf2017-rulebook-charges.test.mjs`’s `afterAll` (past its 10 s, the same). Both of the last two run for tens of seconds on a busy machine against the rule of a second a test.

## The page

The built site (`npm run build`, `npx vite preview`), each route loaded cold at 1470 × 956 and profiled for 5 s (12 s for the map) after the address: `node tools/page-prof.mjs http://localhost:4317 <route> <ms> <out>`.

| route | main thread busy | the site’s own code | three.js | React | the browser’s own (SwiftShader’s GL among it) | long tasks |
| --- | --- | --- | --- | --- | --- | --- |
| `/` (the front door) | 4.1 s | 2.1 s (50 %) | 0.8 s | 0.16 s | 0.74 s | 11, 1.9 s, the worst 653 ms |
| `/home` (the portfolio) | 1.5 s | 0.9 s (60 %) | none | 0.14 s | 0.35 s | 3, 0.9 s, the worst 637 ms (712 ms in a second run) |
| `/universe` (the map) | 11.4 s | 2.1 s (19 %) | 1.4 s | 0.19 s | 7.3 s (64 %) | 16, 10.2 s, the worst 4.1 s |

What the site’s own code spends it on, by the profile’s functions mapped back to the source:

| what | where | on `/`, `/home`, `/universe` |
| --- | --- | --- |
| every fit there is, 6 × 6 × 5 × 5 × 4 × 5 × 5 = 90,000 loadouts, each `statsOf` and `tuned` three times, to find each read-out bar’s best (`BEST`), as the module is imported | `src/components/universe/outfit.js` (and `ship.js`’s `tuned`) | about 420 to 450 ms on each: the hangar’s numbers, on pages that never show the hangar |
| value noise for a texture made at load | `src/lib/texture.js` | 140 to 160 ms (`/`, `/universe`) |
| the traffic’s geometries merged, its windows painted | `src/components/universe/trafficKit.js` | about 90 ms |
| glow sprites drawn a pixel at a time | `glowMaps.js` | about 45 ms |

The frames once a world is up, from `../perf/README.md` (the owner’s RTX 5090): 0.3 to 1.5 ms of main thread a frame in the ten heavy worlds; the worst frames line up with late pipelines (`/universe`: 28 to 31, worst 1 % 11 to 25 ms), shaders compiled after the world settled.

## The workers

`node --cpu-prof tools/bench-kernels.mjs`, then `node tools/prof.mjs <profile> <path filter>`. One thread; the site’s pool gives a name up to `min(4, cores − 1)` workers (`src/runtime/workers.js`’s `poolSize`).

| job | one thread | where its time goes |
| --- | --- | --- |
| the planet flight’s 232 leaves round a landing, mid tier (33 × 33) | 0.7 to 1.8 s | FastNoiseLite 46 % (OpenSimplex2 3D 22 %, 2D 7.5 %, its hash 6.3 %, cellular 5.6 %, the call 4.8 %); the site’s value noise (`lib/noise.js`) 7.7 %; `biomes.js`’s `weightsAt` 16 %; `makeLeaf` 5.2 % |
| the same, high tier (65 × 65) | 2.7 to 5.0 s | the same |
| a generated planet’s orbit map, 512 × 256 | 2.1 to 2.5 s | the same noises |
| Minecraft, a chunk made, lit and meshed | 21 ms | meshing 38 % (`meshSection`, `gather`), light 21 % (`lightRegion`, `take`), the world’s making about 25 % (noise 10 %) |

## The ports, measured

Each against the JavaScript the site runs, the same inputs, interleaved rounds, medians.

**Minecraft’s light** (`tools/bench-light.mjs`; `tools/mclight/`, a line-for-line port of `lightRegion`, 4.9 KB plain, 9.2 KB SIMD). Six 3 × 3s of generated chunks; every way gives the same light, byte for byte; the Rust’s time counts copying the nine chunks in and the light out.

| way | a chunk | against the site’s |
| --- | --- | --- |
| the site’s JavaScript | 4.67 ms | 1.00× |
| the same, tuned (the queue’s closure inlined, integer division: `tools/light-tuned.mjs`) | 4.11 ms | 1.13× |
| Rust | 2.28 ms | 2.05× |
| Rust with SIMD | 2.32 ms | 2.02× |

**FastNoiseLite** (`tools/bench-fnl.mjs`; `tools/fnl/`, the library’s own Rust port, the `fastnoise-lite` crate at 1.1.1 as the npm package is, 42 KB). 65,536 points, 3D, fBm of four octaves. The Rust’s answers are off the JavaScript’s by up to 4.5 × 10⁻⁶ (it returns a 32-bit float), so heights would no longer be the same bits.

| noise | the site’s JavaScript | Rust, a point a call | Rust, a buffer a call | Rust SIMD, a buffer a call |
| --- | --- | --- | --- | --- |
| OpenSimplex2 | 274 ns | 294 ns (0.93×) | 284 ns (0.97×) | 238 ns (1.15×) |
| Cellular | 1,029 ns | 513 ns (2.01×) | 522 ns (1.97×) | 513 ns (2.01×) |

**The same job in JavaScript** (`tools/bench-weights.mjs`): `weightsAt` over a roster planet’s five biomes, 200,000 points.

| way | a call | against the site’s | off by |
| --- | --- | --- | --- |
| as it is (four arrays a call) | 561 ns | 1.00× | |
| one array, `Math.hypot` kept | 289 ns | 1.94× | 0 |
| one array, `Math.sqrt` | 215 ns | 2.61× | 1.1 × 10⁻¹⁵ |

## What it adds up to

- **The terrain**, noise in Rust: OpenSimplex2 (about 36 % of the leaf) at 1.15× and cellular (5.6 %) at 2× saves about 7 % of a leaf, and changes its heights. `weightsAt` in JavaScript saves about 8 % with the same bits, about 10 % with `sqrt`.
- **Minecraft**, the whole chunk in Rust at the light’s 2×: 21 ms a chunk to about 10.5, so a render distance of 10 (about 300 chunks) on three workers fills in about 1 s rather than 2. In a worker: no frame is faster.
- **The page**: no JavaScript the site runs at load is compute WebAssembly would win at by much; the largest piece, the hangar’s 90,000 fits, need not run at load at all.

## After: the hangar’s best, when the shipyard asks (2026-12-07)

The first of the note’s follow-ups: `outfit.js`’s bars’ best (`bestOf()`) worked out the first time the shipyard asks, not as the module is imported. `main` built against the branch built, both served by `vite preview`, `tools/page-prof.mjs` on each route, three runs a side interleaved, 5 s from the address:

| route | busy, before → after (medians) | the worst long task | the outfit chunk |
| --- | --- | --- | --- |
| `/home` | 1,667 → 780 ms (runs: 1,782, 1,667, 1,407 → 706, 780, 929) | 723 → 92 ms | 364 to 534 ms → gone |
| `/` | 3,960 → 3,539 ms (runs: 3,702, 3,960, 4,081 → 3,539, 3,429, 3,543) | 680 → 297 ms | 411 to 559 ms → gone |

`bestOf()` itself, first call, through Vite’s SSR loader in Node: 597 to 862 ms with `measures` tuning a fit three times, 538 to 582 ms tuning it once. `node scripts/autopilot-check.mjs --routes /home,/,/universe --only smoke`, and again with `--phone`: everything green.

## After: the JavaScript fixes (2026-12-07)

The backlog’s speed items done in JavaScript, each the same output as before, to the bit or the byte, and held there by a test. The machine, the Chromium and the commands are as above; each “before” is `main` at 4dae2ade, each “after” the branch.

**The flight’s biome weights** (`weightsAt` in one array): `tools/bench-kernels.mjs` from each checkout, three interleaved rounds, medians, ms on one thread.

| job | before | after | |
| --- | --- | --- | --- |
| Tatooine, mid · high | 686 · 2,656 | 636 · 2,177 | 1.08× · 1.22× |
| Hoth | 644 · 2,394 | 544 · 1,984 | 1.18× · 1.21× |
| Endor | 619 · 2,256 | 527 · 1,781 | 1.17× · 1.27× |
| a generated rock planet | 1,108 · 4,100 | 966 · 3,555 | 1.15× · 1.15× |
| a generated forest planet | 960 · 3,270 | 788 · 2,924 | 1.22× · 1.12× |
| the ten together | 18,693 | 15,882 | 1.18× |
| the two orbit maps | 2,115 · 1,727 | 2,012 · 1,648 | 1.05× |
| Minecraft’s 169 chunks (no change: the noise between runs) | 3,227 | 3,058 | 1.06× |

**The build’s packs step**: its `closeBundle` called from each checkout’s `scripts/packs.mjs` over the same `dist/`, three interleaved runs, and `dist/packs/` compared after each (the driver is a few lines: `packs()`, `configResolved({ root, build: { outDir: 'dist' }, env: { VITE_ASSET_BASE } })`, `closeBundle()`).

| | before | after | `dist/packs/` |
| --- | --- | --- | --- |
| no asset base | 11.4, 11.9, 11.6 s | 1.8, 1.9, 1.8 s | the same bytes |
| CI’s base (`https://assets.invalid`) | 13.2, 13.9, 13.6 s | 3.9, 4.4, 4.3 s | the same bytes |

Where the time was (`node --cpu-prof`): `globRe` and the line calling it 47 %, a RegExp made for every file of `public/` tested against every glob of every pack; the hashing 5.5 %. Reading each file once a run alone took it 11.7 → 10.9 s; the globs made once took it to 5.8 s; `public/` walked once and each URL found once, to 1.8 s. What is left with a base: the hashing (0.7 s) and the first look-up of each URL, many of them files only the bucket holds.

**The universe’s textures**: in Node, seven interleaved runs, medians, the same bytes each.

| texture | before | after | |
| --- | --- | --- | --- |
| the sky grain (`universe/sky/grain.js`, 256², eight layers) | 77 ms | 20 ms | 3.9× |
| the planets’ detail tile (`universe/planetShading.js`) | 51 ms | 14 ms | 3.7× |
| the noise atlas, 256² (Cybertron, Invincible) | 133 ms | 53 ms | 2.5× |
| the flare, 512² (`glowMaps.js`) | 40 ms | 20 ms | 2.0× |

And in the built site (`tools/page-prof.mjs`, 5 s for `/` and 12 s for `/universe`, three interleaved loads each, medians), the time spent inside each chunk:

| route | the noise’s chunk | the flare’s chunk | main thread busy | worst long task |
| --- | --- | --- | --- | --- |
| `/` | 132 → 32 ms | 56 → 36 ms | 2,742 → 2,592 ms | 195 → 162 ms |
| `/universe` | 134 → 32 ms | 53 → 38 ms | 10,801 → 10,669 ms (SwiftShader’s GL most of it) | 3.1 to 3.8 s either way (GL) |

**Measured and left**: Minecraft’s light in JavaScript, the same bytes, the step made once a fill 1.06× (4.06 → 3.85 ms a chunk), the step written out six times 1.13×; the light is about 18 % of a chunk’s work, in a worker, so 1 to 2.5 % of a chunk. A chunk’s biggest part is `meshSection` (29 %), which makes arrays for every face it draws. On the page, a dev-server profile (unminified, so each function by its file) leaves the shaders compiled ahead (`lib/three/gpuWork.js`, 180 to 210 ms, three.js making programs), the traffic’s models (`trafficKit.js` and `trafficModels.js`, about 100 ms of three’s geometry work: `toNonIndexed`, `mergeGeometries`) and the nav’s fit (`Nav.jsx`, about 50 ms, most of it the layout it reads).


## After: the paper plane and the flat planet (2026-12-07)

Found by profiling the routes’ main threads on the development server (`npx vite`, Chromium at 1440 × 900, software GL, 12 s from the address; `tools/page-prof.mjs` takes the same base and route), each before and after on two servers at once, one from `main` and one from the branch.

**Scranton’s paper plane** (`src/components/office/flight.js`): it sampled its path with `getPointAtLength` every 4 px, which walks the path from its start at each call. `tools/plane-vs-chrome.mjs`, in Chromium:

| box | points (Chromium · flight.js) | Chromium | flight.js | furthest apart |
| --- | --- | --- | --- | --- |
| 1,280 × 6,400 | 2,366 · 2,366 | 1,112 ms | 0.95 ms | 0.021 px |
| 1,440 × 9,800 | 3,939 · 3,939 | 1,850 ms | 0.40 ms | 0.042 px |
| 390 × 9,000 | 2,325 · 2,325 | 799 ms | 0.24 ms | 0.018 px |
| 1,920 × 3,000 | 1,718 · 1,718 | 670 ms | 0.27 ms | 0.017 px |

On `/#/scranton` (its box 7,719 px tall): the plane’s setup 1,123 ms → 3 ms, the worst long task 1,123 → 91 ms, the long tasks’ sum 1,432 → 421 ms. With reduced motion, scrolled to 0, 900, 1,800, 3,000 and 4,200 px, the plane’s transform is the same at each to 0.1 px.

**Cybertron’s flat planet** (`src/components/cybertron/flatPlanet.js`): `tools/bench-flat.mjs`, a frame as `Planet.jsx` drew it against the new one, the same bytes checked, three interleaved rounds of 200 frames, medians:

| canvas | pixels in the disc | before | after | |
| --- | --- | --- | --- | --- |
| 360 px | 65,101 | 2.36 ms | 1.37 ms | 1.72× |
| 480 px | 115,781 | 3.84 ms | 2.44 ms | 1.57× |
| 640 px | 205,861 | 6.91 ms | 3.96 ms | 1.74× |

On `/#/cybertron` (the canvas 526 px, before the globe is made): its drawing 2,879 → 1,369 ms of the main thread over 12 s, both at about 60 frames a second, the same 139,097 pixels lit.

**Measured and left**: the other routes’ own JavaScript is small beside their GL. Over 12 s, on `/#/home` `FindMeOnline.jsx` 13 ms of its own, on `/#/travel` the mist’s `scrolled` 39 ms (a `getBoundingClientRect` a frame), on `/#/projects` the cartridges’ `labelTexture` 12 ms; the nav’s fit 30 to 90 ms on every page, as before. `/#/albuquerque`, `/#/avengers`, `/#/c-137` and `/#/invincible` have no file of theirs over 60 ms in 12 s, three.js and its GL under them included.

**Tests without per-file isolation, tried again**: the whole suite with `--pool=threads --no-isolate` is 179 s against 296 s isolated, and 36 files fail where 16 did. Running isolated the 249 files that mock, stub, spy or set a global, and the 36, and the rest together (a `projects` split in a scratch config): 242, 249 and 257 s in three shuffled runs, and 4, 6 and 2 files failed, different ones each time. What they show is where state outlives its file: `src/lib/detail.js`’s lazy import of `gpu.js` firing after the file’s environment is gone (five files, among them `road/scatter.test.js`, `galaxy/cabs.test.js`, `groundingNodes.test.js`); `src/lib/three/clipLibrary.js`’s cache handing an earlier file’s clip on; `src/lib/three/shadowGuard.js`’s patch on three left in place; `src/runtime/install.js`’s registry. Not landed: a split that still fails one run in one is no gain.


## After: Minecraft’s mesher (2026-12-08)

The biggest part of a chunk’s work (`meshSection`, `src/components/minecraft/rules/mesher.js`) made a grid of three arrays a section, an object for each face’s look, and arrays for each face’s corners, shades, light and the four cells round each corner; it read the light, the shade and a corner’s neighbours through `pad()` each time. Now one grid and the three passes’ buffers are kept from section to section (it runs in the worker, a section at a time, and what it returns is copied out), the corners’ neighbours are steps worked out once a face, each face’s texture layer is looked up once a section, and a liquid’s corners go into a four-number array. The same bytes: `mesher.same.test.js` holds the mesher as it was and compares every section of generated terrain, of chunks of every block at random (every state, any light, a neighbour missing or unlit) and of seas of water and lava at random levels, and fails when any of thirteen small changes is made to the new one.

`tools/bench-mesh.mjs` (the mesher now against `07faed9e`’s, the same bytes checked on 112 sections and 557,756 vertices, seven interleaved rounds, medians; a chunk job from each checkout, 9 × 9 patches):

| what | before | after | |
| --- | --- | --- | --- |
| a generated chunk’s 16 sections meshed | 7.01 ms | 2.62 ms | 2.68× |
| a chunk of every block at random | 58.8 ms | 21.6 ms | 2.73× |
| a chunk job, made, lit and meshed (`jobs.js`’s `makeCore`) | 21.5 ms | 15.2 ms | 1.42× |

A render distance of 10 (about 300 chunks) on three workers fills in about 1.5 s rather than 2.1; Rust for the whole chunk was costed at 2× (21 → 10.5 ms) and is now 1.45× over this. In the worker, so no frame is faster: the world fills in sooner.

**The suite’s secret scan** (`scripts/assets-upload.test.mjs`, one of the two tests past their time in the first full run above): `git grep -I` reads each file whole before it finds it binary, and 1.5 of the 1.7 GB tracked is models, pictures, sounds and fonts. Those types are left out by name now: 0.23 to 0.45 s → 0.08 s with the files in memory, against 63 s from a cold disk with the machine busy before; it still fails on a key put in a tracked page.

**Measured and left**: the traffic’s models at load, again, in the built site: 380 to 490 ms inside `buildTraffic` on `/#/universe` (50 kinds, 161 ms warm in a page that has built them once, 322 to 355 ms on the first pass, about 200 on the second), spread over the builders, their canvas textures and three’s geometry, no part of it more than a few percent. They are built in `scene.js`’s `prepare`, a breath between ships, before the map’s shaders are made and while the launch is read, so that every kind’s shaders are among them and the fleet has one of each ready (the universe lane’s design). Building only one ship for each shader and the rest after the first frame would take most of it off the launch; it needs a count of three’s programs before and after to show none is made in flight, and is the universe lane’s to decide.
