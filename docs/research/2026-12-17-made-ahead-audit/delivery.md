# How it ships: formats, sizes, streaming, tiers and licences

A part of [the made-ahead audit](../2026-12-17-made-ahead-audit.md) (17 December 2026). Every finding in the other parts ships as one of the kinds below, so each is said once here. The site’s own rules come first and are not reopened: textures are WebP at their native size on Ultra, colour lossy and data lossless, KTX2 only as a lighter extra copy for Low and Mid ([the decision](../../decisions/2026-12-16-textures-are-webp.md)); every level is the same picture, cheaper ([`RULES.md`](../../health/RULES.md), “Low and Mid are the same picture”); nothing is fetched from an asset service at runtime; binaries go to R2 by hash.

## The kinds

| kind | what it holds | format | sizes, Ultra → Low | how it streams | used by |
| --- | --- | --- | --- | --- | --- |
| **brick** (a volume) | a solved form, and its baked light as a second channel | the site’s slice atlas: a 3D texture’s slices tiled in one lossless WebP, loaded into a `Data3DTexture` off the main thread (`src/lib/three/sliceAtlas.js`, #3270) | 256³ (about 5 MB a channel) → 128³ (about 1 MB) → 64³ (0.2 MB); a 256³ RG8 brick is 32 MB on the chip | fetched near its object, released when far; marched in fewer steps on Low | [S3](space.md#s3), [S5](space.md#s5), [S10](space.md#s10), [T11](tatooine.md#t11), [E8](ships-cast-effects.md) |
| **flipbook** | a simulated effect, rendered | an 8 × 8 atlas of 64 frames: emission as RGBM in lossy WebP; six-way light and motion vectors in lossless WebP | 4K atlas of 512² frames → 2K atlas of 256² frames, the same 64 frames | fetched at a fight’s or a world’s first use, kept for the page | [E1](ships-cast-effects.md#e1), E6, E7, [S8](space.md#s8) |
| **VAT** (vertex animation texture) | a simulated mesh played back: rigid pieces or cloth | half floats as a compressed `.bin` (8-bit WebP cannot hold them), positions and rotations a piece or a vertex a frame | a few hundred pieces × 120 frames, about 0.5 MB; the same frames at every level | with its mesh | [E2](ships-cast-effects.md#e2), E9, [T10](tatooine.md#t10), W7 |
| **bones from cloth** | Vellum cloth turned into extra joints | inside the glTF skin, as clips | a few joints a garment | with the character | [C1](ships-cast-effects.md#c1) |
| **land tile** | height, data maps, light maps, instance list for 2,048 m | 16-bit height (`.bin`), masks and light as lossless WebP, instances as eleven float32s a record | about 20 MB a tile; Mid and Low read every second sample of the same tile | a quadtree round the eye: four to nine tiles near, the coarse field beyond | [T1](tatooine.md#t1), [T2](tatooine.md#t2), [T4](tatooine.md#t4), [T5](tatooine.md#t5), [T7](tatooine.md#t7), [T9](tatooine.md#t9) |
| **cube faces** | a planet whole: height, colour, normal, cloud, lights | six faces; 16-bit height as two 8-bit channels in lossless WebP or a `.bin`; colour lossy WebP | 4K a face (8K for the worlds in `k8.json`) → 2K → 1K | face by face into the slots `nearMaps.js` keeps | [T6](tatooine.md#t6), [S2](space.md#s2) |
| **strip** | a ring’s radial profile | an 8,192 × 4 WebP (colour, transmission, optical depth, phase) | 8,192 → 2,048 | with its planet | [S1](space.md#s1) |
| **model** | a finished asset | GLB with meshopt, four cuts (`.ultra`, `.hq`, plain, `.lo`), maps WebP at 4K to 8K on the top cut | 8K/4K maps → 1K | as today (`src/lib/three/gltf.js`, `lighter.js`) | every kit, [P3](astra-pipeline.md#p3) |
| **impostor** | a model or a volume seen far | an octahedral atlas (colour, normal, depth) from 8 × 8 or 12 × 12 views, drawn by `src/lib/three/impostor.js` | 4K → 2K | with its model | [T7](tatooine.md#t7), [S3](space.md#s3), [S4](space.md#s4), [S6](space.md#s6) |
| **lightmap** | baked indirect light of a still place | RGBM in WebP, a probe a room | 4K → 1K | with its place | [T10](tatooine.md#t10), [W1](ships-cast-effects.md#w1), W2 |
| **flow map** | how a painted field moves | lossless WebP, two channels | 2K → 512 | with its surface | [S7](space.md#s7), E7 |

## Memory, not download, is the limit

A WebP’s size says nothing about what it costs on the chip: an 8K RGBA8 map with its mips is 341 MB however small its file ([the asset census](../2026-12-14-asset-census.md)). A Mac’s browser holds 1.5 to 3 GB of GPU resources before the tab is lost ([drawing an open world at AAA](../2026-12-16-drawing-an-open-world-at-aaa-in-a-browser.md)). So every finding streams by proximity and releases what is far, and where several 8K maps or 256³ bricks would stand in one view, KTX2 is the lighter extra copy the rule allows for Mid and Low. Each lane measures its scene with `renderer.info` before and after, as the rules ask.

## Licences

- **Houdini Education** is non-commercial; so is everything it solves or renders. Every sidecar says so ([the decision](../../decisions/2026-12-16-made-ahead-of-time-with-the-best-tool.md)); if the site ever becomes commercial, every bake is made again under another licence.
- **Scans and data:** Poly Haven and ambientCG are CC0; Sketchfab scans are mostly CC BY and are credited (`src/data/modelCredits.json`, `public/games/credits.json`, `public/cc0/README.md`); USGS and NASA data are public domain; ESA/Hubble and ESA/Webb pictures are CC BY 4.0; OpenTopography’s datasets carry their own licences, checked one by one.
- **Designs:** the rules keep new buildings, props and signs original. A model lifted from a film still, or a fan’s Sketchfab model of a franchise’s design, carries that franchise’s rights as well as its uploader’s licence; the kit lists in this audit prefer real-world scans, measured data and original designs, and the owner’s own models stay as he made them.

<a id="frames"></a>
## The frames

Every route the audit looked at, from the built site at `61f31a17e`, served by `vite preview` and shot in headless Chromium on SwiftShader (`--use-angle=swiftshader`, as `scripts/autopilot-check.mjs` launches it) at 1280 × 720, device scale 1, `?quality=high`, 30 seconds’ settle a route. **Software GL shows what is drawn, not its final look.** On the bucket under `https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/`, with the shooter (`shoot.mjs`) and its report (`report.json`).

| route | frame |
| --- | --- |
| the Classic home | [classic-home](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/classic-home.jpg) |
| the front (the universe map at the home system) | [front](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/front.jpg) |
| `/universe` (still on its loading chart at 30 s) | [universe](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/universe.jpg) |
| Tatooine from orbit, 1 km, a crest at sunset, the pan | [orbit](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-orbit.jpg), [km](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-km.jpg), [crest](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-crest.jpg), [pan](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/tatooine-pan.jpg); `?view=near` did not settle |
| the planet flight on Hoth | [fly-hoth](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/fly-hoth.jpg) |
| the galaxy, and its Tatooine surface | [galaxy](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/galaxy.jpg), [galaxy-tatooine-surface](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/galaxy-tatooine-surface.jpg) |
| the Death Star, outside and in | [deathstar](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/deathstar.jpg), [deathstar-inside](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/deathstar-inside.jpg) |
| the Curve and C-137 | [curve](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/curve.jpg), [c-137](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/c-137.jpg) |
| the Road and Hogwarts | [middle-earth-road](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/middle-earth-road.jpg), [hogwarts](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/hogwarts.jpg) |
| the Avengers and the Citadel | [avengers](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/avengers.jpg), [avengers-citadel](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/avengers-citadel.jpg) |
| Cybertron, Albuquerque, Earth, the Caribbean, Scranton, the music room | [cybertron](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/cybertron.jpg), [albuquerque](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/albuquerque.jpg), [earth](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/earth.jpg), [caribbean](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/caribbean.jpg), [scranton](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/scranton.jpg), [music](https://assets.tilakpatell.com/audit/2026-12-17-made-ahead/music.jpg) |

What these frames can and cannot carry: they show what is drawn (a stand-in, a missing model, a square where a planet should be, a primitive where a model should be). They cannot judge light, film, shimmer or frame time; each part’s `PICTURE REQUEST` asks the owner’s RTX 5090 for that, at 3,840 × 2,160 on Ultra and on Low.
